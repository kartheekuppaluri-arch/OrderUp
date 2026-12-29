import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Centralized scroll restoration:
 * - Resets scroll to top when navigating between routes (pathname changes).
 * - Preserves and scrolls to valid hash targets (e.g., /#features).
 * - Never resets scroll when filters, modals, or local state change.
 */
export function ScrollManager() {
  const { pathname, hash } = useLocation();
  const prevPathnameRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (hash) {
      const targetId = hash.slice(1);
      const element = document.getElementById(targetId);
      if (element) {
        element.scrollIntoView({ behavior: 'auto' });
        prevPathnameRef.current = pathname;
        return;
      }
    }

    if (prevPathnameRef.current !== pathname) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      prevPathnameRef.current = pathname;
    }
  }, [pathname, hash]);

  return null;
}
