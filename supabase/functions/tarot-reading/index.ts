import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = (origin: string | null, allowedOrigins: string[]) => {
  const matched = origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0] || "*";
  return {
    "Access-Control-Allow-Origin": matched,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
};

const VALID_CARD_IDS = Array.from({ length: 22 }, (_, i) => i);
const POSITIONS: Record<string, string> = {
  single: "Lá bài",
  past: "Quá khứ",
  present: "Hiện tại",
  future: "Tương lai",
};

interface TarotCardInput {
  cardId: number;
  reversed: boolean;
  position?: string;
}

interface RequestPayload {
  question?: string;
  cards?: TarotCardInput[];
}

function sanitizeQuestion(input: unknown): string {
  if (typeof input !== "string") return "";
  return input.replace(/[\u00A0\u200B-\u200D\uFEFF]/g, " ").trim();
}

function validatePayload(body: RequestPayload): { valid: boolean; error?: string } {
  const question = sanitizeQuestion(body.question);
  if (!question) return { valid: false, error: "Câu hỏi không được để trống." };
  if (question.length > 300) return { valid: false, error: "Câu hỏi quá dài (tối đa 300 ký tự)." };
  if (!Array.isArray(body.cards) || (body.cards.length !== 1 && body.cards.length !== 3)) {
    return { valid: false, error: "Số lượng lá bài phải là 1 hoặc 3." };
  }
  const cardIdsSet = new Set<number>();
  for (const card of body.cards) {
    if (typeof card.cardId !== "number" || !VALID_CARD_IDS.includes(card.cardId)) {
      return { valid: false, error: "ID lá bài không hợp lệ." };
    }
    if (typeof card.reversed !== "boolean") {
      return { valid: false, error: "Trạng thái xuôi/ngược không hợp lệ." };
    }
    if (cardIdsSet.has(card.cardId)) {
      return { valid: false, error: "Các lá bài không được trùng nhau." };
    }
    cardIdsSet.add(card.cardId);
  }
  return { valid: true };
}

serve(async (req) => {
  const allowedOriginsEnv = Deno.env.get("ALLOWED_ORIGINS") || "*";
  const allowedOrigins = allowedOriginsEnv.split(",").map((o) => o.trim()).filter(Boolean);
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin, allowedOrigins) });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders(origin, allowedOrigins), "Content-Type": "application/json" },
    });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized: Missing token" }), {
        status: 401,
        headers: { ...corsHeaders(origin, allowedOrigins), "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "").trim();
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(token);
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized: Invalid token" }), {
        status: 401,
        headers: { ...corsHeaders(origin, allowedOrigins), "Content-Type": "application/json" },
      });
    }

    const userId = user.id;
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    let body: RequestPayload;
    try {
      body = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
        status: 400,
        headers: { ...corsHeaders(origin, allowedOrigins), "Content-Type": "application/json" },
      });
    }

    const validation = validatePayload(body);
    if (!validation.valid) {
      return new Response(JSON.stringify({ error: validation.error }), {
        status: 400,
        headers: { ...corsHeaders(origin, allowedOrigins), "Content-Type": "application/json" },
      });
    }

    const cleanQuestion = sanitizeQuestion(body.question);
    const cards = body.cards!;

    const { data: quotaData, error: quotaError } = await supabaseAdmin.rpc("consume_tarot_quota", {
      p_user_id: userId,
      p_limit: 3,
    });

    if (quotaError) {
      console.error("consume_tarot_quota RPC error:", quotaError);
      return new Response(JSON.stringify({ error: "Database error checking quota" }), {
        status: 500,
        headers: { ...corsHeaders(origin, allowedOrigins), "Content-Type": "application/json" },
      });
    }

    const quotaResult = quotaData as { allowed: boolean; remaining_quota: number; usage_date: string };
    if (!quotaResult || !quotaResult.allowed) {
      return new Response(
        JSON.stringify({
          source: "quota_exceeded",
          remaining_quota: quotaResult?.remaining_quota ?? 0,
          message: "Bạn đã dùng hết 3 lượt AI hôm nay.",
        }),
        {
          status: 429,
          headers: { ...corsHeaders(origin, allowedOrigins), "Content-Type": "application/json" },
        }
      );
    }

  }
    const usageDate = quotaResult.usage_date;
    let readingText = "";

    const geminiApiKey = Deno.env.get("GEMINI_API_KEY");
    if (!geminiApiKey) {
      try {
        await supabaseAdmin.rpc("refund_tarot_quota", { p_user_id: userId, p_usage_date: usageDate });
      } catch (err) {
        console.error("Structured refund failure:", { user_id: userId, usage_date: usageDate, error: err });
      }
      return new Response(JSON.stringify({ error: "Gemini API key is not configured" }), {
        status: 500,
        headers: { ...corsHeaders(origin, allowedOrigins), "Content-Type": "application/json" },
      });
    }

    const controller = new AbortController();
    const timeoutTimer = setTimeout(() => controller.abort(), 15000);

    try {
      const model = Deno.env.get("GEMINI_MODEL") || "gemini-2.5-flash";
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;

      const { data: profile } = await supabaseAdmin.from("profiles").select("display_name, relationship_status").eq("id", userId).single();
      const userName = profile?.display_name || "bạn trẻ";
      const status = profile?.relationship_status || "single";

      const spreadFormatted = cards
        .map((item, idx) => {
          const posKey = cards.length === 1 ? "single" : (idx === 0 ? "past" : idx === 1 ? "present" : "future");
          const posLabel = POSITIONS[posKey] || "Lá bài";
          return `- Vị trí ${posLabel}: Card ID ${item.cardId} — ${item.reversed ? "NGƯỢC chiều" : "XUÔI chiều"}`;
        })
        .join("\n");

      const systemPrompt = "Bạn là người luận giải Tarot tình yêu cho ứng dụng NoVemore — giọng văn ấm áp, tinh tế, gần gũi, không mê tín cực đoan, không phán xét, không hứa hẹn tuyệt đối. Viết bằng tiếng Việt, độ dài 220–320 từ, chia thành 3 phần rõ ràng: 'Điều bộ bài đang nói', 'Điều đáng chú ý' và 'Một việc nên làm'. Không dùng markdown heading, chỉ dùng đoạn văn.";
      const userPrompt = `Người hỏi: ${userName}. Trạng thái: ${status}.\nCâu hỏi: “${cleanQuestion}”\nCác lá bài đã rút:\n${spreadFormatted}`;

      const geminiRes = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
          generationConfig: { temperature: 0.95, topP: 0.95, maxOutputTokens: 1024 },
        }),
      });

      clearTimeout(timeoutTimer);

      if (!geminiRes.ok) {
        const errBody = await geminiRes.text();
        throw new Error(`Gemini API error status ${geminiRes.status}: ${errBody}`);
      }

      const geminiData = await geminiRes.json();
      readingText = (geminiData?.candidates?.[0]?.content?.parts || [])
        .map((p: any) => p?.text || "")
        .join("")
        .trim();

      if (!readingText) {
        throw new Error("Gemini returned empty reading text");
      }
    } catch (aiError: any) {
      clearTimeout(timeoutTimer);
      console.error("Gemini generation error or timeout:", aiError);

      try {
        await supabaseAdmin.rpc("refund_tarot_quota", {
          p_user_id: userId,
          p_usage_date: usageDate,
        });
      } catch (refundErr) {
        console.error("Structured refund failure:", { user_id: userId, usage_date: usageDate, error: refundErr });
      }

      return new Response(
        JSON.stringify({
          source: "offline",
          remaining_quota: quotaResult.remaining_quota,
          message: aiError.name === "AbortError" ? "Gemini phản hồi quá lâu (timeout 15s)." : "Lỗi kết nối Gemini AI.",
        }),
        {
          status: 502,
          headers: { ...corsHeaders(origin, allowedOrigins), "Content-Type": "application/json" },
        }
      );
    }

    return new Response(
      JSON.stringify({
        source: "ai",
        reading: readingText,
        remaining_quota: quotaResult.remaining_quota,
      }),
      {
        status: 200,
        headers: { ...corsHeaders(origin, allowedOrigins), "Content-Type": "application/json" },
      }
    );
  } catch (error: any) {
    console.error("Tarot reading Edge Function error:", error);
    return new Response(JSON.stringify({ error: error.message || "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders(origin, allowedOrigins), "Content-Type": "application/json" },
    });
  }
});

