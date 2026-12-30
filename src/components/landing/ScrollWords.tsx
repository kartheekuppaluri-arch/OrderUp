import { Fragment, useRef } from 'react';
import { motion, useTransform, type MotionValue } from 'motion/react';
import { useSceneProgress } from '@/hooks/useSceneProgress';

function Word({ word, at, progress }: { word: string; at: [number, number]; progress: MotionValue<number> }) {
  const opacity = useTransform(progress, at, [0.35, 1]);
  return <motion.span style={{ opacity }}>{word}</motion.span>;
}

/** A line whose words light up one after another as it is scrolled to the middle of the screen. */
export function ScrollWords({ children }: { children: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { progress, reach } = useSceneProgress(ref, ['start 0.92', 'end 0.55']);
  const words = children.split(' ');
  return (
    <span ref={ref} className="block">
      {reach === 0
        ? children
        : words.map((word, index) => (
            <Fragment key={index}>
              <Word
                word={word}
                at={[index / (words.length + 1), (index + 2) / (words.length + 1)]}
                progress={progress}
              />
              {index < words.length - 1 && ' '}
            </Fragment>
          ))}
    </span>
  );
}
