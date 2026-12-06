// Runs inside every deck page (sandboxed, opaque origin). Messages: see protocol.ts.
export const NAV_SCRIPT = `(() => {
  const parent = window.parent;
  if (parent === window) return;
  const post = (message) => parent.postMessage(message, "*");

  const press = (key) => {
    const target = document.activeElement || document.body;
    for (const type of ["keydown", "keyup"]) {
      target.dispatchEvent(
        new KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true }),
      );
    }
  };
  const next = () => press("ArrowRight");
  const prev = () => press("ArrowLeft");

  window.addEventListener("message", (event) => {
    if (event.source !== parent) return;
    const data = event.data;
    if (data && data.type === "dv:nav") data.dir === "next" ? next() : prev();
  });

  const reportSlide = () => {
    const message = { type: "dv:slide", key: location.hash };
    const reveal = window.Reveal;
    if (reveal && typeof reveal.getTotalSlides === "function") {
      try {
        message.count = reveal.getTotalSlides();
        message.index = reveal.getSlidePastCount();
      } catch (_) {}
    }
    post(message);
  };
  window.addEventListener("hashchange", reportSlide);
  window.addEventListener("load", () => {
    reportSlide();
    const reveal = window.Reveal;
    if (reveal && typeof reveal.on === "function") {
      reveal.on("slidechanged", reportSlide);
      reveal.on("ready", reportSlide);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (!event.isTrusted) return;
    if (event.key === "f" || event.key === "F") post({ type: "dv:key", key: "f" });
    if (event.key === "Escape") post({ type: "dv:key", key: "Escape" });
  });

  let lastMove = 0;
  document.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const now = Date.now();
    if (now - lastMove < 200) return;
    lastMove = now;
    post({ type: "dv:move" });
  });

  const INTERACTIVE = "a, button, input, select, textarea, label, [role=button], [contenteditable]";
  let start = null;
  document.addEventListener("touchstart", (event) => {
    const touch = event.touches.length === 1 ? event.touches[0] : null;
    start = touch && { x: touch.clientX, y: touch.clientY, target: event.target };
  }, { passive: true });
  document.addEventListener("touchend", (event) => {
    if (!start || event.changedTouches.length !== 1) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const target = start.target;
    start = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      event.preventDefault();
      dx < 0 ? next() : prev();
      return;
    }
    if (Math.abs(dx) >= 10 || Math.abs(dy) >= 10) return;
    if (target instanceof Element && target.closest(INTERACTIVE)) return;
    // preventDefault stops the click that would follow, so a deck that also
    // advances on click does not move two slides.
    event.preventDefault();
    const x = touch.clientX / window.innerWidth;
    if (x < 0.3) prev();
    else if (x > 0.7) next();
    else post({ type: "dv:tap" });
  }, { passive: false });
})();
`;
