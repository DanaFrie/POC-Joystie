import { getFirebaseApp } from '@/lib/firebase';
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

/** Draw the deal badge and store it on the deal, the same role as the agreement image. */
export async function storeDealBadge(input: {
  parentId: string;
  dealId: string;
  childName: string;
  weeklyBudget: number;
  targetHours: number;
  hourlyRate: number;
}): Promise<string> {
  if (typeof document === 'undefined') {
    throw new Error('badge upload needs a browser');
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 504;
    canvas.height = 824;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('badge canvas missing');
    ctx.fillStyle = '#05161A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 48px Rubik, sans-serif';
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillText(input.childName || 'דיל', canvas.width / 2, 180);
    ctx.font = '700 72px Rubik, sans-serif';
    ctx.fillText(`₪${input.weeklyBudget}`, canvas.width / 2, 360);
    ctx.font = '400 36px Rubik, sans-serif';
    ctx.fillText(`${input.targetHours} שעות ביום`, canvas.width / 2, 460);
    ctx.fillText(`₪${input.hourlyRate} לשעה`, canvas.width / 2, 530);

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
