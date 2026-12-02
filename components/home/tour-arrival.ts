const readingLine = 0.42;
const reverseBuffer = 16;

// Land just inside the chapter so rounding or a small reverse scroll doesn't
// immediately undo a picker selection.
export function getTourJump(chapterTop: number, viewportHeight: number, trigger = viewportHeight * readingLine): number {
  return chapterTop - trigger + 24;
}

export function getTourArrival(previousIndex: number, chapterTops: readonly number[], viewportHeight: number, trigger = viewportHeight * readingLine): number {
  let activeIndex = 0;
  for (const [index, top] of chapterTops.entries()) {
    // Give the current chapter a small exit buffer on the way back up.
    // A new chapter never gets this buffer before its first arrival.
    const threshold = index === previousIndex ? trigger + reverseBuffer : trigger;
    if (top <= threshold) activeIndex = index;
  }
  return activeIndex;
}
