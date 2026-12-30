import type { RefObject } from 'react';
import { useScroll } from 'motion/react';
import { useIsCompact } from '@/hooks/useMediaQuery';
import { useCalmMotion } from '@/utils/motion';

type Offset = NonNullable<Parameters<typeof useScroll>[0]>['offset'];

/**
 * Scroll progress of one section, and how far things in it may travel: full distance on large
 * screens, about a third on phones and tablets, none for reduced motion.
 */
export function useSceneProgress(target: RefObject<HTMLElement | null>, offset: Offset) {
  const calm = useCalmMotion();
  const compact = useIsCompact();
  const { scrollYProgress } = useScroll({ target, offset });
  return { progress: scrollYProgress, reach: calm ? 0 : compact ? 0.35 : 1 };
}
