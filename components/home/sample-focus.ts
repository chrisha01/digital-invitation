/** Focus a sample control without letting the browser scroll it mid-animation. */
export function focusSampleTarget(target: HTMLElement, preserveScroll: boolean, animatedStage?: Element | null) {
  target.focus({ preventScroll: true });
  if (preserveScroll) return;

  const reveal = () => {
    // A delayed reveal must not pull the page back after the reader tabs away.
    if (document.activeElement !== target) return;
    const { top, bottom } = target.getBoundingClientRect();
    const margin = 12; // Include the outline and a little breathing room.
    const lowerEdge = document.documentElement.clientHeight - margin;
    const delta = top < margin ? top - margin : bottom > lowerEdge ? bottom - lowerEdge : 0;
    if (delta) window.scrollBy({ top: delta, behavior: 'instant' });
  };

  reveal();
  // The card settles downward after it receives focus. Check actual settled
  // bounds instead of repeating the stage's CSS animation duration in JS.
  const animations = animatedStage?.getAnimations() ?? [];
  if (animations.length) void Promise.allSettled(animations.map(({ finished }) => finished)).then(reveal);
}
