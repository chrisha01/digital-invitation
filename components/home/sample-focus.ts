/** Focus a sample control without letting the browser scroll it mid-animation. */
export function focusSampleTarget(target: HTMLElement, preserveScroll: boolean, animatedStage?: Element | null) {
  target.focus({ preventScroll: true });
  const tourStage = target.closest<HTMLElement>('[data-tour-stage]');

  const reveal = () => {
    // A delayed reveal must not scroll after the reader tabs away.
    if (document.activeElement !== target) return;
    const scroller = tourStage && tourStage.scrollHeight > tourStage.clientHeight &&
      /^(auto|scroll)$/.test(getComputedStyle(tourStage).overflowY) ? tourStage : null;
    if (!scroller && preserveScroll) return;

    const { top, bottom } = target.getBoundingClientRect();
    const margin = 12; // Include the outline and a little breathing room.
    const scrollportTop = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0;
    const upperEdge = scrollportTop + margin;
    const lowerEdge = scrollportTop + (scroller?.clientHeight ?? document.documentElement.clientHeight) - margin;
    const delta = top < upperEdge ? top - upperEdge : bottom > lowerEdge ? bottom - lowerEdge : 0;
    if (delta) (scroller ?? window).scrollBy({ top: delta, behavior: 'instant' });
  };

  reveal();
  // The card settles downward after it receives focus. Check actual settled
  // bounds instead of repeating the stage's CSS animation duration in JS.
  const animations = animatedStage?.getAnimations() ?? [];
  if (animations.length) void Promise.allSettled(animations.map(({ finished }) => finished)).then(reveal);
}
