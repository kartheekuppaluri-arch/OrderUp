import { useMemo, useState } from 'react';
import { Badge } from '@/components/shared/Badge';
import { STORY_MESSAGES } from '@/data/landingDemoData';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useCalmMotion } from '@/utils/motion';
import { MessagePicker } from './story/storyParts';
import { buildStory } from './story/storyData';
import { StoryScene } from './story/StoryScene';
import { StoryStack } from './story/StoryStack';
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
            <Badge variant="tomato" mono className="mb-3">
              02 / The Story of an Order
            </Badge>
            <h2 className="text-balance font-editorial text-3xl leading-[1.06] text-[#292827] sm:text-4xl lg:[@media(max-height:759px)]:text-[1.9rem]">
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
