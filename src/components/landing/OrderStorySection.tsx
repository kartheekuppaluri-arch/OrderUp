import { useMemo, useState } from 'react';
import { STORY_MESSAGES } from '@/data/landingDemoData';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useCalmMotion } from '@/utils/motion';
import { MessagePicker } from './story/storyParts';
import { buildStory } from './story/storyData';
import { StoryScene } from './story/StoryScene';
import { StoryStack } from './story/StoryStack';
import { SectionMark } from './SectionMark';
import { TryItLink } from './TryItLink';

export function OrderStorySection() {
  const calm = useCalmMotion();
  // Pinned only where the whole scene fits; everyone else reads the same story in normal flow
  const roomy = useMediaQuery('(min-width: 1024px) and (min-height: 640px)');
  const [messageIndex, setMessageIndex] = useState(0);
  const story = useMemo(() => buildStory(STORY_MESSAGES[messageIndex]), [messageIndex]);
  const Layout = roomy && !calm ? StoryScene : StoryStack;

  return (
    <section id="how-it-works" className="border-b border-[#292827]/15">
      <Layout
        story={story}
        header={
          <div>
            <SectionMark number="02" className="lg:mb-4">
              The story of an order
            </SectionMark>
            <h2 className="font-editorial text-[clamp(2.1rem,9vw,3rem)] leading-[1.02] tracking-[-0.03em] text-[#292827] lg:text-[clamp(2.4rem,3.2vw,3.5rem)] lg:[@media(max-height:759px)]:text-[2rem]">
              Follow one order, from chat to served.
            </h2>
          </div>
        }
        picker={<MessagePicker selected={messageIndex} onSelect={setMessageIndex} />}
        renderLink={(step) =>
          step < 2 ? (
            <TryItLink to="/app/decoder" state={{ message: story.message.text }}>
              Try this message in the Decoder
            </TryItLink>
          ) : (
            <TryItLink to="/app/kitchen">See the real Kitchen</TryItLink>
          )
        }
      />
    </section>
  );
}
