import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Download,
  ImagePlus,
  Loader2,
  RefreshCw,
  Sparkles,
  SwitchCamera,
  Timer,
  Upload,
  Users,
  X,
} from 'lucide-react';
import PageHeader from './PageHeader';
import {
  FRAMES,
  SHOTS,
  captureVideo,
  shareOrDownload,
  drawStrip,
  fileToDataURL,
  frameOf,
  loadImage,
  stripMetrics,
  todayLabel,
} from '../lib/photobooth';

const POSE_TIPS = [
  'Đứng sát nhau, vai chạm vai — nhìn vào cùng một hướng.',
  'Một người quay sang người kia, người còn lại nhìn vào ống kính.',
  'Đặt tay lên vai hoặc nắm tay ở giữa khung hình.',
  'Trán chạm trán, mắt nhắm lại — hoặc cười thật to.',
];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const errorMessage = (error) => {
  const name = error?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Bạn đã từ chối quyền camera. Bấm biểu tượng ổ khoá trên thanh địa chỉ để cấp lại, hoặc tải ảnh từ máy lên.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Không tìm thấy camera trên thiết bị này. Bạn vẫn có thể tải ảnh từ máy lên để ghép khung.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Camera đang được ứng dụng khác sử dụng. Đóng ứng dụng đó rồi thử lại, hoặc tải ảnh lên.';
  }
  if (name === 'OverconstrainedError') {
    return 'Camera không hỗ trợ cấu hình này. Hãy thử lại hoặc tải ảnh từ máy.';
  }
  if (name === 'SecurityError' || !window.isSecureContext) {
    return 'Trình duyệt chỉ cho phép camera khi chạy trên https hoặc localhost.';
  }
  return `Không mở được camera${error?.message ? ` (${error.message})` : ''}. Hãy thử tải ảnh từ máy lên.`;
};

export default function PhotoboothTab({ settings, onSaveSettings, onStripDone, notify, onBack }) {
  const frameId = settings.frameId || 'pastel';
  const poseGuide = settings.poseGuide !== false;

  const videoRef = useRef(null);
  const [png, setPng] = useState(null);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);
  const streamRef = useRef(null);
  const aliveRef = useRef(true);
  const awardedRef = useRef(false);

  const [shots, setShots] = useState(() => Array.from({ length: SHOTS }, () => null));
  const [camera, setCamera] = useState('idle');
  const [camError, setCamError] = useState('');
  const [counting, setCounting] = useState(null);
  const [flashing, setFlashing] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  const filled = shots.filter(Boolean).length;
  const complete = filled === SHOTS;
  const file = png?.shots === shots && png.frameId === frameId ? png.file : null;

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera('error');
      setCamError('Trình duyệt này không hỗ trợ camera. Bạn vẫn có thể tải ảnh từ máy lên.');
      return;
    }
    setCamera('starting');
    setCamError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (!aliveRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCamera('live');
    } catch (error) {
      setCamera('error');
      setCamError(errorMessage(error));
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    startCamera();
    return () => {
      aliveRef.current = false;
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  useEffect(() => {
    const timer = setInterval(() => setTipIndex((index) => (index + 1) % POSE_TIPS.length), 4200);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const render = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const { W, H } = stripMetrics(frameId, SHOTS);
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const images = await Promise.all(
        shots.map(async (src) => {
          if (!src) return null;
          try {
            return await loadImage(src);
          } catch (error) {
            return null;
          }
        }),
      );

      await document.fonts?.ready;
      if (cancelled) return;
      drawStrip(ctx, { frameId, images, dateText: todayLabel(), shots: SHOTS });
      if (!complete) return;
      if (images.some(image => !image)) {
        notify('Không đọc được ảnh. Hãy chọn lại ảnh.', 'error');
        return;
      }
      canvas.toBlob(blob => {
        if (cancelled) return;
        if (!blob) return notify('Không xuất được PNG. Hãy thử lại.', 'error');
        const file = new File([blob], `novemore-${frameId}-${Date.now()}.png`, { type: 'image/png' });
        setPng({ shots, frameId, file });
      }, 'image/png');
    };

    render();
    return () => {
      cancelled = true;
    };
  }, [shots, frameId]);

  useEffect(() => {
    if (complete && !awardedRef.current) {
      awardedRef.current = true;

      onStripDone({ frameId, shots: SHOTS });
    }
    if (!complete) awardedRef.current = false;
  }, [complete, frameId, onStripDone]);

  const nextSlot = shots.findIndex((shot) => !shot);

  const putShot = (dataUrl) => {
    setShots((previous) => {
      const index = previous.findIndex((shot) => !shot);
      const target = index === -1 ? SHOTS - 1 : index;
      const next = [...previous];
      next[target] = dataUrl;
      return next;
    });
  };

  const takeShot = async () => {
    if (busy || complete) return;
    if (camera !== 'live' || !videoRef.current) {
      notify('Camera chưa sẵn sàng — bạn có thể tải ảnh từ máy lên', 'info');
      inputRef.current?.click();
      return;
    }

    setBusy(true);
    for (let step = 3; step >= 1; step -= 1) {
      if (!aliveRef.current) {
        setBusy(false);
        return;
      }
      setCounting(step);
      await wait(720);
    }
    setCounting(null);

    setFlashing(true);
    await wait(90);
    try {
      const dataUrl = captureVideo(videoRef.current, true);
      putShot(dataUrl);
    } catch (error) {
      notify('Không chụp được khoảnh khắc này, thử lại nhé', 'info');
    }
    await wait(220);
    setFlashing(false);
    setBusy(false);
  };

  const onUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Tệp này không phải ảnh', 'info');
      return;
    }
    try {
      const dataUrl = await fileToDataURL(file);
      putShot(dataUrl);
      notify(complete ? 'Đã thay ảnh cuối trong dải' : 'Đã thêm ảnh từ máy');
    } catch (error) {
      notify('Không đọc được ảnh này', 'info');
    }
  };

  const clearSlot = (index) => {
    setShots((previous) => {
      const next = [...previous];
      next[index] = null;
      return next;
    });
    setReady(false);
  };

  const resetAll = () => {
    setShots(Array.from({ length: SHOTS }, () => null));
    setReady(false);
    awardedRef.current = false;
  };

  const download = (image) => {
    const url = URL.createObjectURL(image);
    const link = document.createElement('a');
    link.href = url;
    link.download = image.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setReady(true);
  };

  const activeFrame = useMemo(() => frameOf(frameId), [frameId]);

  return (
    <div>
      <PageHeader
        eyebrow="Phase 2 · Photobooth"
        title="Giả lập Photobooth"
        desc="Ba khung hình, một dải ảnh, in ngày và NoVemore. Chụp bằng camera hoặc tải ảnh từ máy."
        onBack={onBack}
        right={
          <span className="hidden items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-cocoa-500 shadow-card ring-1 ring-white sm:flex">
            <Sparkles className="h-3.5 w-3.5 text-blush-400" /> {filled}/{SHOTS} khung
          </span>
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[1.35fr_1fr]">
        <section className="relative self-start overflow-hidden rounded-4xl border border-white/70 bg-cocoa-900/95 p-3 shadow-soft">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-cocoa-800">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`h-full w-full -scale-x-100 object-cover transition-opacity duration-500 ${
                camera === 'live' ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {camera !== 'live' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
                {camera === 'starting' ? (
                  <>
                    <Loader2 className="h-7 w-7 animate-spin text-blush-300" />
                    <p className="text-[12.5px] font-medium text-cream-100/90">Đang xin quyền camera…</p>
                  </>
                ) : (
                  <>
                    <CameraOff className="h-8 w-8 text-blush-300" />
                    <p className="max-w-xs text-[12.5px] leading-relaxed text-cream-100/85">{camError}</p>
                    <div className="mt-1 flex flex-wrap justify-center gap-2">
                      <button
                        onClick={startCamera}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-1.5 text-[11.5px] font-bold text-cocoa-700 transition hover:bg-white"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Thử lại
                      </button>
                      <button
                        onClick={() => inputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blush-400 px-3 py-1.5 text-[11.5px] font-bold text-white transition hover:bg-blush-500"
                      >
                        <Upload className="h-3.5 w-3.5" /> Tải ảnh lên
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {camera === 'live' && poseGuide && (
              <svg
                viewBox="0 0 400 300"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden="true"
              >
                <g fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="1.6" strokeDasharray="7 6">
                  <ellipse cx="152" cy="118" rx="34" ry="40" />
                  <path d="M96 250c0-38 25-64 56-64s56 26 56 64" />
                  <ellipse cx="250" cy="112" rx="34" ry="40" />
                  <path d="M194 250c0-38 25-64 56-64s56 26 56 64" />
                </g>
                <g fill="rgba(255,255,255,0.92)" fontSize="11" fontFamily="Be Vietnam Pro, sans-serif" fontWeight="600">
                  <text x="152" y="176" textAnchor="middle">
                    Hướng 1
                  </text>
                  <text x="250" y="170" textAnchor="middle">
                    Hướng 2
                  </text>
                </g>
                <path
                  d="M196 130c6-9 18-9 24 0 6-9 18-9 24 0 8 12-10 22-24 30-14-8-32-18-24-30z"
                  fill="rgba(251,113,133,0.55)"
                  stroke="rgba(255,255,255,0.8)"
                  strokeWidth="1.2"
                />
                <rect
                  x="8"
                  y="8"
                  width="384"
                  height="284"
                  rx="16"
                  fill="none"
                  stroke="rgba(255,255,255,0.4)"
                  strokeWidth="1.5"
                />
              </svg>
            )}

            {counting !== null && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                <span
                  key={counting}
                  className="animate-pop font-display text-[92px] font-bold text-white drop-shadow-[0_6px_20px_rgba(0,0,0,0.35)]"
                >
                  {counting}
                </span>
              </div>
            )}

            <div
              className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-150 ${
                flashing ? 'opacity-90' : 'opacity-0'
              }`}
            />

            {camera === 'live' && (
              <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
                <span className="unflex rounded-full bg-black/35 px-2.5 py-1 text-[10.5px] font-medium text-white/90 backdrop-blur">
                  {poseGuide ? POSE_TIPS[tipIndex] : 'Bật gợi ý tạo dáng để có khung hướng dẫn'}
                </span>
              </div>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 px-1 sm:flex sm:flex-wrap sm:items-center">
            <button
              onClick={takeShot}
              disabled={busy || complete || camera !== 'live'}
              className="col-span-2 flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blush-400 to-blush-500 px-4 py-3 text-sm font-bold text-white shadow-soft transition hover:brightness-105 active:scale-[0.99] disabled:opacity-45 sm:col-span-1 sm:flex-1"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              {complete ? 'Đã đủ 3 khung' : counting !== null ? `Chụp sau ${counting}…` : `Chụp khung ${filled + 1}`}
            </button>

            <button
              onClick={() => inputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/30 bg-white/10 px-3.5 py-3 text-[12.5px] font-semibold text-cream-100 transition hover:bg-white/20"
            >
              <ImagePlus className="h-4 w-4" /> Tải ảnh
            </button>

            <button
              onClick={() => onSaveSettings({ poseGuide: !poseGuide })}
              aria-pressed={poseGuide}
              className={`flex items-center justify-center gap-1.5 rounded-2xl px-3.5 py-3 text-[12.5px] font-semibold transition ${
                poseGuide
                  ? 'bg-blush-100 text-blush-600 ring-1 ring-blush-200'
                  : 'border border-white/30 bg-white/10 text-cream-100 hover:bg-white/20'
              }`}
            >
              <Users className="h-4 w-4" /> Tạo dáng
            </button>

            <input ref={inputRef} type="file" accept="image/*" onChange={onUpload} className="hidden" />
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-4xl border border-white/70 bg-white/85 p-4 shadow-card backdrop-blur">
            <h2 className="font-display text-[13.5px] font-bold text-cocoa-800">Khung ảnh</h2>
            <p className="mt-0.5 text-[11px] text-cocoa-400">Đã chọn: {activeFrame.name}</p>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {FRAMES.map((frame) => {
                const active = frame.id === frameId;
                return (
                  <button
                    key={frame.id}
                    onClick={() => onSaveSettings({ frameId: frame.id })}
                    aria-pressed={active}
                    className={`relative overflow-hidden rounded-2xl border p-2 text-left transition ${
                      active ? 'border-blush-300 shadow-card' : 'border-cream-200 hover:border-blush-200'
                    }`}
                  >
                    <span
                      className="block h-9 w-full rounded-lg ring-1 ring-inset ring-cocoa-900/10"
                      style={{ background: `linear-gradient(135deg, ${frame.swatch[0]}, ${frame.swatch[1]})` }}
                    />
                    <span className="mt-1.5 block text-[11.5px] font-bold text-cocoa-800">{frame.name}</span>
                    <span className="mt-0.5 block text-[9.5px] leading-tight text-cocoa-400">{frame.desc}</span>
                    {active && (
                      <span className="absolute right-1.5 top-1.5 rounded-full bg-white/90 px-1.5 py-0.5 text-[8.5px] font-bold uppercase text-blush-500">
                        Chọn
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between rounded-2xl bg-cream-100 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-cocoa-500">
                <Timer className="h-3.5 w-3.5 text-blush-400" /> Đếm ngược 3 giây mỗi khung
              </p>
              <button
                onClick={() => onSaveSettings({ poseGuide: !poseGuide })}
                className="text-[10.5px] font-bold text-blush-500"
              >
                {poseGuide ? 'Đang bật gợi ý' : 'Đang tắt gợi ý'}
              </button>
            </div>
          </section>

          <section className="rounded-4xl border border-white/70 bg-white/85 p-4 shadow-card backdrop-blur">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[13.5px] font-bold text-cocoa-800">Dải ảnh của bạn</h2>
              <div className="flex gap-1">
                {shots.map((shot, index) => (
                  <span
                    key={index}
                    className={`h-1.5 w-5 rounded-full transition ${shot ? 'bg-blush-400' : 'bg-cream-200'}`}
                  />
                ))}
              </div>
            </div>

            <div className="mt-3 flex gap-2">
              {shots.map((shot, index) => (
                <div key={index} className="relative aspect-[3/4] flex-1 overflow-hidden rounded-xl bg-cream-100">
                  {shot ? (
                    <>
                      <img src={shot} alt={`Khung ${index + 1}`} className="h-full w-full object-cover" />
                      <button
                        onClick={() => clearSlot(index)}
                        aria-label={`Xoá khung ${index + 1}`}
                        className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/45 text-white transition hover:bg-black/65"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </>
                  ) : (
                    <span className="grid h-full w-full place-items-center text-cocoa-300">
                      <Camera className="h-4 w-4" />
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-3 overflow-hidden rounded-2xl bg-cream-100 p-2">
              <canvas
                ref={canvasRef}
                className={`mx-auto block h-auto w-full max-w-[220px] rounded-lg shadow-card transition-opacity ${
                  complete ? 'opacity-100' : 'opacity-70'
                }`}
              />
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button
                onClick={() => download(file)}
                disabled={!file}
                className="flex items-center justify-center gap-1.5 rounded-2xl bg-cocoa-800 px-4 py-2.5 text-[12.5px] font-bold text-cream-50 transition hover:bg-cocoa-900 active:scale-[0.99] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" /> Tải ảnh (.png)
              </button>
              {frameId === 'story' && (
                <button
                  disabled={!file}
                  className="rounded-2xl bg-blush-500 p-3 text-sm font-bold text-white disabled:opacity-40"
                  onClick={() => shareOrDownload(file, download).catch(() => notify('Không chia sẻ được. Bạn có thể tải PNG.', 'error'))}
                >
                  Chia sẻ hoặc tải PNG
                </button>
              )}
              <button
                onClick={() => {
                  resetAll();
                  notify('Đã làm mới dải ảnh', 'info');
                }}
                disabled={filled === 0}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-cream-200 bg-white px-4 py-2.5 text-[12.5px] font-semibold text-cocoa-500 transition hover:border-blush-200 hover:text-blush-500 disabled:opacity-40"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Làm mới
              </button>
            </div>

            <p className="mt-2.5 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-cocoa-400">
              <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-blush-300" />
              Cặp đôi hoàn thành dải 3 khung sẽ được cộng 10 điểm thân thiết. Ảnh chỉ nằm trong bộ nhớ trình duyệt,
              không tải lên máy chủ nào.
            </p>
          </section>

          {ready && complete && (
            <div className="flex items-start gap-2 rounded-2xl border border-blush-100 bg-blush-50/70 px-3.5 py-2.5 text-[11px] leading-relaxed text-cocoa-500">
              <SwitchCamera className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blush-400" />
              Muốn đổi khung? Chọn khung khác rồi tải lại — ảnh sẽ được ghép với khung mới ngay.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
