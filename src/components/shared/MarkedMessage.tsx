import type { DecoderEvidence, EvidenceField } from '@/utils/messageDecoder';
import { cn } from '@/utils/cn';

const FIELD_STYLE: Record<EvidenceField, { label: string; ink: string; text: string }> = {
  chef: { label: 'chef', ink: '[--marker:#F3CFCA]', text: 'text-[#9E2A20]' },
  deadline: { label: 'deadline', ink: '[--marker:#F6DFAE]', text: 'text-[#6F4B08]' },
  project: { label: 'project', ink: '[--marker:#CBE3D4]', text: 'text-[#22543A]' },
  priority: { label: 'priority', ink: '[--marker:#DDD0B0]', text: 'text-[#292827]' },
};

interface MarkedMessageProps {
  text: string;
  evidence: DecoderEvidence[];
}

/** A chat message with highlighter over the words the Decoder used, each one labelled. */
export function MarkedMessage({ text, evidence }: MarkedMessageProps) {
  let cursor = 0;
  return (
    <>
      {evidence.map((item, index) => {
        const before = text.slice(cursor, item.start);
        cursor = item.end;
        const style = FIELD_STYLE[item.field];
        return (
          <span key={item.field}>
            {before}
            <mark
              className={cn('marker font-semibold text-[#292827]', style.ink)}
              style={{ animationDelay: `${index * 180}ms` }}
            >
              {text.slice(item.start, item.end)}
              <span
                className={cn(
                  'ml-1 font-mono text-[10px] font-semibold uppercase not-italic tracking-wide',
                  style.text,
                )}
              >
                <span className="sr-only"> (</span>
                {style.label}
                <span className="sr-only">)</span>
              </span>
            </mark>
          </span>
        );
      })}
      {text.slice(cursor)}
    </>
  );
}
