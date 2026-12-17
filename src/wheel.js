// The mouse wheel as a weapon switch: one flick of the wheel is one switch.
//
// A wheel click arrives as one big step (100 or 120 pixels, or 3 lines), a trackpad or a free-spinning
// wheel as a long stream of small ones followed by a tail of momentum. Switching on every step (or on
// every 50 pixels of travel) turned one notch into two switches, which cancel out, and one swipe into a
// run of them, so the gun flickered back and forth. A flick is a run of wheel events with no pause
// longer than IDLE between them; only its first event switches.
(function (RH) {
  'use strict';

  const IDLE = 150; // ms of quiet that ends a flick

  function wheelGate(idle) {
    const gap = idle || IDLE;
    let last = -1e9;
    return {
      // dy in pixels (lines and pages already converted), now in ms. True when this event starts a flick.
      feed(dy, now) {
        // Sideways scrolling and the rounding dust at the end of a swipe are not a flick.
        if (!(Math.abs(dy) >= 1)) return false;
        const fresh = now - last >= gap;
        last = now;
        return fresh;
      },
      reset() { last = -1e9; },
    };
  }

  // Pixels for any wheel event: lines are about 40 pixels, pages 800.
  const wheelPixels = (e) => (e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * 800 : e.deltaY);

  RH.wheelGate = wheelGate;
  RH.wheelPixels = wheelPixels;
})((globalThis.RH = globalThis.RH || {}));
