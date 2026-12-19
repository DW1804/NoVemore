export const SHOTS = 3;

export const STRIP = {
  photoW: 720,
  photoH: 520,
  pad: 44,
  gap: 22,
  topPad: 88,
  footer: 148,
};

export const FRAMES = [
  { id: 'story', name: 'Story 9:16', desc: '1080 × 1920 · Pastel', swatch: ['#FFF1F2', '#DDD6FE'], ink: '#FB7185' },
  {
    id: 'pastel',
    name: 'Pastel Kiss',
    desc: 'Kem hồng, tim bay, viền nét đứt',
    swatch: ['#FFF1F2', '#FECDD3'],
    ink: '#FB7185',
  },
  {
    id: 'polaroid',
    name: 'Polaroid',
    desc: 'Giấy ảnh cũ, băng dính lilac',
    swatch: ['#FFFDFA', '#EDE9FE'],
    ink: '#8A7269',
  },
  {
    id: 'film',
    name: 'Film Strip',
    desc: 'Phim 35mm, nền nâu tối',
    swatch: ['#41332F', '#2F2421'],
    ink: '#FBEFE6',
  },
  {
    id: 'lilac',
    name: 'Lilac Dream',
    desc: 'Tím pastel, lấp lánh sao nhỏ',
    swatch: ['#F5F3FF', '#DDD6FE'],
    ink: '#8B5CF6',
  },
];

export const frameOf = (id) => FRAMES.find((frame) => frame.id === id) || FRAMES.find(frame => frame.id === 'pastel');

export const STRIP_META = {
  story: { pad: 60, gap: 30, topPad: 100, footer: 200, photoW: 960 },
  pastel: { pad: 44, gap: 22, topPad: 92, footer: 150 },
  polaroid: { pad: 34, gap: 26, topPad: 74, footer: 168 },
  film: { pad: 54, gap: 18, topPad: 84, footer: 132 },
  lilac: { pad: 40, gap: 24, topPad: 92, footer: 146 },
};

export function stripMetrics(frameId = 'pastel', shots = SHOTS) {
  const meta = STRIP_META[frameId] || STRIP_META.pastel;
  const photoW = meta.photoW ?? STRIP.photoW;
  const W = photoW + meta.pad * 2;
  const slots = Array.from({ length: shots }, (_, index) => ({
    x: meta.pad,
    y: meta.topPad + index * (STRIP.photoH + meta.gap),
    w: photoW,
    h: STRIP.photoH,
  }));
  const H = meta.topPad + shots * STRIP.photoH + (shots - 1) * meta.gap + meta.footer;
  return { W, H, meta, slots };
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function coverRect(image, x, y, w, h) {
  const ratio = Math.max(w / image.width, h / image.height);
  const sw = w / ratio;
  const sh = h / ratio;
  return {
    sx: (image.width - sw) / 2,
    sy: (image.height - sh) / 2,
    sw,
    sh,
  };
}

function drawCover(ctx, image, slot, radius) {
  const { sx, sy, sw, sh } = coverRect(image, slot.x, slot.y, slot.w, slot.h);
  ctx.save();
  roundRectPath(ctx, slot.x, slot.y, slot.w, slot.h, radius);
  ctx.clip();
  ctx.drawImage(image, sx, sy, sw, sh, slot.x, slot.y, slot.w, slot.h);
  ctx.restore();
}

function drawPlaceholder(ctx, slot, radius) {
  ctx.save();
  roundRectPath(ctx, slot.x, slot.y, slot.w, slot.h, radius);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fill();
  ctx.setLineDash([14, 12]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(251, 113, 133, 0.5)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(111, 90, 82, 0.45)';
  ctx.font = '600 34px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Ảnh trống', slot.x + slot.w / 2, slot.y + slot.h / 2);
  ctx.restore();
}

function spacedText(ctx, text, x, y, spacing) {
  const chars = [...text];
  const widths = chars.map((char) => ctx.measureText(char).width);
  const total = widths.reduce((sum, width) => sum + width, 0) + spacing * (chars.length - 1);
  let cursor = x - total / 2;
  chars.forEach((char, index) => {
    ctx.fillText(char, cursor + widths[index] / 2, y);
    cursor += widths[index] + spacing;
  });
}

function drawHeart(ctx, cx, cy, size, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.32);
  ctx.bezierCurveTo(cx - size, cy - size * 0.35, cx - size * 0.34, cy - size, cx, cy - size * 0.36);
  ctx.bezierCurveTo(cx + size * 0.34, cy - size, cx + size, cy - size * 0.35, cx, cy + size * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSparkle(ctx, cx, cy, size, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - size);
  ctx.quadraticCurveTo(cx + size * 0.18, cy - size * 0.18, cx + size, cy);
  ctx.quadraticCurveTo(cx + size * 0.18, cy + size * 0.18, cx, cy + size);
  ctx.quadraticCurveTo(cx - size * 0.18, cy + size * 0.18, cx - size, cy);
  ctx.quadraticCurveTo(cx - size * 0.18, cy - size * 0.18, cx, cy - size);
  ctx.fill();
  ctx.restore();
}

function drawCaption(ctx, { W, H, footerTop, title, subtitle, color, font }) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = font || '700 56px "Caveat", "Quicksand", cursive';
  ctx.fillText(title, W / 2, footerTop + 52);
  ctx.font = '500 24px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.globalAlpha = 0.75;
  ctx.fillText(subtitle, W / 2, footerTop + 100);
  ctx.globalAlpha = 1;
}

function drawPastel(ctx, { W, H, slots, images, meta, dateText }) {
  const gradient = ctx.createLinearGradient(0, 0, W, H);
  gradient.addColorStop(0, '#FFFBF7');
  gradient.addColorStop(0.55, '#FFF1F2');
  gradient.addColorStop(1, '#F5F3FF');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#FECDD3';
  ctx.beginPath();
  ctx.arc(W - 40, 30, 160, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#DDD6FE';
  ctx.beginPath();
  ctx.arc(30, H - 60, 150, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawHeart(ctx, W - 92, 60, 26, '#FB7185', 0.7);
  drawHeart(ctx, 96, meta.topPad + 26, 18, '#FDA4AF', 0.8);
  drawSparkle(ctx, W - 120, H - 118, 20, '#A78BFA', 0.65);
  drawSparkle(ctx, 70, H - 150, 14, '#FB7185', 0.55);

  slots.forEach((slot, index) => {
    ctx.save();
    roundRectPath(ctx, slot.x - 8, slot.y - 8, slot.w + 16, slot.h + 16, 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fill();
    ctx.restore();
    if (images[index]) drawCover(ctx, images[index], slot, 18);
    else drawPlaceholder(ctx, slot, 18);
  });

  ctx.save();
  ctx.setLineDash([10, 9]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(251, 113, 133, 0.45)';
  roundRectPath(ctx, 18, 18, W - 36, H - 36, 28);
  ctx.stroke();
  ctx.restore();

  drawCaption(ctx, {
    W,
    H,
    footerTop: meta.topPad + slots.length * STRIP.photoH + (slots.length - 1) * meta.gap,
    title: 'NoVemore',
    subtitle: dateText,
    color: '#E11D48',
  });
}

function drawPolaroid(ctx, { W, H, slots, images, meta, dateText }) {
  ctx.fillStyle = '#F6EFE8';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.shadowColor = 'rgba(120, 90, 80, 0.22)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, 12, 12, W - 24, H - 24, 10);
  ctx.fill();
  ctx.restore();

  slots.forEach((slot, index) => {
    ctx.save();
    ctx.fillStyle = '#F3EDE6';
    ctx.fillRect(slot.x - 6, slot.y - 6, slot.w + 12, slot.h + 12);
    ctx.restore();
    if (images[index]) drawCover(ctx, images[index], slot, 4);
    else drawPlaceholder(ctx, slot, 4);
  });

  const footerTop = meta.topPad + slots.length * STRIP.photoH + (slots.length - 1) * meta.gap;

  ctx.save();
  ctx.translate(70, 34);
  ctx.rotate(-0.16);
  ctx.fillStyle = 'rgba(196, 181, 253, 0.65)';
  ctx.fillRect(-46, -20, 118, 42);
  ctx.translate(W - 140, 0);
  ctx.rotate(0.32);
  ctx.fillStyle = 'rgba(253, 164, 175, 0.55)';
  ctx.fillRect(-46, -20, 118, 42);
  ctx.restore();

  drawCaption(ctx, {
    W,
    H,
    footerTop,
    title: 'NoVemore',
    subtitle: dateText,
    color: '#5B4A44',
  });
}

function drawFilm(ctx, { W, H, slots, images, meta, dateText }) {
  const gradient = ctx.createLinearGradient(0, 0, W, H);
  gradient.addColorStop(0, '#41332F');
  gradient.addColorStop(1, '#241B19');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  const holeW = 26;
  const holeH = 20;
  const step = 46;
  ctx.fillStyle = 'rgba(255, 251, 247, 0.9)';
  for (let y = meta.topPad; y < H - meta.footer + 40; y += step) {
    roundRectPath(ctx, 14, y, holeW, holeH, 6);
    ctx.fill();
    roundRectPath(ctx, W - 14 - holeW, y, holeW, holeH, 6);
    ctx.fill();
  }

  slots.forEach((slot, index) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 251, 247, 0.85)';
    ctx.lineWidth = 5;
    if (images[index]) {
      drawCover(ctx, images[index], slot, 2);
      ctx.strokeRect(slot.x - 2, slot.y - 2, slot.w + 4, slot.h + 4);
    } else {
      drawPlaceholder(ctx, slot, 2);
    }
    ctx.restore();
  });

  const footerTop = meta.topPad + slots.length * STRIP.photoH + (slots.length - 1) * meta.gap;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 239, 230, 0.92)';
  ctx.font = '700 40px "Quicksand", "Be Vietnam Pro", sans-serif';
  spacedText(ctx, 'NOVEMORE', W / 2, footerTop + 46, 10);
  ctx.fillStyle = 'rgba(253, 164, 175, 0.95)';
  ctx.font = '500 22px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText(`35mm · ${dateText}`, W / 2, footerTop + 96);
  ctx.restore();

  drawSparkle(ctx, W - 62, 44, 16, '#FDA4AF', 0.8);
}

function drawLilac(ctx, { W, H, slots, images, meta, dateText }) {
  const gradient = ctx.createLinearGradient(0, 0, W, H);
  gradient.addColorStop(0, '#F5F3FF');
  gradient.addColorStop(0.5, '#FDF4FF');
  gradient.addColorStop(1, '#EDE9FE');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#DDD6FE';
  ctx.beginPath();
  ctx.arc(W / 2, -30, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawSparkle(ctx, 80, 52, 20, '#C4B5FD', 0.9);
  drawSparkle(ctx, W - 86, 46, 26, '#A78BFA', 0.7);
  drawSparkle(ctx, 58, H - 96, 16, '#FDA4AF', 0.75);
  drawSparkle(ctx, W - 70, H - 130, 22, '#C4B5FD', 0.8);
  drawHeart(ctx, W / 2, 40, 16, '#FB7185', 0.75);

  slots.forEach((slot, index) => {
    ctx.save();
    ctx.shadowColor = 'rgba(139, 92, 246, 0.24)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#FFFFFF';
    roundRectPath(ctx, slot.x - 10, slot.y - 10, slot.w + 20, slot.h + 20, 26);
    ctx.fill();
    ctx.restore();
    if (images[index]) drawCover(ctx, images[index], slot, 16);
    else drawPlaceholder(ctx, slot, 16);
  });

  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  roundRectPath(ctx, 16, 16, W - 32, H - 32, 30);
  ctx.stroke();
  ctx.restore();

  drawCaption(ctx, {
    W,
    H,
    footerTop: meta.topPad + slots.length * STRIP.photoH + (slots.length - 1) * meta.gap,
    title: 'NoVemore',
    subtitle: dateText,
    color: '#6D28D9',
  });
}

const RENDERERS = {
  story: drawPastel,
  pastel: drawPastel,
  polaroid: drawPolaroid,
  film: drawFilm,
  lilac: drawLilac,
};

export function drawStrip(ctx, { frameId, images = [], dateText = '', shots = SHOTS }) {
  const { W, H, meta, slots } = stripMetrics(frameId, shots);
  ctx.clearRect(0, 0, W, H);
  const renderer = RENDERERS[frameId] || RENDERERS.pastel;
  renderer(ctx, { W, H, meta, slots, images, dateText, shots });
  return { W, H };
}

export async function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Không đọc được ảnh.'));
    image.src = src;
  });
}

export function captureVideo(video, mirror = true) {
  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.92);
}

export function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.readAsDataURL(file);
  });
}

export function todayLabel() {
  return new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export async function shareOrDownload(file, download, device = navigator) {
  const files = [file];
  if (!device.share || !device.canShare?.({ files })) return download(file);
  try {
    await device.share({ files });
  } catch (error) {
    if (error.name !== 'AbortError') throw error;
  }
}
