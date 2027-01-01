import { useEffect, useState, type ComponentType } from 'react';

interface LoadedLater {
  (): React.JSX.Element | null;
  preload: () => Promise<void>;
}

/**
 * A part of the app that is downloaded when first needed. Unlike React.lazy it appears at once
 * when it is already here, and says so when it cannot be fetched instead of leaving a blank page.
 */
export function loadLater(fetchPart: () => Promise<ComponentType>): LoadedLater {
  let Part: ComponentType | null = null;
  let loading: Promise<void> | null = null;

  const preload = () => {
    loading ??= fetchPart().then(
      (loaded) => {
        Part = loaded;
      },
      (error: unknown) => {
        // A dropped connection should not be remembered as the final answer
        loading = null;
        throw error;
      },
    );
    return loading;
  };

  function LoadedPart() {
    const [, setArrived] = useState(Part !== null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      if (Part) return;
      let wanted = true;
      preload().then(
        () => wanted && setArrived(true),
        () => wanted && setFailed(true),
      );
      return () => {
        wanted = false;
      };
    }, []);

    if (Part) return <Part />;
    return (
      <div className="paper-canvas flex min-h-dvh items-center justify-center p-6 text-center text-[#292827]">
        {failed ? (
          <div role="alert" className="max-w-sm">
            <h1 className="font-editorial text-3xl">The kitchen did not open</h1>
            <p className="mt-2 text-sm text-[#54514C]">
              This page could not be downloaded. Check your connection, then try again. Nothing you
              saved has been lost.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="press mt-4 min-h-11 cursor-pointer rounded-[6px] border border-[#292827] bg-[#C83E32] px-4 text-sm font-medium text-[#F5EEDC]"
            >
              Try again
            </button>
          </div>
        ) : (
          <p role="status" className="sr-only">
            Opening the kitchen
          </p>
        )}
      </div>
    );
  }

  return Object.assign(LoadedPart, { preload });
}

/** Starts a download when someone reaches for a link to it, so the click itself feels instant. */
export function usePreloadOnIntent(prefix: string, preload: () => Promise<void>): void {
  useEffect(() => {
    const reach = (event: Event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (link?.getAttribute('href')?.startsWith(prefix)) preload().catch(() => {});
    };
    const kinds = ['pointerover', 'pointerdown', 'focusin'] as const;
    kinds.forEach((kind) => document.addEventListener(kind, reach, { passive: true }));
    return () => kinds.forEach((kind) => document.removeEventListener(kind, reach));
  }, [prefix, preload]);
}
