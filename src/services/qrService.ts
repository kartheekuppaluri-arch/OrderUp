import { z } from 'zod';
import { fetchWithTimeout } from '@/utils/http';
import { normaliseWebLink } from '@/utils/validation';

/** Static QR codes from goQR.me / QRServer. https://goqr.me/api/ */
const CREATE_API = 'https://api.qrserver.com/v1/create-qr-code/';
const READ_API = 'https://api.qrserver.com/v1/read-qr-code/';

/** The service suggests staying under 900; shorter codes also scan from further away. */
export const MAX_QR_TEXT = 600;
/** Dark on light with a clear difference, so cheap phone cameras can read it. */
export const MIN_QR_CONTRAST = 4.5;

export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';
export type QrFormat = 'png' | 'svg';

export interface QrStyle {
  size: number;
  color: string;
  background: string;
  /** Empty border in modules. The QR standard asks for 4 or more. */
  margin: number;
  errorCorrection: QrErrorCorrection;
}

export const DEFAULT_QR_STYLE: QrStyle = {
  size: 600,
  color: '#292827',
  background: '#FAF6EC',
  margin: 4,
  errorCorrection: 'M',
};

export type QrGeneration =
  /** `checked` is false when no scanner was available to test the code with. */
  | { status: 'ok'; image: Blob; checked: boolean }
  | { status: 'unreadable' }
  | { status: 'error' };

const readReplySchema = z
  .array(z.object({ symbol: z.array(z.object({ data: z.string().nullable() })).min(1) }))
  .min(1);

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Null when the colours are safe to scan, otherwise what to change. */
export function qrColorProblem(style: Pick<QrStyle, 'color' | 'background'>): string | null {
  const isHex = (value: string) => /^#[0-9a-f]{6}$/i.test(value);
  if (!isHex(style.color) || !isHex(style.background)) return 'Pick two valid colours.';
  const code = luminance(style.color);
  const paper = luminance(style.background);
  if (code >= paper) return 'The code must be darker than its background, or many phones cannot read it.';
  if ((paper + 0.05) / (code + 0.05) < MIN_QR_CONTRAST) {
    return 'These colours are too close together to scan reliably. Try a darker code.';
  }
  return null;
}

export type QrContent = { ok: true; value: string; isLink: boolean } | { ok: false; error: string };

/** Links are completed ("forms.gle/x" gets https://); anything else is encoded as plain text. */
export function parseQrContent(input: string): QrContent {
  const text = input.trim();
  if (!text) return { ok: false, error: 'Enter a link or some text first.' };
  if (/^(javascript|data|vbscript|file):/i.test(text)) {
    return { ok: false, error: 'That kind of link is not safe to put in a QR code.' };
  }
  const link = normaliseWebLink(text);
  if (/^https?:/i.test(text) && !link) {
    return { ok: false, error: 'That link does not look complete. Check it and try again.' };
  }
  const value = link ?? text;
  if (new TextEncoder().encode(value).length > MAX_QR_TEXT) {
    return { ok: false, error: `Keep it under ${MAX_QR_TEXT} characters so the code stays easy to scan.` };
  }
  return { ok: true, value, isLink: link !== null };
}

export function buildQrUrl(data: string, style: QrStyle, format: QrFormat = 'png'): string {
  const size = Math.min(1000, Math.max(200, Math.round(style.size)));
  const params = new URLSearchParams({
    data,
    size: `${size}x${size}`,
    format,
    ecc: style.errorCorrection,
    qzone: String(Math.min(12, Math.max(4, Math.round(style.margin)))),
    color: style.color.slice(1).toLowerCase(),
    bgcolor: style.background.slice(1).toLowerCase(),
    'charset-source': 'UTF-8',
    'charset-target': 'UTF-8',
  });
  return `${CREATE_API}?${params}`;
}

interface Detector {
  detect(image: ImageBitmap): Promise<Array<{ rawValue: string }>>;
}
type DetectorClass = {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats(): Promise<string[]>;
};

/** Reads the code with the browser's own scanner. Null when it has none or finds nothing. */
async function readOnDevice(image: Blob): Promise<string | null> {
  const Scanner = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!Scanner) return null;
  try {
    if (!(await Scanner.getSupportedFormats()).includes('qr_code')) return null;
    const bitmap = await createImageBitmap(image);
    const [found] = await new Scanner({ formats: ['qr_code'] }).detect(bitmap);
    return found?.rawValue ?? null;
  } catch {
    return null;
  }
}

/** Sends the picture back to QRServer's reader: the same service that has just drawn it. */
async function readRemotely(image: Blob): Promise<{ text: string | null } | null> {
  try {
    const body = new FormData();
    body.append('file', image, 'code.png');
    const response = await fetchWithTimeout(READ_API, { method: 'POST', body });
    if (!response.ok) return null;
    const reply = readReplySchema.safeParse(await response.json());
    return reply.success ? { text: reply.data[0].symbol[0].data } : null;
  } catch {
    return null;
  }
}

/** Draws the code, then scans the actual picture before calling it a success. */
export async function generateQrCode(data: string, style: QrStyle): Promise<QrGeneration> {
  let image: Blob;
  try {
    const response = await fetchWithTimeout(buildQrUrl(data, style));
    if (!response.ok) return { status: 'error' };
    image = await response.blob();
    if (!image.type.startsWith('image/') || image.size === 0) return { status: 'error' };
  } catch {
    return { status: 'error' };
  }

  if ((await readOnDevice(image)) === data) return { status: 'ok', image, checked: true };
  const reading = await readRemotely(image);
  if (!reading) return { status: 'ok', image, checked: false };
  return reading.text === data ? { status: 'ok', image, checked: true } : { status: 'unreadable' };
}

export async function fetchQrSvg(data: string, style: QrStyle): Promise<Blob> {
  const response = await fetchWithTimeout(buildQrUrl(data, style, 'svg'));
  const text = response.ok ? await response.text() : '';
  if (!/<svg[\s>]/.test(text)) throw new Error('No SVG returned');
  return new Blob([text], { type: 'image/svg+xml' });
}
