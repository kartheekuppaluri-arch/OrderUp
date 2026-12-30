import { useEffect, useRef, useState } from 'react';
import { animate } from 'motion/react';
import { EASE_PAPER, useCalmMotion } from '@/utils/motion';

interface CountUpProps {
  value: number;
  /** Hold at zero until true, e.g. until scrolled into view. */
  start?: boolean;
}

/** Counts from the last shown number to `value`. Screen readers only ever get the real value. */
export function CountUp({ value, start = true }: CountUpProps) {
  const calm = useCalmMotion();
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    if (calm || !start) return;
    const controls = animate(from.current, value, {
      duration: 1.2,
      ease: EASE_PAPER,
      onUpdate: (latest) => {
        from.current = latest;
        setShown(Math.round(latest));
      },
    });
    return () => controls.stop();
  }, [value, start, calm]);

  return (
    <>
      <span aria-hidden="true">{calm ? value : shown}</span>
      <span className="sr-only">{value}</span>
    </>
  );
}
