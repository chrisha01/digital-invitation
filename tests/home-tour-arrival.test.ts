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

  it('switches at the preview inset on mobile and keeps a manual jump in that chapter', () => {
    const viewport = 844;
    const inset = 114;
    expect(getTourArrival(0, [-105, 115, 335], viewport, inset)).toBe(0);
    expect(getTourArrival(0, [-106, 114, 334], viewport, inset)).toBe(1);
    const tops = [-50, 170, 390];
    const jump = getTourJump(tops[2], viewport, inset);
    expect(getTourArrival(1, tops.map((top) => top - jump), viewport, inset)).toBe(2);
  });

  it('shows only the chapter reached by a large scroll jump or restored position', () => {
    expect(getTourArrival(initial, [-200, 100, 390], 1000)).toBe(2);
  });
});
