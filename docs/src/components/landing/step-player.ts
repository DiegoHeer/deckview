// Lets the step controls (StepControls.astro) drive a looping CSS animation: the current dot follows
// the loop, and a click jumps every animation in `root` to a still point and pauses it for good.

export interface StepPlayerOptions {
  /** Length of one loop in ms. */
  loopMs: number;
  /** Time (ms) in the loop where each step begins. */
  starts: number[];
  /** Still point (ms) to jump to for each step. */
  seeks: number[];
}

export function attachStepPlayer(root: HTMLElement, { loopMs, starts, seeks }: StepPlayerOptions): void {
  const nav = root.querySelector<HTMLElement>("[data-steps]");
  if (!nav) return;
  const dots = [...nav.querySelectorAll<HTMLButtonElement>("[data-step]")];
  let current = 0;
  let following = true;

  // Only the CSS keyframe loops: hover transitions also show up in getAnimations().
  const loops = () =>
    root.getAnimations({ subtree: true }).filter((animation) => animation instanceof CSSAnimation);

  const stepAt = (time: number) => starts.findLastIndex((start) => start <= time);

  function mark(step: number) {
    current = step;
    dots.forEach((dot, i) => {
      if (i === step) dot.setAttribute("aria-current", "step");
      else dot.removeAttribute("aria-current");
    });
  }

  function follow() {
    if (!following) return;
    const time = Number(loops()[0]?.currentTime ?? 0) % loopMs;
    const step = Math.max(0, stepAt(time));
    if (step !== current) mark(step);
    requestAnimationFrame(follow);
  }

  function seek(step: number) {
    following = false;
    // Pause first: a seek during a pending pause fixes the hold time at exactly this point.
    for (const animation of loops()) {
      animation.pause();
      animation.currentTime = seeks[step];
    }
    mark(step);
  }

  nav.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest("button");
    if (!button) return;
    const count = dots.length;
    if (button.hasAttribute("data-step-prev")) seek((current - 1 + count) % count);
    else if (button.hasAttribute("data-step-next")) seek((current + 1) % count);
    else if (button.dataset.step) seek(Number(button.dataset.step));
  });

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) seek(0);
  else requestAnimationFrame(follow);
}
