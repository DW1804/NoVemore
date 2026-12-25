import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Database,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  User,
  UserMinus,
  Wand2,
} from 'lucide-react';
import DataService from '../services/DataService';
import PageHeader from './PageHeader';
import { STATUSES, statusOf } from '../lib/constants';
import { formatDate, todayISO } from '../lib/milestones';
import { levelOf } from '../lib/intimacy';
import { testConnection } from '../services/TarotService';

const inputBase =
  'w-full rounded-2xl border border-cream-200 bg-white/80 px-3.5 py-2.5 text-[14px] text-cocoa-800 placeholder:text-cocoa-300 outline-none transition focus:border-blush-300 focus:ring-4 focus:ring-blush-100';

const MODELS = [
  { value: 'auto', label: 'Tự động (khuyên dùng)' },
  { value: 'gemini-flash-latest', label: 'gemini-flash-latest' },
  { value: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
  { value: 'gemini-2.0-flash', label: 'gemini-2.0-flash' },
  { value: 'gemini-pro-latest', label: 'gemini-pro-latest' },
];

function Card({ title, desc, icon: Icon, children, aside }) {
  return (
    <section className="rounded-4xl border border-white/70 bg-white/80 p-5 shadow-card backdrop-blur sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blush-50 text-blush-500">
            <Icon className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-cocoa-800">{title}</h2>
            {desc && <p className="mt-0.5 text-xs leading-relaxed text-cocoa-400">{desc}</p>}
          </div>
        </div>
        {aside}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function SettingsTab({
  user,
  intimacy,
  checklist,
  settings,
  tarotCount,
  photoCount,
  onSaveProfile,
  onQuickStatus,
  onSaveSettings,
  onClearApiKey,
  onReset,
  onUnpaired,
  onNavigate,
  notify,
}) {
  const [form, setForm] = useState({
    avatarUrl: user.avatarUrl,
    name: user.name,
    partnerName: user.partnerName,
    startDate: user.startDate,
  });
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmUnpair, setConfirmUnpair] = useState(false);
  const [unpairing, setUnpairing] = useState(false);
  const [keyDraft, setKeyDraft] = useState(settings.geminiApiKey || '');
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState(settings.geminiModel || 'auto');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  useEffect(() => {
    setForm({ avatarUrl: user.avatarUrl, name: user.name, partnerName: user.partnerName, startDate: user.startDate });
  }, [user.avatarUrl, user.name, user.partnerName, user.startDate]);

  useEffect(() => {
    setKeyDraft(settings.geminiApiKey || '');
    setModel(settings.geminiModel || 'auto');
  }, [settings.geminiApiKey, settings.geminiModel]);

  const couple = user.status === 'partner';
  const doneCount = checklist.filter((item) => item.done).length;
  const hasKey = Boolean(settings.geminiApiKey);

  const handleUnpair = async () => {
    if (unpairing) return;
    setUnpairing(true);
    try {
      const result = await DataService.unpairCouple();
      if (!result.ok) {
        notify('Không thể hủy ghép đôi. Hãy kiểm tra kết nối và thử lại.', 'error');
        return;
      }
      setConfirmUnpair(false);
      notify('Đã hủy ghép đôi', 'info');
      await onUnpaired();
    } finally {
      setUnpairing(false);
    }
  };

  const submitProfile = (event) => {
    event.preventDefault();
    if (!form.name.trim()) return;
    onSaveProfile({ avatarUrl: form.avatarUrl, name: form.name.trim(), startDate: form.startDate });
  };

  const saveKey = () => {
    onSaveSettings({ geminiApiKey: keyDraft.trim(), geminiModel: model });
    setTestResult(null);
    notify(keyDraft.trim() ? 'Đã lưu Gemini API key trên thiết bị này' : 'Đã xoá API key, dùng chế độ có sẵn');
  };

  const runTest = async () => {
    const key = keyDraft.trim();
    if (!key) {
      setTestResult({ ok: false, message: 'Bạn cần dán API key trước khi kiểm tra.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testConnection(key, model);
      setTestResult({ ok: true, message: `Kết nối thành công · model ${result.model}` });
      onSaveSettings({ geminiApiKey: key, geminiModel: model });
      notify('Gemini đã sẵn sàng luận giải');
    } catch (error) {
      setTestResult({ ok: false, message: `Không kết nối được: ${error.message}` });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Cài đặt"
        title="Thiết lập không gian của bạn"
        desc="Quản lý hồ sơ, ghép đôi và cài đặt trên thiết bị."
      />

      <Card title="Hồ sơ của bạn" desc="Tên và ngày kỷ niệm dùng để hiển thị trong ứng dụng." icon={User}>
        <form onSubmit={submitProfile} className="space-y-3">
          <div>
            <label>
              URL ảnh đại diện
              <input
                type="url"
                className={inputBase}
                value={form.avatarUrl}
                onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })}
              />
            </label>
            <label className="mb-1.5 block text-[11.5px] font-semibold text-cocoa-500" htmlFor="profile-name">
              Tên của bạn
            </label>
            <input
              id="profile-name"
              className={inputBase}
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          </div>

          {couple && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[11.5px] font-semibold text-cocoa-500" htmlFor="profile-partner">
                  Tên người yêu
                </label>
                <input id="profile-partner" className={inputBase} readOnly value={form.partnerName} />
              </div>
              <div>
                <label
                  className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-cocoa-500"
                  htmlFor="profile-start"
                >
                  <CalendarDays className="h-3 w-3" /> Ngày bắt đầu yêu
                </label>
                <input
                  id="profile-start"
                  type="date"
                  max={todayISO()}
                  className={inputBase}
                  value={form.startDate}
                  onChange={(event) => setForm((prev) => ({ ...prev, startDate: event.target.value }))}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-cocoa-400">
              {user.startDate ? `Đang tính từ ${formatDate(user.startDate)}` : 'Chưa thiết lập ngày bắt đầu'}
            </p>
            <button
              type="submit"
              disabled={!form.name.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cocoa-800 px-4 py-2 text-[12.5px] font-semibold text-cream-50 transition hover:bg-cocoa-900 active:scale-[0.98] disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5" strokeWidth={3} /> Lưu thay đổi
            </button>
          </div>
        </form>
      </Card>

      <details className="rounded-3xl bg-white/70 p-3">
        <summary className="cursor-pointer p-2 font-bold text-cocoa-700">Cài đặt nâng cao · Tarot</summary>
        <p className="px-2 pb-3 text-sm">Không nhập key, Tarot dùng chế độ demo. Key Gemini được lưu cục bộ trong trình duyệt này.</p>
        <Card
          title="Trợ lý AI (BYOK)"
          desc="Dán Gemini API key của riêng bạn để Tarot luận giải sâu hơn. Key chỉ lưu trên thiết bị này."
          icon={KeyRound}
          aside={
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                hasKey ? 'bg-blush-50 text-blush-500' : 'bg-lilac-50 text-lilac-500'
              }`}
            >
              {hasKey ? 'Đã kết nối' : 'Chế độ có sẵn'}
            </span>
          }
        >
          <div className="space-y-3">
            <div>
              <label
                className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-cocoa-500"
                htmlFor="api-key"
              >
                <Wand2 className="h-3 w-3" /> Gemini API key
              </label>
              <div className="relative">
                <input
                  id="api-key"
                  type={showKey ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  className={`${inputBase} pr-11 font-mono text-[12.5px]`}
                  placeholder="AIza… (lấy tại aistudio.google.com/apikey)"
                  value={keyDraft}
                  onChange={(event) => setKeyDraft(event.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowKey((value) => !value)}
                  aria-label={showKey ? 'Ẩn key' : 'Hiện key'}
                  className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-cocoa-300 transition hover:bg-cream-100 hover:text-cocoa-500"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[11.5px] font-semibold text-cocoa-500" htmlFor="model">
                  Model
                </label>
                <select id="model" className={inputBase} value={model} onChange={(event) => setModel(event.target.value)}>
                  {MODELS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end gap-2">
                <button
                  onClick={saveKey}
                  className="flex-1 rounded-xl bg-blush-400 px-3 py-2.5 text-[12.5px] font-bold text-white transition hover:bg-blush-500 active:scale-[0.99]"
                >
                  Lưu key
                </button>
                <button
                  onClick={runTest}
                  disabled={testing}
                  className="flex items-center gap-1.5 rounded-xl border border-cream-200 bg-white px-3 py-2.5 text-[12.5px] font-semibold text-cocoa-600 transition hover:border-blush-200 disabled:opacity-50"
                >
                  {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  Kiểm tra
                </button>
              </div>
            </div>

            {testResult && (
              <p
                className={`rounded-2xl px-3.5 py-2.5 text-[11.5px] leading-relaxed ${
                  testResult.ok ? 'bg-blush-50 text-blush-600' : 'bg-cream-100 text-cocoa-600'
                }`}
              >
                {testResult.message}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-lilac-50/70 px-3.5 py-2.5">
              <p className="flex-1 text-[11px] leading-relaxed text-cocoa-500">
                Không có key? Tarot vẫn chạy ở chế độ luận giải có sẵn, không giới hạn số lần.
              </p>
              {hasKey && (
                <button
                  onClick={() => {
                    onClearApiKey();
                    setKeyDraft('');
                    setTestResult(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-cocoa-500 transition hover:text-blush-500"
                >
                  <Trash2 className="h-3 w-3" /> Xoá key
                </button>
              )}
            </div>
          </div>
        </Card>
      </details>

      <Card
        title="Chuyển nhanh trạng thái"
        desc="Chọn Người yêu để tạo hoặc nhập mã. Khi đã liên kết, hãy hủy ghép đôi trước khi đổi trạng thái."
        icon={Sparkles}
      >
        <div className="grid grid-cols-2 gap-2.5">
          {STATUSES.map((item) => {
            const active = user.status === item.id;
            return (
              <button
                key={item.id}
                disabled={couple}
                onClick={() => onQuickStatus(item.id)}
                aria-pressed={active}
                className={`relative rounded-2xl border px-3 py-2.5 text-left transition ${
                  active
                    ? 'border-blush-300 bg-blush-50 shadow-card'
                    : 'border-cream-200 bg-white/70 hover:border-blush-200'
                }`}
              >
                <span className="flex items-center gap-1.5 text-[13px] font-semibold text-cocoa-800">
                  <span>{item.emoji}</span>
                  {item.label}
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-cocoa-400">{item.desc}</span>
                {active && (
                  <span className="absolute right-2 top-2 grid h-4 w-4 place-items-center rounded-full bg-blush-400 text-white">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-3 rounded-2xl bg-cream-100 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-cocoa-500">
          {couple
            ? 'Đang ở chế độ Người yêu: mở khoá tab đếm ngày, checklist, toàn bộ bộ thẻ và vị trí trên bảng xếp hạng.'
            : `Đang ở chế độ ${statusOf(user.status).label}: ẩn tab đếm ngày, bảng xếp hạng chỉ để tham khảo.`}
        </p>
      </Card>

      {couple && (
        <Card
          title="Hủy ghép đôi"
          desc="Hai tài khoản sẽ trở về trạng thái độc thân và không còn truy cập được không gian chung."
          icon={UserMinus}
        >
          {confirmUnpair ? (
            <div className="rounded-2xl border border-blush-100 bg-blush-50/60 p-3">
              <p role="status" className="mb-3 text-sm font-medium text-cocoa-800">
                Bạn có chắc muốn hủy ghép đôi không?
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={handleUnpair}
                  disabled={unpairing}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blush-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {unpairing && <Loader2 className="h-4 w-4 animate-spin" />}
                  {unpairing ? 'Đang hủy…' : 'Xác nhận hủy ghép đôi'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmUnpair(false)}
                  disabled={unpairing}
                  className="rounded-xl border border-cream-200 bg-white px-4 py-3 text-sm font-semibold text-cocoa-600"
                >
                  Quay lại
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmUnpair(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-blush-200 bg-blush-50 px-4 py-3 text-sm font-semibold text-blush-600 hover:bg-blush-100 sm:w-auto"
            >
              <UserMinus className="h-4 w-4" /> Hủy ghép đôi
            </button>
          )}
        </Card>
      )}

      <Card title="Hoạt động" desc="Đếm tối đa 20 phiên Tarot gần nhất." icon={Database}>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            { label: 'Điểm thân thiết', value: intimacy.points },
            { label: 'Hoạt động xong', value: `${doneCount}/${checklist.length}` },
            { label: 'Lượt Tarot', value: tarotCount },
            { label: 'Dải ảnh', value: photoCount },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl bg-cream-100 px-3 py-2.5 text-center">
              <p className="truncate font-display text-[15px] font-bold text-cocoa-800">{stat.value}</p>
              <p className="mt-0.5 text-[10.5px] leading-tight text-cocoa-400">{stat.label}</p>
            </div>
          ))}
        </div>

        <p className="mt-2.5 text-center text-[11px] text-cocoa-400">
          Danh hiệu hiện tại: <b className="text-cocoa-700">{levelOf(intimacy.points).name}</b>
        </p>

        <div className="mt-3 flex items-center gap-2 rounded-2xl border border-blush-100 bg-blush-50/60 px-3.5 py-2.5">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-blush-400" />
          <p className="text-[11.5px] leading-relaxed text-cocoa-500">
            Đặt lại chỉ xoá API key và cài đặt trên thiết bị này.
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          {confirmReset ? (
            <div className="flex w-full items-center gap-2">
              <button
                onClick={() => {
                  onReset();
                  setConfirmReset(false);
                }}
                className="flex-1 rounded-xl bg-blush-500 px-4 py-2.5 text-[12.5px] font-semibold text-white transition hover:bg-blush-600 active:scale-[0.99]"
              >
                Xoá cài đặt máy
              </button>
              <button
                onClick={() => setConfirmReset(false)}
                className="rounded-xl border border-cream-200 bg-white px-4 py-2.5 text-[12.5px] font-semibold text-cocoa-500 transition hover:bg-cream-50"
              >
                Huỷ
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cream-200 bg-white px-4 py-2.5 text-[12.5px] font-semibold text-cocoa-500 transition hover:border-blush-200 hover:text-blush-500"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Đặt lại cài đặt
            </button>
          )}
        </div>
      </Card>

      <div className="flex flex-col items-center justify-center gap-1.5 pb-2 text-[11px] text-cocoa-400">
        <div className="flex items-center gap-2">
          <Heart className="h-3 w-3 text-blush-300" fill="currentColor" strokeWidth={0} />
          NoVemore Phase 2 · v0.2.0
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <a
            href="/privacy"
            onClick={(event) => {
              if (!onNavigate || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
              event.preventDefault();
              onNavigate('/privacy');
            }}
            className="underline-offset-2 hover:text-blush-500 hover:underline"
          >
            Chính sách bảo mật
          </a>
          <span aria-hidden="true" className="text-cocoa-200">·</span>
          <a
            href="/terms"
            onClick={(event) => {
              if (!onNavigate || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
              event.preventDefault();
              onNavigate('/terms');
            }}
            className="underline-offset-2 hover:text-blush-500 hover:underline"
          >
            Điều khoản sử dụng
          </a>
        </div>
      </div>
    </div>
  );
}
