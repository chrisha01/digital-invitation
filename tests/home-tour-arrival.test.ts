import { describe, expect, it } from 'vitest';
import { getTourArrival, getTourJump } from '@/components/home/tour-arrival';

const initial = 0;

describe('the home tour reading line', () => {
  it('lands a picker jump inside the selected chapter in either direction', () => {
    const height = 900;
    const down = [290, 640, 990];
    const up = [-400, -50, 300];
    for (const [tops, index, previous] of [[down, 2, 0], [up, 0, 2]] as const) {
      const jump = getTourJump(tops[index], height);
      const afterJump = tops.map((top) => top - jump);
      expect(getTourArrival(previous, afterJump, height)).toBe(index);
      expect(getTourArrival(index, afterJump.map((top) => top + 8), height)).toBe(index);
    }
  });
  it('selects and reveals the next chapter together only at the reading line', () => {
    expect(getTourArrival(initial, [30, 421, 800], 1000)).toBe(initial);
    expect(getTourArrival(initial, [30, 420, 800], 1000)).toBe(1);
  });

  it('retains the current chapter through minor reverse motion then hides the previous chapter after exiting', () => {
    const arrived = 1;
    expect(getTourArrival(arrived, [80, 435, 830], 1000)).toBe(arrived);
    expect(getTourArrival(arrived, [100, 437, 840], 1000)).toBe(0);
  });

  it('shows only the chapter reached by a large scroll jump or restored position', () => {
    expect(getTourArrival(initial, [-200, 100, 390], 1000)).toBe(2);
  });
});
