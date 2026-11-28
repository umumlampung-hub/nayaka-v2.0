export function extractGoogleDriveFileId(rawUrl: string): string | null {
  const url = rawUrl.trim();
  if (!url || url.startsWith('data:')) return null;

  // Format: https://drive.google.com/file/d/FILE_ID/view...
  const filePathMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (filePathMatch?.[1]) return filePathMatch[1];

  // Format: https://drive.google.com/uc?export=view&id=FILE_ID atau open?id=... atau thumbnail?id=...
  if (/drive\.google\.com/i.test(url)) {
    const idParamMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/i);
    if (idParamMatch?.[1]) return idParamMatch[1];
  }

  // Format: https://lh3.googleusercontent.com/d/FILE_ID...
  const lh3Match = url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i);
  if (lh3Match?.[1]) return lh3Match[1];

  return null;
}

export function normalizeImageUrl(rawUrl?: string): string {
  const url = String(rawUrl ?? '').trim();
  if (!url) return '';
  if (url.startsWith('data:image/')) return url;

  const driveId = extractGoogleDriveFileId(url);
  if (driveId) {
    return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1000`;
  }
  return url;
}

export function getImageCandidateUrls(rawUrl?: string): string[] {
  const url = String(rawUrl ?? '').trim();
  if (!url) return [];
  if (url.startsWith('data:image/')) return [url];

  const driveId = extractGoogleDriveFileId(url);
  if (driveId) {
    return [
      `https://drive.google.com/thumbnail?id=${driveId}&sz=w1000`,
      `https://lh3.googleusercontent.com/d/${driveId}=w1000`,
      `https://drive.google.com/uc?export=view&id=${driveId}`,
    ];
  }
  return [url];
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function renderCompressedCanvas(
  img: HTMLImageElement,
  maxDim: number,
  quality: number
): string {
  const srcW = img.naturalWidth || img.width || maxDim;
  const srcH = img.naturalHeight || img.height || maxDim;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressImageToDataUrl(
  file: File,
  options?: { maxDim?: number; quality?: number; maxChars?: number }
): Promise<{ dataUrl: string; compactDataUrl: string; mimeType: string }> {
  const maxDim = options?.maxDim ?? 720;
  const quality = options?.quality ?? 0.84;
  const maxChars = options?.maxChars ?? 45000;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca file gambar'));
      el.src = objectUrl;
    });

    const dataUrl = renderCompressedCanvas(img, maxDim, quality);
    let compactDataUrl = dataUrl;
    if (compactDataUrl.length > maxChars) {
      compactDataUrl = renderCompressedCanvas(img, 400, 0.76);
    }
    if (compactDataUrl.length > maxChars) {
      compactDataUrl = renderCompressedCanvas(img, 280, 0.68);
    }
    return {
      dataUrl,
      compactDataUrl,
      mimeType: 'image/jpeg',
    };
  } catch {
    const raw = await readFileAsDataUrl(file);
    return {
      dataUrl: raw,
      compactDataUrl: raw,
      mimeType: file.type || 'image/jpeg',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
