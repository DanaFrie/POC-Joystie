import { DEAL_SETUP_ASSETS } from '@/constants/deal-setup';
import { getFirebaseApp } from '@/lib/firebase';
import { formatHebrewHoursLabel, formatNumber } from '@/utils/formatting';
import { createContextLogger } from '@/utils/logger';

const logger = createContextLogger('DealBadge');

function canvasBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

async function badgeImage(canvas: HTMLCanvasElement): Promise<{
  blob: Blob;
  contentType: string;
  ext: 'webp' | 'png';
}> {
  const webp = await canvasBlob(canvas, 'image/webp', 0.9);
  if (webp) return { blob: webp, contentType: 'image/webp', ext: 'webp' };
  const png = await canvasBlob(canvas, 'image/png');
  if (png) return { blob: png, contentType: 'image/png', ext: 'png' };
  throw new Error('badge blob missing');
}

type DealBadgeFields = {
  childName: string;
  weeklyBudget: number;
  targetHours: number;
  hourlyRate: number;
};

const BADGE_W = 252;
const BADGE_H = 412;
const BADGE_SCALE = 2;

function px(n: number): number {
  return n * BADGE_SCALE;
}

/** The on-screen badge uses next/font's Rubik, not a font named Rubik. */
async function loadBadgeTypeface(): Promise<string> {
  const fromVar = getComputedStyle(document.documentElement)
    .getPropertyValue('--font-rubik')
    .trim();
  const family = fromVar ? `${fromVar}, Rubik, sans-serif` : 'Rubik, sans-serif';
  if (document.fonts?.load) {
    const size = px(26);
    await Promise.all(
      [400, 600, 700, 800].map((weight) => document.fonts.load(`${weight} ${size}px ${family}`))
    );
    await document.fonts.ready;
  }
  return family;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('badge art missing'));
    image.src = src;
  });
}

function traceRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawContain(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const scale = Math.min(w / image.width, h / image.height);
  const dw = image.width * scale;
  const dh = image.height * scale;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const scale = Math.max(w / image.width, h / image.height);
  const dw = image.width * scale;
  const dh = image.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function paintGlass(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  blurPx: number,
  stroke: string,
  strokeWidth: number
) {
  const pad = Math.ceil(blurPx * 2);
  const sample = document.createElement('canvas');
  sample.width = Math.max(1, Math.ceil(w + pad * 2));
  sample.height = Math.max(1, Math.ceil(h + pad * 2));
  const sampleCtx = sample.getContext('2d');
  if (!sampleCtx) return;
  sampleCtx.filter = `blur(${blurPx}px)`;
  sampleCtx.drawImage(
    ctx.canvas,
    x - pad,
    y - pad,
    w + pad * 2,
    h + pad * 2,
    0,
    0,
    sample.width,
    sample.height
  );
  ctx.save();
  traceRoundRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.drawImage(sample, pad, pad, w, h, x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.save();
  traceRoundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = strokeWidth;
  ctx.stroke();
  ctx.restore();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(next).width > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawTrendingDown(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 12, size / 12);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 0.71;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(1.41943, 3.3125);
  ctx.lineTo(3.31287, 5.20593);
  ctx.bezierCurveTo(3.73063, 5.62372, 3.93952, 5.83256, 4.19588, 5.85566);
  ctx.bezierCurveTo(4.23826, 5.8595, 4.2809, 5.8595, 4.32328, 5.85566);
  ctx.bezierCurveTo(4.57964, 5.83256, 4.78851, 5.62372, 5.2063, 5.20593);
  ctx.bezierCurveTo(5.62408, 4.78815, 5.83293, 4.57928, 6.0893, 4.55619);
  ctx.bezierCurveTo(6.13171, 4.55237, 6.17432, 4.55237, 6.21673, 4.55619);
  ctx.bezierCurveTo(6.4731, 4.57928, 6.68195, 4.78815, 7.09973, 5.20593);
  ctx.lineTo(9.46652, 7.57272);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(9.8091, 5.67969);
  ctx.bezierCurveTo(9.8091, 5.67969, 10.1037, 7.62093, 9.8091, 7.91555);
  ctx.bezierCurveTo(9.51448, 8.21017, 7.57324, 7.91555, 7.57324, 7.91555);
  ctx.stroke();
  ctx.restore();
}

/** Raster of the on-screen deal badge (jar, Dori, timer), from the deal's saved numbers. */
export async function renderDealBadgeCanvas(input: DealBadgeFields): Promise<HTMLCanvasElement> {
  if (typeof document === 'undefined') {
    throw new Error('badge upload needs a browser');
  }
  const [jar, dori, timer] = await Promise.all([
    loadImage(DEAL_SETUP_ASSETS.dealJar),
    loadImage(DEAL_SETUP_ASSETS.dealDori),
    loadImage(DEAL_SETUP_ASSETS.dealTimer),
  ]);
  const typeface = await loadBadgeTypeface();

  const canvas = document.createElement('canvas');
  canvas.width = px(BADGE_W);
  canvas.height = px(BADGE_H);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('badge canvas missing');
  ctx.imageSmoothingQuality = 'high';

  ctx.save();
  traceRoundRect(ctx, 0, 0, canvas.width, canvas.height, px(40));
  ctx.clip();
  ctx.fillStyle = '#05161A';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const glow = (cx: number, cy: number) => {
    ctx.save();
    ctx.filter = `blur(${px(96)}px)`;
    ctx.fillStyle = 'rgba(0, 255, 179, 0.9)';
    ctx.beginPath();
    ctx.arc(cx, cy, px(85), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  glow(px(-82 + 85), px(-159 + 85));
  glow(px(134 + 85), px(379 + 85));

  const childName = input.childName.trim() || 'הילד';
  const title = `הדיל של ${childName} לשבוע`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.direction = 'rtl';
  let titleSize = 23;
  ctx.font = `700 ${px(titleSize)}px ${typeface}`;
  while (titleSize > 14 && ctx.measureText(title).width > px(228)) {
    titleSize -= 1;
    ctx.font = `700 ${px(titleSize)}px ${typeface}`;
  }
  ctx.fillText(title, canvas.width / 2, px(30));

  drawCover(ctx, dori, px(142), px(127), px(109), px(109));
  drawContain(ctx, jar, px(56), px(56), px(130), px(200));

  const chipX = px(24);
  const chipY = px(114);
  const chipW = px(90);
  const chipH = px(71);
  paintGlass(
    ctx,
    chipX,
    chipY,
    chipW,
    chipH,
    px(23),
    'rgba(0, 0, 0, 0.05)',
    px(13),
    'rgba(255, 255, 255, 0.3)',
    px(0.9)
  );
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.font = `400 ${px(10)}px ${typeface}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.direction = 'rtl';
  ctx.fillText('דמי הכיס שלך', chipX + chipW / 2, chipY + px(13));

  const budgetLabel = formatNumber(input.weeklyBudget, 0);
  ctx.textBaseline = 'alphabetic';
  ctx.direction = 'ltr';
  ctx.font = `800 ${px(26)}px ${typeface}`;
  const budgetWidth = ctx.measureText(budgetLabel).width;
  ctx.font = `400 ${px(13)}px ${typeface}`;
  const shekelWidth = ctx.measureText('₪').width;
  const amountLeft = chipX + chipW / 2 - (shekelWidth + budgetWidth) / 2;
  const amountBaseline = chipY + px(13 + 13 + 26);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.font = `400 ${px(13)}px ${typeface}`;
  ctx.fillText('₪', amountLeft, amountBaseline);
  ctx.font = `800 ${px(26)}px ${typeface}`;
  ctx.fillText(budgetLabel, amountLeft + shekelWidth, amountBaseline);

  const panelX = px(18);
  const panelY = px(237);
  const panelW = px(208);
  const panelH = px(14 + 62 + 14 + 16 + 16 + 14);
  paintGlass(
    ctx,
    panelX,
    panelY,
    panelW,
    panelH,
    px(22),
    'rgba(255, 255, 255, 0.05)',
    px(5.5),
    'rgba(255, 255, 255, 0.3)',
    px(0.55)
  );

  const innerLeft = panelX + px(9);
  const innerRight = panelX + panelW - px(9);
  const timerY = panelY + px(14);
  const timerWinX = innerLeft;
  const timerWinW = px(61);
  const timerWinH = px(62);
  ctx.save();
  ctx.beginPath();
  ctx.rect(timerWinX, timerY, timerWinW, timerWinH);
  ctx.clip();
  ctx.drawImage(
    timer,
    timerWinX + timerWinW * -0.3149,
    timerY,
    timerWinW * 1.5252,
    timerWinH
  );
  ctx.restore();

  const faceLabel =
    input.targetHours % 1 === 0
      ? formatNumber(input.targetHours, 0)
      : formatNumber(input.targetHours, 1);
  ctx.save();
  ctx.translate(timerWinX + px(34), timerY + px(32));
  ctx.rotate((13 * Math.PI) / 180);
  ctx.fillStyle = '#071E23';
  ctx.font = `600 ${px(11)}px ${typeface}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.direction = 'ltr';
  ctx.fillText(faceLabel, 0, 0);
  ctx.restore();

  const targetLabel = formatHebrewHoursLabel(input.targetHours);
  const copyMax = innerRight - (timerWinX + px(73)) - px(8);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.direction = 'rtl';
  ctx.font = `700 ${px(15)}px ${typeface}`;
  const titleLines = wrapLines(ctx, `עד ${targetLabel} ביום`, copyMax);
  ctx.font = `400 ${px(13)}px ${typeface}`;
  const subLines = wrapLines(ctx, 'דמי הכיס נשמרים במלואם!', copyMax);
  const titleLineH = px(20);
  const subLineH = px(13.5);
  const copyBlockH = titleLines.length * titleLineH + subLines.length * subLineH;
  let copyY = timerY + (px(62) - copyBlockH) / 2;
  ctx.font = `700 ${px(15)}px ${typeface}`;
  for (const line of titleLines) {
    ctx.fillText(line, innerRight, copyY);
    copyY += titleLineH;
  }
  ctx.font = `400 ${px(13)}px ${typeface}`;
  for (const line of subLines) {
    ctx.fillText(line, innerRight, copyY);
    copyY += subLineH;
  }

  const dashY = timerY + px(62 + 14);
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.setLineDash([px(3), px(3)]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerLeft, dashY);
  ctx.lineTo(innerRight, dashY);
  ctx.stroke();
  ctx.restore();

  const rateLabel = formatNumber(input.hourlyRate, input.hourlyRate % 1 === 0 ? 0 : 1);
  ctx.font = `700 ${px(9)}px ${typeface}`;
  ctx.direction = 'ltr';
  const rateShekelW = ctx.measureText('₪').width;
  const rateNumberW = ctx.measureText(rateLabel).width;
  const rateLessW = ctx.measureText(' פחות').width;
  const pillH = px(16);
  const pillW = px(4) + px(12) + px(4) + rateShekelW + rateNumberW + rateLessW + px(4);
  const pillY = dashY + px(16);
  const pillX = innerLeft;
  traceRoundRect(ctx, pillX, pillY, pillW, pillH, px(5));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.fill();
  drawTrendingDown(ctx, pillX + px(4), pillY + (pillH - px(12)) / 2, px(12));
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${px(9)}px ${typeface}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.direction = 'ltr';
  let rateX = pillX + px(4 + 12 + 4);
  const rateMid = pillY + pillH / 2;
  ctx.fillText('₪', rateX, rateMid);
  rateX += rateShekelW;
  ctx.fillText(rateLabel, rateX, rateMid);
  rateX += rateNumberW;
  ctx.fillText(' פחות', rateX, rateMid);

  const phrase = 'כל שעה מעבר לזמן הזה =';
  const phraseMax = Math.max(px(40), innerRight - (pillX + pillW) - px(6));
  let phrasePx = 11;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  while (phrasePx > 7) {
    ctx.font = `600 ${px(phrasePx)}px ${typeface}`;
    if (ctx.measureText(phrase).width <= phraseMax) break;
    phrasePx -= 0.5;
  }
  ctx.fillText(phrase, innerRight, pillY + pillH / 2);

  ctx.restore();
  return canvas;
}

/** Draw the deal badge and store it on the deal, the same role as the agreement image. */
export async function storeDealBadge(input: DealBadgeFields & {
  parentId: string;
  dealId: string;
}): Promise<string> {
  if (typeof document === 'undefined') {
    throw new Error('badge upload needs a browser');
  }
  try {
    const canvas = await renderDealBadgeCanvas(input);
    const image = await badgeImage(canvas);
    const app = await getFirebaseApp();
    const { getStorage, ref, uploadBytes } = await import('firebase/storage');
    const storage = getStorage(
      app,
      storageGsUrl(app.options.projectId || '', app.options.storageBucket)
    );
    const storagePath = `families/${input.parentId}/deals/${input.dealId}/badge.${image.ext}`;
    await uploadBytes(ref(storage, storagePath), image.blob, {
      contentType: image.contentType,
    });
    return storagePath;
  } catch (error) {
    logger.warn('Deal badge upload failed', error);
    throw error;
  }
}

function storageGsUrl(projectId: string, configured?: string): string {
  // Static env reads so Next inlines them. A reused Firebase app can have
  // an empty storageBucket even after config starts setting one.
  const fromEnv = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  const fromProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const bucket =
    configured ||
    fromEnv ||
    (projectId ? `${projectId}.firebasestorage.app` : '') ||
    (fromProject ? `${fromProject}.firebasestorage.app` : '');
  if (!bucket) throw new Error('badge storage bucket missing');
  return bucket.startsWith('gs://') ? bucket : `gs://${bucket}`;
}

/** Public download URL for a stored deal badge. */
export async function dealBadgeDownloadUrl(storagePath: string): Promise<string> {
  const app = await getFirebaseApp();
  const { getStorage, ref, getDownloadURL } = await import('firebase/storage');
  const storage = getStorage(
    app,
    storageGsUrl(app.options.projectId || '', app.options.storageBucket)
  );
  return getDownloadURL(ref(storage, storagePath));
}

function saveBlob(blob: Blob, fileName: string) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

/** Download the designed deal badge from the numbers saved on the deal. */
export async function downloadDesignedDealBadge(
  input: DealBadgeFields & { fileName: string }
): Promise<void> {
  const canvas = await renderDealBadgeCanvas(input);
  const image = await badgeImage(canvas);
  saveBlob(image.blob, input.fileName);
}

/** Save the stored deal badge to the operator's computer. */
export async function downloadDealBadge(storagePath: string, fileName: string): Promise<void> {
  const url = await dealBadgeDownloadUrl(storagePath);
  const response = await fetch(url);
  if (!response.ok) throw new Error('badge download failed');
  const blob = await response.blob();
  saveBlob(blob, fileName);
}
