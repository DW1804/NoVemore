import { useEffect } from 'react';
import { Check, Heart, Info, AlertCircle } from 'lucide-react';

const TONES = {
  error: 'bg-rose-50 text-rose-800 ring-rose-300',
  success: 'bg-white text-cocoa-700 ring-blush-200',
  info: 'bg-white text-cocoa-700 ring-lilac-200',
};

const ICONS = {
  error: <AlertCircle className="h-4 w-4 text-rose-600" />,
  success: <Heart className="h-4 w-4 text-blush-500" fill="currentColor" strokeWidth={0} />,
  info: <Info className="h-4 w-4 text-lilac-500" />,
};

export default function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(onClose, 2600);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 md:bottom-10">
      <div
        role="status"
        className={`animate-fade-up pointer-events-auto flex items-center gap-2.5 rounded-full px-4 py-2.5 text-sm font-medium shadow-soft ring-1 ${
          TONES[toast.tone] || TONES.success
        }`}
      >
        {ICONS[toast.tone] || <Check className="h-4 w-4 text-blush-500" />}
        <span>{toast.message}</span>
      </div>
    </div>
  );
}
