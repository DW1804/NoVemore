import { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react';
import { registerSW } from '../lib/registerSW';
import { disposeDraftGuard, initDraftGuard, isDraftBlocked, subscribeDraftGuard } from '../lib/draftGuard';

// Fixed bottom indicators: offline notice (display only — never fakes
// success or queues writes) and the PWA update notice. There is no
// "Cập nhật" action: a waiting worker activates only after all tabs close.
export default function OfflineBanner() {
  const [offline, setOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false,
  );
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [promptSafe, setPromptSafe] = useState(true);
  const [draftBlocked, setDraftBlocked] = useState(false);

  // Never surface the update notice mid-typing or in a background tab:
  // re-check on visibility changes and whenever focus moves.
  useEffect(() => {
    const check = () => {
      const focused = document.activeElement;
      const typing =
        focused && ['INPUT', 'TEXTAREA', 'SELECT'].includes(focused.tagName);
      setPromptSafe(document.visibilityState === 'visible' && !typing);
    };
    check();
    document.addEventListener('visibilitychange', check);
    document.addEventListener('focusin', check);
    document.addEventListener('focusout', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      document.removeEventListener('focusin', check);
      document.removeEventListener('focusout', check);
    };
  }, []);

  useEffect(() => {
    initDraftGuard();
    setDraftBlocked(isDraftBlocked());
    const unsubscribe = subscribeDraftGuard(setDraftBlocked);
    const unregisterSW = registerSW({ onUpdate: () => setUpdateAvailable(true) });
    return () => {
      unsubscribe();
      unregisterSW();
      disposeDraftGuard();
    };
  }, []);

  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (!offline && !updateAvailable) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
      {offline && (
        <p
          role="status"
          className="pointer-events-auto flex items-center gap-2 rounded-full bg-cocoa-800/90 px-4 py-2 text-[12.5px] font-medium text-cream-50 shadow-soft backdrop-blur"
        >
          <WifiOff className="h-3.5 w-3.5" />
          Mất kết nối mạng — một số tính năng cần mạng sẽ tạm dừng.
        </p>
      )}
      {updateAvailable && promptSafe && (
        <div
          role="alert"
          className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-white/95 px-4 py-2.5 shadow-card ring-1 ring-blush-200 backdrop-blur"
        >
          <RefreshCw className="h-4 w-4 text-blush-500" />
          <p className="text-[12.5px] font-semibold text-cocoa-700">
            Có phiên bản mới — hãy lưu công việc và đóng các tab để cập nhật.
          </p>
          {draftBlocked && (
            <p className="flex items-center gap-1.5 text-[12px] font-medium text-blush-600">
              <AlertTriangle className="h-3.5 w-3.5" />
              Còn dữ liệu chưa lưu.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
