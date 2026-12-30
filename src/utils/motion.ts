import { useReducedMotionConfig, type Transition } from 'motion/react';

/**
 * One motion language for the whole app: paper slides, ink lands, nothing floats or loops.
 * Only transform, opacity and clip-path are animated, so layout never thrashes.
 */
export const EASE_PAPER = [0.3, 0.75, 0.3, 1] as const;
export const EASE_EXIT = [0.4, 0, 1, 1] as const;

export const DURATION = { quick: 0.22, base: 0.36, print: 0.7, receipt: 1.4 } as const;

/** Delay between tickets leaving the printer; long batches are capped so nobody waits. */
export const PRINT_STAGGER = 0.24;
export const MAX_PRINT_STEPS = 8;

export const paper: Transition = { duration: DURATION.base, ease: EASE_PAPER };
export const settle: Transition = { type: 'spring', stiffness: 190, damping: 27 };

export const printDelay = (index: number) => Math.min(index, MAX_PRINT_STEPS) * PRINT_STAGGER;

/** True when the user (or a surrounding MotionConfig) asked for reduced motion. */
export const useCalmMotion = () => Boolean(useReducedMotionConfig());
