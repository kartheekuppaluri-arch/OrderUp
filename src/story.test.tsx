import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MotionConfig } from 'motion/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes, DemoKitchen } from './App';
import { createDemoKitchenData } from '@/data/demoWorkspaceData';
import {
  REST_AT,
  STAMP_AT,
  STEP_AT,
  STEPS,
  stepAt,
  stepFill,
} from '@/components/landing/story/storyData';
import { STORY_MESSAGES } from '@/data/landingDemoData';
import { useKitchenStore } from '@/store/useKitchenStore';
import { parseConversationToOrders } from '@/utils/messageDecoder';
import { persistedKitchenDataSchema } from '@/utils/validation';

// The kitchen is downloaded separately; have it here before each test looks at it
beforeAll(() => DemoKitchen.preload());

const { crew, projects } = createDemoKitchenData();
const marks = (text: string) => {
  const [draft] = parseConversationToOrders(text, crew, projects);
  return Object.fromEntries(
    draft.evidence.map((item) => [item.field, draft.sourceText.slice(item.start, item.end)]),
  );
};

function renderAt(route: string) {
  return render(
    <MotionConfig reducedMotion="always">
      <MemoryRouter initialEntries={[route]}>
        <AppRoutes />
      </MemoryRouter>
    </MotionConfig>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  useKitchenStore.getState().resetDemoData();
});

describe('Decoder evidence', () => {
  it('points at the exact words each field was read from', () => {
    expect(marks('Rahul, please confirm the TechFest venue by Friday.')).toEqual({
      chef: 'Rahul',
      project: 'TechFest',
      deadline: 'by Friday',
    });
    expect(marks('Please send the invoices today, it is urgent.')).toEqual({
      deadline: 'today',
      priority: 'urgent',
    });
  });

  it('stays aligned when a sender prefix was removed, and never marks the sender', () => {
    const text = '[10:14] Rahul: Rahul Sharma please book the lab before Monday';
    const [draft] = parseConversationToOrders(text, crew, projects);
    const chef = draft.evidence.find((item) => item.field === 'chef')!;
    expect(chef.start).toBe(text.indexOf('Rahul Sharma'));
    expect(marks(text)).toEqual({ chef: 'Rahul Sharma', deadline: 'before Monday' });
  });

  it('marks nothing for a chef it did not assign', () => {
    expect(marks('Rahul and Meera, please send the deck by Friday')).not.toHaveProperty('chef');
  });
});

describe('Demo workspace', () => {
  it('opens mid-shift with a blocked order and a feed that matches the orders', () => {
    const demo = createDemoKitchenData();
    expect(persistedKitchenDataSchema.safeParse(demo).success).toBe(true);
    expect(demo.orders.filter((order) => order.isBlocked)).toHaveLength(1);

    const times = demo.activity.map((entry) => entry.timestamp);
    expect(times).toEqual([...times].sort().reverse());
    for (const entry of demo.activity) {
      const order = demo.orders.find((item) => item.id === entry.entityId)!;
      expect(entry.description).toContain(order.title);
      expect(entry.timestamp).toBe(order.updatedAt);
    }
  });
});

describe('Landing story', () => {
  it('has samples the real Decoder reads completely', () => {
    for (const message of STORY_MESSAGES) {
      const [draft] = parseConversationToOrders(message.text, crew, projects);
      expect(draft).toMatchObject({ confidence: 'high', projectId: 'proj-techfest' });
    }
  });

  it('tells the whole story in reading order when nothing is pinned', () => {
    renderAt('/');
    const section = document.getElementById('how-it-works')!;
    const story = within(section);
    expect(section.querySelector('[data-story="stacked"]')).not.toBeNull();
    expect(story.getByText(/No owner\. No deadline\./)).toBeInTheDocument();
    expect(story.getByText('This order is now in To Do.')).toBeInTheDocument();
    expect(story.getByText('This order is now In Progress.')).toBeInTheDocument();
    expect(story.getByText('This order is now Served.')).toBeInTheDocument();
    expect(story.getAllByRole('heading', { level: 3 }).map((title) => title.textContent)).toEqual(
      STEPS.map((step) => step.title),
    );
  });

  it('follows another sample message through every step', () => {
    renderAt('/');
    const story = within(document.getElementById('how-it-works')!);
    fireEvent.click(story.getByRole('button', { name: '#design-line' }));
    expect(story.getAllByText('Meera Rao').length).toBeGreaterThanOrEqual(4);
    expect(story.queryByText('Rahul Sharma')).not.toBeInTheDocument();
  });

  it('pins the scene on roomy screens and keeps every step readable and reachable', () => {
    const original = window.matchMedia;
    window.matchMedia = (query: string) =>
      ({ ...original(query), matches: query.includes('min-height') }) as MediaQueryList;
    try {
      render(
        <MotionConfig reducedMotion="never">
          <MemoryRouter>
            <AppRoutes />
          </MemoryRouter>
        </MotionConfig>,
      );
      const section = document.getElementById('how-it-works')!;
      expect(section.querySelector('[data-story="pinned"]')).not.toBeNull();
      const story = within(section);
      for (const step of STEPS) {
        expect(story.getByRole('button', { name: step.tab })).toBeInTheDocument();
        expect(story.getByRole('heading', { name: step.title })).toBeInTheDocument();
        expect(story.getByText(step.body)).toBeInTheDocument();
      }
    } finally {
      window.matchMedia = original;
    }
  });

  it('has a timeline that moves forward, rests inside each step and stamps last', () => {
    REST_AT.forEach((rest, index) => expect(stepAt(rest)).toBe(index));
    expect(stepAt(-0.1)).toBe(0);
    expect(STAMP_AT).toBeGreaterThan(STEP_AT[4]);
    expect(STAMP_AT).toBeLessThan(REST_AT[4]);
    expect([stepFill(0, 1), stepFill(STEP_AT[2], 1), stepFill(1, 4)]).toEqual([0, 1, 1]);
  });

  it('hands its message over to the real Decoder', () => {
    renderAt('/');
    fireEvent.click(screen.getByRole('link', { name: /Try this message in the Decoder/ }));
    expect(screen.getByLabelText('Group chat messages')).toHaveValue(STORY_MESSAGES[0].text);
  });

  it('simulates a rush on the sample board without touching the workspace', async () => {
    renderAt('/');
    const before = useKitchenStore.getState().orders;
    const board = within(document.getElementById('kitchen-preview')!);
    fireEvent.click(board.getByRole('button', { name: 'Simulate a rush' }));
    expect(board.getByText('Reprint 40 name badges')).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(board.getByText('At risk')).toBeInTheDocument();

    fireEvent.click(board.getByRole('button', { name: 'Clear the blocker' }));
    expect(board.queryByText(/Blocked:/)).not.toBeInTheDocument();
    fireEvent.click(board.getByRole('button', { name: 'Reset demo' }));
    expect(board.queryByText('Reprint 40 name badges')).not.toBeInTheDocument();
    expect(useKitchenStore.getState().orders).toBe(before);
  });
});
