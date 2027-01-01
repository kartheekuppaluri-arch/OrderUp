import { useEffect, useRef, useState } from 'react';

interface Detector {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
}
type DetectorClass = { new (options: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> };
const SIDE = 480;

/** The phone's own reader where there is one, and ours everywhere else, such as on iPhones. */
async function makeReader(): Promise<(video: HTMLVideoElement) => Promise<string | null>> {
  const Native = (window as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (Native && (await Native.getSupportedFormats().catch(() => [] as string[])).includes('qr_code')) {
    const detector = new Native({ formats: ['qr_code'] });
    return async (video) => (await detector.detect(video))[0]?.rawValue ?? null;
  }
  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  return async (video) => {
    // The middle of the picture, where the ticket is held
    const side = Math.min(video.videoWidth, video.videoHeight);
    context.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, SIDE, SIDE);
    return jsQR(context.getImageData(0, 0, SIDE, SIDE).data, SIDE, SIDE, { inversionAttempts: 'dontInvert' })?.data ?? null;
  };
}

const why = (error: unknown) => {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return 'The camera is not allowed here. Allow it in the browser settings for this page, or find people by name below.';
  if (name === 'NotFoundError') return 'This device has no camera. Find people by name below.';
  return 'The camera did not start. Close other apps that use it and try again, or find people by name below.';
};

/** Keeps looking, and says each code once until it has left the picture. `onCode` answers whether it took it. */
export function Scanner({ onCode }: { onCode: (text: string) => boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const tell = useRef(onCode);
  useEffect(() => {
    tell.current = onCode;
  }, [onCode]);

  useEffect(() => {
    let wanted = true;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const start = async () => {
      if (!navigator.mediaDevices) throw new DOMException('', 'NotFoundError');
      const [got, read] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }).then((opened) => {
          if (!wanted) opened.getTracks().forEach((track) => track.stop());
          return (stream = opened);
        }),
        makeReader(),
      ]);
      const screen = video.current;
      if (!wanted || !screen) return;
      screen.srcObject = got;
      await screen.play();
      let last = '';
      let seenAt = 0;
      const look = async () => {
        if (!wanted) return;
        if (screen.readyState >= 2) {
          const text = await read(screen).catch(() => null);
          if (!wanted) return;
          const now = Date.now();
          if (text) {
            // Still busy with the person before: this one is read again a moment later
            if ((text === last && now - seenAt <= 1500) || tell.current(text)) {
              last = text;
              seenAt = now;
            }
          }
        }
        timer = setTimeout(() => void look(), 100);
      };
      void look();
    };
    start().catch((error: unknown) => wanted && setProblem(why(error)));
    return () => {
      wanted = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [tries]);

  if (problem) {
    return (
      <div role="alert" className="border-l-4 border-[#F0B94B] py-2 pl-3">
        <p>{problem}</p>
        <button type="button" className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline" onClick={() => { setProblem(null); setTries(tries + 1); }}>
          Try the camera again
        </button>
      </div>
    );
  }
  return <video ref={video} muted playsInline aria-label="Camera. Hold the ticket in front of it" className="aspect-square max-h-[46dvh] w-full bg-black object-cover" />;
}
