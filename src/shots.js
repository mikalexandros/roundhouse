// Camera angles, a few per map. One table for two things: the slow pan behind the start menu (view.pan in
// src/view.js) and the stills on the loading screens (tools/stills.js). All in sim units, z is up.
// at: where the camera stands. to: what it looks at. fov: the lens, top to bottom, in degrees.
// go, look: how far the camera and what it looks at travel to either side of that during the pan (the still is
// the middle of it).
(function (RH) {
  'use strict';
  RH.SHOTS = {
    roundhouse: [
      // The water tower between two red wagons.
      { at: [618, -451, 83], to: [196, -244, 205], fov: 57, go: [18, 20, 12], look: [0, 0, 0] },
      // The turntable's cabs under the moon.
      { at: [168, 142, 36], to: [-126, -258, 150], fov: 54, go: [-20, 20, 5], look: [22, -16, 0] },
      // The locomotive, side on.
      { at: [-1004, 20, 77], to: [-400, 44, 103], fov: 40, go: [0, 16, 5], look: [0, 40, 0] },
    ],
    beach: [
      // The house, the pier and the bay.
      { at: [760, 800, 250], to: [-270, 40, 50], fov: 42, go: [150, -70, 30], look: [70, 30, 0] },
      // Down the middle, under the pier.
      { at: [0, 770, 42], to: [0, 0, 112], fov: 52, go: [0, 70, 8], look: [0, 0, 0] },
      // Straight on from above the water.
      { at: [0, 1420, 430], to: [0, -60, -14], fov: 31, go: [190, 0, 0], look: [0, 0, 0] },
    ],
    base: [
      // The Leader from the foot of the steps.
      { at: [0, 1290, 46], to: [0, 0, 850], fov: 73, go: [110, 0, 12], look: [0, 0, 0] },
      // Down the centre line of the runway.
      { at: [4600, 3075, 34], to: [2500, 2820, 380], fov: 52, go: [330, 0, 14], look: [160, 0, 0] },
      // The Leader against the sun.
      { at: [1392, -1186, 60], to: [0, 0, 720], fov: 68, go: [-34, -46, 0], look: [70, 60, 0] },
    ],
    cinema: [
      // The lobby, chandelier over the bar.
      { at: [0, 250, 96], to: [0, -60, 166], fov: 82, go: [60, 0, 10], look: [30, 0, 0] },
      // From the stalls: the sea on the big screen.
      { at: [-20, -830, 92], to: [0, -280, 214], fov: 60, go: [70, 0, 4], look: [0, 0, 0] },
      // The box office.
      { at: [-1010, 262, 64], to: [-1380, 120, 96], fov: 66, go: [0, 50, 8], look: [0, 0, 0] },
    ],
    plumb: [
      // Both plates from beside the edge.
      { at: [-1450, 980, 40], to: [0, 0, 262], fov: 46, go: [150, 190, 70], look: [0, 0, 0] },
      // From below, against the sun.
      { at: [1700, 1600, -330], to: [0, 0, 235], fov: 38, go: [-200, 190, 40], look: [0, 0, 0] },
      // The bob on its line.
      { at: [0, -330, 24], to: [0, 140, 330], fov: 72, go: [46, 0, 6], look: [0, 0, 0] },
    ],
    nimbus: [
      // The ring on its columns, and the towers behind.
      { hour: 0.2, at: [-1040, 330, 215], to: [0, 64, 195], fov: 66, go: [60, -50, 10], look: [0, 0, 0] },
      // From the garden, at dusk.
      { hour: 1.7, at: [30, 760, 62], to: [-7, 0, 200], fov: 68, go: [-70, -40, 8], look: [0, 0, 0] },
      // Up to the ring at night.
      { hour: 3, at: [-925, -75, 62], to: [0, 0, 185], fov: 68, go: [50, 30, 8], look: [0, 0, 0] },
    ],
  };
  // The two dark maps get more light behind the menu, where nobody has to hide in the shadows.
  RH.PAN_LIGHT = { roundhouse: 1.8, cinema: 1.7 };
  // Seconds for one pan there and back.
  RH.PAN_TIME = 64;
})(globalThis.RH = globalThis.RH || {});
