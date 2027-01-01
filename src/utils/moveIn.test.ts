import { describe, expect, it } from 'vitest';
import { createDemoKitchenData } from '@/data/demoWorkspaceData';
import { prepareForClub } from './moveIn';

describe('getting a browser kitchen ready for a club', () => {
  it('leaves a healthy kitchen as it is', () => {
    const demo = createDemoKitchenData();
    expect(prepareForClub(demo)).toEqual({ data: demo, notes: [] });
  });

  it('puts right what a club would refuse, and says so', () => {
    const demo = createDemoKitchenData();
    demo.projects[0] = { ...demo.projects[0], name: 'Fest', startDate: '2027-03-02', deadline: '2027-03-01' };
    demo.orders[0] = { ...demo.orders[0], title: 'x'.repeat(250) };
    const { data, notes } = prepareForClub(demo);
    expect(data.projects[0].startDate).toBe('2027-03-01');
    expect(data.orders[0].title).toHaveLength(200);
    expect(notes).toHaveLength(2);
    expect(notes.join(' ')).toContain('Fest ended before it started');
    // The original in this browser is not touched
    expect(demo.orders[0].title).toHaveLength(250);
  });
});
