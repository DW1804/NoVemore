import { useState } from 'react';
import { Moon } from 'lucide-react';
import { getTarotArtwork } from '../data/tarotArtwork';

export default function TarotCardArt({
  cardId, name, arcana, roman, reversed = false, emoji = '', className = '',
}) {
  const src = getTarotArtwork(cardId);
  const [failedSrc, setFailedSrc] = useState(null);
  const alt = `Lá bài Tarot ${roman} – ${name} (${arcana}), ${reversed ? 'lá ngược' : 'lá xuôi'}`;

  return (
    <div className={`flex aspect-[4/7] items-center justify-center ${className}`}>
      {src && src !== failedSrc ? (
        <img
          key={src}
          src={src}
          alt={alt}
          decoding="async"
          draggable={false}
          className={`h-full w-full object-contain ${reversed ? 'rotate-180' : ''}`}
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span aria-hidden="true" className="leading-none">{emoji || <Moon size={18} />}</span>
      )}
    </div>
  );
}
