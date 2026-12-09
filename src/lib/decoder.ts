import { browser } from 'wxt/browser';
import { prepareZXingModule, readBarcodes, type ReaderOptions } from 'zxing-wasm/reader';
import type { Region } from './messages';
import type { DecodedCode } from './types';

/** Copied into the package root by the `build:publicAssets` hook in wxt.config.ts. */
const WASM_PATH = '/zxing_reader.wasm' as Parameters<typeof browser.runtime.getURL>[0];

let prepared = false;

/** Loads the bundled wasm file from the extension package (never from a CDN). */
function ensureModule(): void {
  if (prepared) return;
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith('.wasm') ? browser.runtime.getURL(WASM_PATH) : prefix + path,
    },
  });
  prepared = true;
}

const READER_OPTIONS: ReaderOptions = {
  formats: [
    'QRCode', 'MicroQRCode', 'RMQRCode', 'DataMatrix', 'Aztec', 'PDF417',
    'EAN13', 'EAN8', 'UPCA', 'UPCE', 'Code128', 'Code39', 'Code93', 'ITF', 'Codabar',
  ],
  tryHarder: true,
  tryRotate: true,
  tryInvert: true,
  tryDownscale: true,
  maxNumberOfSymbols: 12,
};

/**
 * Draws the bitmap on a white canvas with a quiet zone around it (tight crops
 * often cut off the margin a QR code needs) and an optional integer upscale.
 */
function toImageData(bitmap: ImageBitmap, scale: number, padRatio: number): ImageData {
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  const pad = Math.round(Math.max(w, h) * padRatio);
  const canvas = new OffscreenCanvas(w + pad * 2, h + pad * 2);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D context unavailable');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = scale === 1;
  ctx.drawImage(bitmap, pad, pad, w, h);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

async function read(data: ImageData): Promise<DecodedCode[]> {
  const results = await readBarcodes(data, READER_OPTIONS);
  return results
    .filter((r) => r.isValid && r.text.trim())
    .map((r) => ({ text: r.text, format: String(r.format) }));
}

function dedupe(codes: DecodedCode[]): DecodedCode[] {
  const seen = new Set<string>();
  return codes.filter((c) => {
    const key = `${c.format}\u0000${c.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Decodes every QR code / barcode found in the image. When a region is given,
 * the image is a screenshot and only that area (in CSS pixels) is scanned;
 * the device pixel ratio and page zoom are derived from the screenshot size.
 */
export async function decodeBlob(blob: Blob, region?: Region): Promise<DecodedCode[]> {
  ensureModule();
  const bitmap = region ? await cropBitmap(blob, region) : await createImageBitmap(blob);
  try {
    let codes = await read(toImageData(bitmap, 1, 0.1));
    // Small codes (thumbnails, zoomed out pages) decode better when enlarged.
    if (codes.length === 0 && Math.max(bitmap.width, bitmap.height) < 480) {
      codes = await read(toImageData(bitmap, 2, 0.1));
    }
    return dedupe(codes);
  } finally {
    bitmap.close();
  }
}

async function cropBitmap(blob: Blob, region: Region): Promise<ImageBitmap> {
  const full = await createImageBitmap(blob);
  try {
    const sx = full.width / region.viewportWidth;
    const sy = full.height / region.viewportHeight;
    const x = Math.max(0, Math.round(region.x * sx));
    const y = Math.max(0, Math.round(region.y * sy));
    const w = Math.min(full.width - x, Math.round(region.width * sx));
    const h = Math.min(full.height - y, Math.round(region.height * sy));
    if (w <= 0 || h <= 0) throw new Error('Empty selection');
    return await createImageBitmap(full, x, y, w, h);
  } finally {
    full.close();
  }
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function decodeDataUrl(dataUrl: string, region?: Region): Promise<DecodedCode[]> {
  return decodeBlob(await dataUrlToBlob(dataUrl), region);
}
