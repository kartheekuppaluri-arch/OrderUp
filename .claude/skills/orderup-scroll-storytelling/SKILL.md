---
name: orderup-scroll-storytelling
description: Design and implementation rules for scroll-driven storytelling on the ORDER UP landing page. Use when adding or changing scroll-linked animation, pinned or sticky sections, parallax, the order story, the five-step process, or any landing-page motion, including its phone and reduced-motion versions.
---

# ORDER UP scroll storytelling

The page tells one story: a message becomes a ticket, the ticket gets cooked, the kitchen serves it.
Scrolling moves that story forward. If an animation does not say something about the order, the crew
or the event, leave it out.

## Choose the right kind of motion

| Kind | Use it for | How |
| --- | --- | --- |
| Scroll-linked | Things the visitor pushes: paper feeding, a ticket sliding along the rail, progress | `useScroll` + `useTransform` into `style` |
| Scroll-triggered | Things that happen at once: a stamp, highlighter, a counter | `useInView` / `whileInView` with `once: true` |
| Still | Things people read or operate: body copy, the sample board, forms | nothing |

- A stamp is never scrubbed. Ink lands in about half a second or it is not ink.
- Paper is never snapped. It feeds slowly, `EASE_PAPER`, from behind an edge.
- Give each section one motion idea, and no two sections the same one. No default fade-up.
- Follow every busy section with a quiet one.

## Pinned scenes

- At most one pinned scene on the page. It is the order story.
- Use CSS `position: sticky` in a tall track. Never intercept wheel or touch, never snap, never change
  scroll speed. Nobody should wonder whether their mouse broke.
- Budget 45 to 60vh of scrolling per step. End on a short hold, then release.
- Track progress with `offset: ['start 64px', 'end end']` so it starts when the scene pins under the
  64px bar.
- Keep one object on stage through the whole scene. The visitor follows the ticket, not the layout.
- Write the timeline as named numbers in one place (`story/storyData.ts`), with rests between moves.
- Only pin when the scene fits: wide enough, tall enough, and motion allowed. Otherwise render the flow
  version. Do not shrink the pinned one.
- Everything must also run backwards. Derive state from progress; never fire one-way timers.

## Layers and parallax

- Two or three speeds at most. Large screens: up to about 90px of drift. Compact: about a third.
- Drift ends at the resting layout, so the finished composition is always the designed one.
- No blur, no zooming, no floating shapes.

## Editorial hierarchy

- Section and step numbers are small mono labels, never display type. Active is a filled tomato tag,
  completed is outlined in charcoal, upcoming in grey, and `aria-current` marks the active step.
- One serif statement per view, one sentence or two below it, one action.
- Empty states show the situation (a buried message), not a grey placeholder.
- Fill space by giving content more presence. Never with decoration.

## Phones

- Design the phone version first-class: stacked beats in normal flow, each finished by the time it is
  comfortably in view. No pinned scenes, no required scroll position.
- Touch targets 44px, no sideways movement of large elements, no horizontal overflow at 320px.
- Check 320, 360, 375, 390 and 430.

## Reduced motion and failure

- `useCalmMotion()` decides. Calm means: no pinning, no parallax, all content in reading order.
- Starting states must still make sense if the animation never runs. Do not start text at
  `opacity: 0`; let paper start partly fed.
- In the pinned scene, inactive step text stays in the DOM for screen readers, and the moving stage is
  `aria-hidden` with a one-sentence text equivalent.
- Step controls are real buttons that scroll to the step.

## Performance

- Animate `transform`, `opacity` and `clip-path` only.
- Per-frame values stay in motion values. React state changes only when the step changes.
- One `useScroll` per scene; derive the rest. No scroll listeners of your own, no second library.
- `useSpring` is for softening a mouse wheel in the pinned scene, not for every value.

## Before calling it done

Scroll down and back up; confirm the scene pins and releases; click each step; test reduced motion;
check overflow at 320px; measure layout shift; look at screenshots of every step, not just the ends.

## Sources

- https://motion.dev/docs/react-scroll-animations
- https://motion.dev/docs/react-use-scroll
- https://motion.dev/docs/react-use-transform
- https://gsap.com/docs/v3/Plugins/ScrollTrigger/ (scrub and pin concepts only; GSAP is not used)
- https://www.nngroup.com/articles/scrolljacking-101/
- https://pudding.cool/process/responsive-scrollytelling/
- https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/scrollytelling
