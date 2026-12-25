// The emblem in the middle of every pickup's pad, one per item, all of one size and made the way the Yaraskyeet's wolf is:
// a flat drawing in a few tones with sharp cuts and a heavy dark outline, on a dark medallion with a rim.
// Drawings live in a square from -100 to 100, y down. The Yaraskyeet and the Knol keep their own pictures.
(function (RH) {
  'use strict';
  const S = 256, TAU = Math.PI * 2;

  // Brushes for a drawing: p fills a path, l strokes one, c is a disc, e an ellipse.
  const brush = (g) => ({
    g,
    p(col, d) { g.fillStyle = col; g.fill(new Path2D(d)); },
    l(col, w, d) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(d)); },
    c(col, x, y, r) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); },
    e(col, x, y, a, b, t) { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, a, b, t || 0, 0, TAU); g.fill(); },
  });

  // Every item: disc (the medallion), rim (its bright edge), ink (the outline), turn (radians), hard (square corners on the
  // outline, for machines), draw. As with the wolf: few colours each, flat, shade and light cut in with sharp edges. The shapes
  // are taken from the models themselves.
  const ART = {
    pistol: { disc: '#2b3542', rim: '#a9bccd', ink: '#0b1016', turn: -0.32, hard: true, draw(b) {
      b.p('#8fa2b3', 'M-74-42H66L80-34V-6H-74Z'); b.p('#e9f1f6', 'M-74-42H66L73-38H20L12-28H-74Z'); b.p('#55687a', 'M80-20V-6H-74V-14H-4L4-20Z');
      b.p('#55687a', 'M-66-6H56V6H34L26 12H-60Z'); b.p('#7a3f24', 'M-60 8H-14L-30 76H-76L-66 34Z'); b.p('#b5683f', 'M-60 8H-34L-52 76H-76L-66 34Z'); b.p('#0b1016', 'M-26-34H14L8-22H-26Z');
      b.l('#0b1016', 4, 'M-64-32L-68-14M-55-32L-59-14M-46-32L-50-14'); b.l('#8fa2b3', 7, 'M-12 12L-6 32H16L24 10'); b.l('#0b1016', 3, 'M-50 26L-28 32M-54 42L-32 48M-58 58L-36 64'); b.p('#8fa2b3', 'M64-50H72V-40H64ZM-72-50H-62V-40H-72Z');
    } },
    smg: { disc: '#3a4228', rim: '#aebb86', ink: '#0f1209', turn: -0.32, hard: true, draw(b) {
      b.l('#aeb8a8', 6, 'M-34-26L-92-22L-92 22M-34-6L-90 4'); b.p('#717e49', 'M-46-36H40V4H-46Z'); b.p('#a9b777', 'M-46-36H40V-24H-10L-18-16H-46Z'); b.p('#4b5530', 'M40-6V4H-46V-2H14L22-6Z');
      b.p('#4b5530', 'M40-30H84V-4H40Z'); b.p('#a9b777', 'M40-30H84V-25H40Z'); b.p('#aeb8a8', 'M84-22H98V-11H84Z');
      for (const x of [47, 58, 69]) b.p('#0f1209', `M${x}-21h7v5h-7ZM${x + 4}-12h7v5h-7Z`);
      b.p('#2c3319', 'M-40 4H-14L-24 48H-50Z'); b.p('#4b5530', 'M-40 4H-28L-40 48H-50Z'); b.p('#6d7d8a', 'M4 4H30L36 40L52 78L28 88L12 50Z'); b.p('#c3d0d8', 'M4 4H14L22 46L38 84L28 88L12 50Z');
      b.l('#0f1209', 3, 'M12 30L33 24M17 46L39 40M24 62L45 55'); b.l('#717e49', 5, 'M-14 6L-10 22H2L6 8'); b.p('#717e49', 'M-20-50H-6V-36H-20ZM70-44H80V-30H70Z'); b.p('#0f1209', 'M-6-20H22V-11H-6Z');
    } },
    shotgun: { disc: '#4a2f22', rim: '#c99c74', ink: '#140a05', turn: -0.44, hard: true, draw(b) {
      b.p('#8696a5', 'M-18-30H104V-14H-18Z'); b.p('#dce6ed', 'M-18-30H104V-25H30L22-20H-18Z'); b.p('#566675', 'M-18-13H104V2H-18Z'); b.p('#8696a5', 'M-18-13H104V-8H-18Z'); b.p('#140a05', 'M94-30H98V2H94Z');
      b.p('#8f4a22', 'M8 3H62L48 18H8Z'); b.p('#cf8347', 'M8 3H62L58 8H8Z'); b.p('#c3cfd8', 'M-36-32H-6L2-18V10L-6 16H-36Z'); b.p('#76869a', 'M2-4V10L-6 16H-36V6H-16Z');
      b.p('#8f4a22', 'M-36-26L-60-14L-100 0V48L-72 50L-48 26L-42 46H-26L-28 14H-36Z'); b.p('#cf8347', 'M-36-26L-60-14L-100 0V14L-66 4L-52-2L-36-8Z'); b.p('#5a2b12', 'M-100 38V48L-72 50L-48 26L-46 16L-74 38Z');
      for (const x of [-88, -78, -68]) b.p('#d8382a', `M${x} ${10 - (x + 88) * 0.3}h7v19h-7Z`);
      b.l('#8696a5', 5, 'M-24 16L-18 32H-2L2 14'); b.l('#140a05', 3, 'M-28-18L-14-12L-22-2');
    } },
    revolver: { disc: '#3a3024', rim: '#d0b184', ink: '#110c06', turn: -0.32, hard: true, draw(b) {
      b.p('#7e8fa6', 'M-10-46H96V-22H-10Z'); b.p('#dfe8f2', 'M-10-46H96V-40H12L4-34H-10Z'); b.p('#4d5b70', 'M-10-22H66L56-10H-10Z'); b.p('#7e8fa6', 'M80-46L90-60H96V-46Z');
      b.p('#7e8fa6', 'M-62-46H-6V6H-70L-74-20Z'); b.p('#dfe8f2', 'M-62-46H-6V-41H-50L-68-26Z'); b.p('#110c06', 'M-46-37H-8V-1H-46Z'); b.p('#b9c6d6', 'M-43-37H-11V-1H-43Z'); b.p('#eef4fa', 'M-43-34H-11V-28H-43Z'); b.p('#5d6c82', 'M-43-22H-22V-16H-43ZM-43-9H-22V-3H-43Z');
      b.p('#d9a441', 'M-10-46H-3V-10H-10Z'); b.l('#7e8fa6', 7, 'M-64-40L-72-56L-88-58'); b.p('#7a3f22', 'M-70 6H-34L-46 84H-96L-80 40Z'); b.p('#bd6c3c', 'M-70 6H-54L-72 84H-96L-80 40Z'); b.p('#d9a441', 'M-97 78H-45L-47 88H-99Z');
      b.l('#7e8fa6', 7, 'M-30 8L-26 28H-4L4 8'); b.l('#d9a441', 5, 'M-18 8L-14 20'); b.l('#110c06', 3, 'M-66 34L-50 40M-70 50L-54 56');
    } },
    burst: { disc: '#26364a', rim: '#9db9d8', ink: '#080e16', turn: -0.34, hard: true, draw(b) {
      b.p('#8fa0ad', 'M46-20H102V-8H46Z'); b.p('#dfe8ee', 'M46-20H102V-16H46Z'); b.p('#46545e', 'M86-25H102V-3H86Z');
      b.p('#46545e', 'M-98-4H52V8H-2L-12 20H-60L-98 30Z'); b.p('#e9e1ca', 'M-98-32H40L52-22V0H-98Z'); b.p('#fffaf0', 'M-98-32H40L44-28H-60L-70-22H-98Z'); b.p('#b9b096', 'M-98-8H52V0H-98Z'); b.p('#2b343b', 'M-102-34H-94V32H-102Z');
      b.p('#46545e', 'M-20-40H34V-32H-20Z'); b.p('#46545e', 'M0-62H18V-38H0Z'); b.p('#a8dcea', 'M4-58H14V-42H4Z');
      b.p('#3a464f', 'M-66 20H-38L-32 66H-58Z'); b.p('#6b7a85', 'M-66 20H-56L-48 66H-58Z'); b.p('#46545e', 'M-24 14H-2L-10 62H-34Z'); b.l('#46545e', 5, 'M2 12L6 28H22L26 10');
      for (const x of [-52, -34, -16]) b.p('#ff9d2a', `M${x}-24h12v9h-12Z`);
    } },
    mini: { disc: '#4a3a12', rim: '#e6b93c', ink: '#120d03', turn: -0.34, hard: true, draw(b) {
      for (const [y, c, h] of [[-26, '#6c7a88', '#aebccb'], [-10, '#8b9aa9', '#e2ebf3'], [6, '#6c7a88', '#aebccb']]) { b.p(c, `M8 ${y}H102V${y + 13}H8Z`); b.p(h, `M8 ${y}H102V${y + 4}H8Z`); b.p('#120d03', `M96 ${y + 4}H102V${y + 9}H96Z`); }
      b.p('#33404b', 'M28-32H38V25H28ZM74-32H86V25H74Z'); b.p('#7f90a0', 'M28-32H38V-26H28ZM74-32H86V-26H74Z');
      b.p('#d8a21c', 'M-52-38H12V30H-52Z'); b.p('#ffd968', 'M-52-38H12V-28H-52Z'); b.p('#8a6410', 'M-52 20H12V30H-52Z'); b.p('#120d03', 'M-46-26H-34L-46 6ZM-24-26H-8L-28 20H-44ZM2-26H12V-16L-2 20H-18Z');
      b.p('#46545e', 'M-94-28H-52V20H-94Z'); b.p('#8b9aa9', 'M-94-28H-52V-20H-94Z'); b.l('#120d03', 3, 'M-84-26V18M-73-26V18M-62-26V18');
      b.p('#33404b', 'M-46 30H-20L-30 78H-58Z'); b.l('#8b9aa9', 5, 'M-20 32L-16 46H-2L4 32'); b.p('#33404b', 'M22 25H40V66H22Z'); b.p('#7f90a0', 'M22 25H28V66H22Z');
    } },
    crossbow: { disc: '#3b3520', rim: '#cdbb7c', ink: '#110e05', turn: -0.62, hard: true, draw(b) {
      b.p('#8a4a26', 'M-100-12L-50-9H66V9H-50L-100 16Z'); b.p('#cf8347', 'M-100-12L-50-9H66V-4H-50L-100-4Z'); b.p('#5a2b12', 'M-36 9H-14L-22 44H-46Z');
      b.l('#e8dcb4', 4, 'M34-86L-20 0L34 86'); b.p('#c99a5a', 'M30-92L44-88C62-58 74-30 76 0C74 30 62 58 44 88L30 92C46 58 56 30 57 0C56-30 46-58 30-92Z'); b.p('#f0cd90', 'M44-88C62-58 74-30 76 0H69C67-30 56-58 38-90Z');
      b.p('#dfe6ea', 'M-22-3H82V3H-22Z'); b.p('#f4f8fa', 'M80-9L104 0L80 9Z'); b.p('#d8382a', 'M-24-3L-30-14H-4L4-3ZM-24 3L-30 14H-4L4 3Z'); b.p('#8d9aa5', 'M-48-12H-24V12H-48Z'); b.p('#dfe6ea', 'M-48-12H-24V-7H-48Z');
    } },
    ar: { disc: '#22402c', rim: '#7fb98a', ink: '#06120a', turn: -0.34, hard: true, draw(b) {
      b.p('#3e4c48', 'M-100-24H-62L-56-12L-66 22H-100Z'); b.p('#7d928b', 'M-100-24H-62L-60-18H-82L-88-10H-100Z'); b.p('#3e4c48', 'M-60-18H-38V-8H-60Z');
      b.p('#566a63', 'M-42-28H20V8H-42Z'); b.p('#9db3ab', 'M-42-28H20V-18H-12L-20-11H-42Z'); b.p('#33413c', 'M20-2V8H-42V2H0L6-2Z'); b.p('#c39a58', 'M20-28H68V0H20Z'); b.p('#efd39a', 'M20-28H68V-20H50L44-15H20Z');
      b.p('#06120a', 'M27-11h9l-3 6h-9ZM41-11h9l-3 6h-9ZM55-11h9l-3 6h-9Z'); b.p('#7d928b', 'M68-20H94V-11H68ZM90-24H102V-7H90Z'); b.l('#06120a', 2.5, 'M95-22V-9');
      b.p('#33413c', 'M-34 8H-16L-26 48H-48Z'); b.p('#4f7a4e', 'M-6 8H16L20 34L30 60L6 68L-4 38Z'); b.p('#8fbf84', 'M-6 8H4L8 38L16 65L6 68L-4 38Z'); b.l('#06120a', 3, 'M0 26L18 22M3 40L22 35');
      b.l('#566a63', 5, 'M-16 10L-12 24H-6'); b.p('#566a63', 'M-28-36H8V-28H-28ZM54-44L62-44L66-28H52ZM-26-46H-16V-36H-26Z'); b.p('#06120a', 'M-14-14H8V-5H-14Z');
    } },
    rifle: { disc: '#2f4427', rim: '#9cba7c', ink: '#0b1206', turn: -0.44, hard: true, draw(b) {
      b.p('#7f92a2', 'M12-12L106-9V-2L12 2Z'); b.p('#dbe6ee', 'M12-12L106-9V-6L12-7Z');
      b.p('#8d4a20', 'M-104 2L-46-14H48L60 2L48 12H-20L-34 42H-52L-50 18L-66 22L-104 44Z'); b.p('#d18746', 'M-104 2L-46-14H48L54-7H-34L-60 2L-104 16Z'); b.p('#592c10', 'M-104 34V44L-66 22L-50 18L-20 12H48L54 7H-24L-46 10Z');
      b.p('#5d6d7a', 'M-46-22H12V-10H-46Z'); b.p('#33404b', 'M-54-54L-30-48H20L46-58V-26L20-34H-30L-54-30Z'); b.p('#93a7b5', 'M-54-54L-30-48H20L46-58V-50L22-41H-20L-28-37L-54-42Z'); b.p('#c8e8b0', 'M46-58L51-52V-32L46-26Z');
      b.p('#33404b', 'M-26-34H-17V-20H-26ZM4-34H13V-20H4Z'); b.p('#93a7b5', 'M-18-58H-4V-47H-18Z'); b.l('#dbe6ee', 6, 'M-30-14L-22 6'); b.p('#dbe6ee', 'M-27 3h11v10h-11Z'); b.l('#5d6d7a', 5, 'M-20 14L-14 26H-4L0 14'); b.p('#0b1206', 'M-104 2h6v42h-6Z');
    } },
    bottle: { disc: '#1d4a33', rim: '#e8a23c', ink: '#05150c', turn: 0.5, draw(b) {
      b.p('#e8431c', 'M-8-56L-26-78L-18-80L-22-104L-6-90L2-122L12-92L26-106L22-80L30-80L12-56Z'); b.p('#ffc233', 'M-4-56L-14-74L-8-74L-8-88L2-80L6-98L10-78L18-84L10-56Z');
      b.p('#d9dfe2', 'M-15-58H19L15-42H-11Z'); b.p('#8d989e', 'M6-58H19L15-42H4Z'); b.p('#1f8a4c', 'M-12-42H16V-18L38 14V84L32 92H-28L-34 84V14L-12-18Z');
      b.p('#7fdc98', 'M-12-42H-4V-14L-22 16V92H-28L-34 84V14L-12-18Z'); b.p('#0f5630', 'M16-42V-18L38 14V84L32 92H14L24 80V18L6-14V-42Z');
      b.p('#efe3c4', 'M-34 22H38V70H-34Z'); b.p('#c9b88f', 'M24 22H38V70H18Z'); b.p('#b52420', 'M-34 22H38V30H-34ZM-34 62H38V70H-34Z');
      b.g.fillStyle = '#1a120c'; b.g.font = `900 25px ${RH.STENCIL || 'sans-serif'}`; b.g.textAlign = 'center'; b.g.textBaseline = 'middle'; b.g.fillText('BENG', 2, 47, 66);
    } },
    // The machine itself, coming at you: the snarl, the lamps, the gun over the rim, the fan's wash under it.
    mgx: { disc: '#33383d', rim: '#ff7a2e', ink: '#0c0b0b', turn: 0, hard: true, draw(b) {
      b.p('#ff7a2e', 'M-34 78H-18L-26 104ZM-8 78H8L0 114ZM18 78H34L26 104Z');
      b.p('#6d767d', 'M-104-8H-74V14H-104ZM74-8H104V14H74Z'); b.p('#c9d1d6', 'M-104-8H-74V-1H-104ZM74-8H104V-1H74Z');
      b.p('#8b949b', 'M-58-34H58L84-2V30L56 70H-56L-84 30V-2Z'); b.p('#e2e7ea', 'M-58-34H58L66-24H-40L-72 4V24L-84 30V-2Z'); b.p('#555e65', 'M84 10V30L56 70H-56L-66 56H44L70 24Z');
      b.p('#4a5258', 'M-66-46H66V-32H-66Z'); b.p('#aeb7bd', 'M-66-46H66V-41H-66Z'); for (const x of [-54, -36, 36, 54]) b.c('#0c0b0b', x, -36, 2.6);
      b.p('#ffd36b', 'M-60-18L-16-2V14H-44ZM60-18L16-2V14H44Z'); b.p('#fff4cf', 'M-50-9L-34-3L-38 10H-44ZM50-9L34-3L38 10H44Z'); b.p('#2a2f33', 'M-68-30L-10-8V2L-66-18ZM68-30L10-8V2L66-18Z');
      b.p('#0c0b0b', 'M-56 24H56L44 58H-44Z'); for (let i = 0; i < 6; i++) { const x = -48 + i * 16.4; b.p('#f1ecdc', `M${x} 24h14l-3 14h-8Z`); if (i > 0 && i < 5) b.p('#cfc8b4', `M${x + 1} 58h13l-3-12h-7Z`); }
      b.p('#4a5258', 'M-46-60L-20-72V-46H-46ZM46-60L20-72V-46H46Z'); b.p('#aeb7bd', 'M-46-60L-20-72V-66L-46-54ZM46-60L20-72V-66L46-54Z');
      b.c('#4a5258', 0, -74, 32); b.c('#aeb7bd', 0, -74, 26); b.c('#3a4146', 0, -74, 21); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, x = Math.cos(a) * 13.5, y = -74 + Math.sin(a) * 13.5; b.c('#c9d1d6', x, y, 6.4); b.c('#ff7a2e', x, y, 4); b.c('#ffe9b0', x, y, 1.7); }
    } },
    // Looking into the four of them, a bomb coming out of each.
    quad: { disc: '#5a2a12', rim: '#f0a04a', ink: '#140703', turn: -0.2, hard: true, draw(b) {
      b.p('#3d5160', 'M-52-84H52L84-52V52L52 84H-52L-84 52V-52Z'); b.p('#8fa9ba', 'M-52-84H52L74-62H-44L-62-44V74L-84 52V-52Z'); b.p('#24333e', 'M84-20V52L52 84H-52L-66 70H44L70 44V-34Z');
      b.p('#e2581b', 'M-14-84H14V-70H-14ZM-14 84H14V70H-14ZM-84-14V14H-70V-14ZM84-14V14H70V-14Z');
      for (const [x, y] of [[-36, -36], [36, -36], [-36, 36], [36, 36]]) {
        b.c('#140703', x, y, 33); b.c('#a4b4c0', x, y, 29); b.c('#140703', x, y, 24);
        b.c('#c9431a', x, y, 21); b.p('#ff8a3a', `M${x - 21} ${y}A21 21 0 0 1 ${x + 12} ${y - 17}L${x + 4} ${y - 2}L${x - 12} ${y + 5}Z`); b.p('#8a2a10', `M${x + 20} ${y - 4}A21 21 0 0 1 ${x - 12} ${y + 17}L${x + 4} ${y + 9}Z`);
        b.c('#140703', x, y, 9); b.c('#ffe6b0', x, y, 6.5);
      }
      b.c('#140703', 0, 0, 10); b.c('#8fa9ba', 0, 0, 6);
    } },
    launcher: { disc: '#26425e', rim: '#7fb0da', ink: '#071019', turn: -0.52, hard: true, draw(b) {
      b.p('#4c5a66', 'M-108-36L-74-20V20L-108 36Z'); b.p('#a4b4c0', 'M-108-36L-74-20V-10L-108-16Z'); b.p('#071019', 'M-108-36h7v72h-7Z');
      b.p('#66793a', 'M-76-22H60V22H-76Z'); b.p('#a7ba68', 'M-76-22H60V-10H-14L-24-2H-76Z'); b.p('#3f4d22', 'M60 10V22H-76V15H10L18 10Z'); b.p('#d9a83a', 'M34-22H43V22H34Z');
      b.p('#33404b', 'M-56-25H-46V25H-56ZM-4-25H6V25H-4ZM56-25H64V25H56Z'); b.p('#b9a06a', 'M64-19L84-14L98-4V4L84 14L64 19Z'); b.p('#ecd9a4', 'M64-19L84-14L98-4H82L64-8Z'); b.p('#c8862e', 'M98-4L108 0L98 4Z');
      b.p('#33404b', 'M-34 22H-14L-22 56H-42ZM22 22H36L32 48H20Z'); b.p('#33404b', 'M-30-40H-8L-4-22H-30Z'); b.p('#a4b4c0', 'M-30-40H-8L-7-34H-30Z');
      b.g.fillStyle = '#e6e2c4'; b.g.font = `800 12px ${RH.STENCIL || 'sans-serif'}`; b.g.textBaseline = 'middle'; b.g.fillText('84', 12, 5);
    } },
    // The pipe with the toilet for a muzzle, seen from in front, still dripping.
    drek: { disc: '#4b3a22', rim: '#b98a4e', ink: '#140b04', turn: 0, draw(b) {
      b.p('#a8b0ae', 'M-40 14L-22 6L-24 70L-44 72Z'); b.p('#7b4a28', 'M-42 60L-22 58L-24 78L-44 80Z');
      b.p('#c0341f', 'M4 30L36 26L30 48L10 50Z'); b.p('#c99a5c', 'M14 48L26 47L24 104L14 104Z');
      b.p('#7c3f22', 'M-108-96H-52V-70L70-22L36 58L-84-2Q-108-18-108-48Z'); b.p('#c06f3e', 'M-96-96H-78V-52L30-14L24 2L-82-38L-96-52Z'); b.p('#4a2413', 'M-84-2L36 58L42 42L-70-14L-94-24Z');
      b.p('#8d4a28', 'M-116-106H-44V-88H-116Z'); b.p('#c06f3e', 'M-116-106H-76L-82-88H-116Z');
      for (const [x, y] of [[-46, -68], [-8, -53]]) { b.p('#5c6670', `M${x} ${y}l13 5l-30 78l-13-6Z`); b.p('#aab4ba', `M${x} ${y}l13 5l-8 20l-13-6Z`); }
      b.p('#d8b04a', 'M-26-92L-8-96L4-84L0-68L-18-64L-30-76Z'); b.p('#f7f2e2', 'M-20-86L-8-88L-3-81L-6-73L-17-71L-23-77Z'); b.l('#140b04', 3, 'M-13-79L-7-84');
      b.p('#bdb8a8', 'M10-40L62-74L112 0L92 82L40 84L4 50Z'); b.p('#f6f3e8', 'M10-40L62-74L70-50L30-20L20 44L4 50Z');
      b.e('#f6f3e8', 72, 6, 54, 76, 0.1); b.e('#140b04', 74, 7, 41, 62, 0.1); b.e('#a39e8e', 74, 7, 37, 58, 0.1); b.e('#1d1008', 77, 9, 31, 51, 0.1);
      // What is left in the bowl, and what comes over the rim.
      b.p('#5e3416', 'M46 26C54 10 62 14 68 8C74-4 86-2 90 8C98 8 106 14 107 22C104 46 92 60 78 60C62 60 50 46 46 26Z'); b.p('#98592a', 'M56 18C62 14 66 12 70 8C75-1 84-1 88 7C80 6 76 10 74 16C68 16 62 18 58 22Z');
      b.p('#5e3416', 'M24 44C34 66 52 78 72 78C94 78 112 60 120 34C130 40 128 56 124 64C120 72 116 66 115 74V92C115 102 103 102 103 92V84C100 80 95 82 94 88V122C94 134 79 134 79 122V94C78 88 71 88 70 93V104C70 113 58 113 58 104V88C56 82 50 80 47 84V94C47 102 36 102 36 94V74C28 66 20 56 24 44Z');
      b.p('#98592a', 'M30 54C42 72 56 80 74 80C92 79 106 70 114 54C112 74 96 88 76 88C56 88 38 76 30 54ZM83 94h4v26h-4ZM107 82h3v10h-3Z');
    } },
    boots: { disc: '#3b1f66', rim: '#b28ae0', ink: '#10062a', turn: -0.14, draw(b) {
      b.p('#efe4ff', 'M-22-12L-52-10L-84-26L-68-28L-104-54L-82-52L-116-86L-90-78L-108-112L-70-86L-34-58L-8-34Z'); b.p('#a987dc', 'M-22-12L-52-10L-84-26L-58-26L-42-28L-72-46L-104-54L-82-52L-54-52L-36-42L-64-70L-90-78L-68-74L-36-56L-8-34Z');
      b.p('#7a2fd0', 'M-46-32L-26-26L-6-42L2-54L26-44L24-22L46 2L84 10L98 26V44H-58L-60 8Z'); b.p('#b777f5', 'M-46-32L-26-26L-22-24L-36-2L-34 44H-58L-60 8Z'); b.p('#4c1493', 'M-34 44L-30 28L10 32L52 24L98 34V44Z'); b.p('#d29bff', 'M46 2L84 10L98 26V34L72 28L56 18Z');
      b.p('#f4ecff', 'M-60 44H100L98 64L90 70H-52L-60 62Z'); b.p('#7a2fd0', 'M-44 48h11l-3 22h-11ZM-20 48h11l-3 22h-11ZM4 48h11l-3 22h-11ZM28 48h11l-3 22h-11ZM52 48h11l-3 22h-11ZM76 48h11l-3 22h-11Z');
      b.l('#f4ecff', 6, 'M2-32L22-36M8-16L30-22M20-1L42-8'); b.p('#efe4ff', 'M-46-32L-26-26L-22-34L-44-41Z');
    } },
    jetpack: { disc: '#28405f', rim: '#88add4', ink: '#080e18', turn: 0.16, hard: true, draw(b) {
      b.p('#e2762a', 'M-62 2L-96 54L-58 40ZM62 2L96 54L58 40Z'); b.p('#9c4510', 'M-72 34L-96 54L-58 40ZM72 34L96 54L58 40Z');
      for (const s of [-1, 1]) {
        b.g.save(); b.g.translate(s * 35, 0);
        b.p('#e8431c', 'M-20 58L-26 80L-15 78L-12 100L-4 90L0 122L8 92L14 100L16 78L26 80L20 58Z'); b.p('#ffc233', 'M-11 58L-13 74L-5 72L0 96L6 72L13 74L11 58Z');
        b.p('#1c232b', 'M-15 40H15L22 60H-22Z'); b.p('#c5342a', 'M-27-50H27V42H-27Z'); b.p('#f0705c', 'M-27-50H-13V20L-20 42H-27Z'); b.p('#7d1713', 'M27-50V42H12L18 20V-50Z');
        b.p('#1c232b', 'M-27-50L-24-68L-12-82H12L24-68L27-50Z'); b.p('#7d8d9b', 'M-24-54L-20-67L-10-76L-4-76L-14-54Z'); b.p('#f2c94a', 'M-7-82V-93H7V-82Z');
        b.p('#f0e2c0', 'M-27-34H27V-20H-27ZM-27 16H27V29H-27Z'); b.p('#b8a47c', 'M18-34H27V-20H18ZM18 16H27V29H14Z'); b.g.restore();
      }
      b.p('#1c232b', 'M-13-48H13V34H-13Z'); b.p('#566675', 'M-13-48H13V-42H-4L-13-30Z');
    } },
    // Black mirror tiles on a real sphere, tilted to show its crown: neon in the seams, a few tiles lit, three hoops of light.
    boogie: { disc: '#3a1a4d', rim: '#c878c8', ink: '#0b0412', turn: 0.14, draw(b) {
      const g = b.g, R = 84, tilt = 0.24, ct = Math.cos(tilt), st = Math.sin(tilt), NU = 18, NV = 9, r = RH.rng(41);
      const at = (u, v) => { const cv = Math.cos(v), x = cv * Math.sin(u), y = Math.sin(v), z = cv * Math.cos(u); return [x * R, -(y * ct - 0) * R + z * st * R, z * ct + y * st]; };
      b.l('#b9b3c6', 8, 'M0-92C-16-94-16-118 0-118C16-118 16-94 0-92'); b.p('#6f6880', 'M-20-94H20L26-74H-26Z'); b.p('#e4dff0', 'M-20-94H2L-8-74H-26Z');
      b.c('#0b0412', 0, 0, R); g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
      const seam = g.createLinearGradient(-60, -70, 50, 80); seam.addColorStop(0, '#6fe6f2'); seam.addColorStop(0.45, '#d63ab4'); seam.addColorStop(1, '#5b2a9c'); g.fillStyle = seam; g.fillRect(-R, -R, R * 2, R * 2);
      const LIT = ['#ff4fc8', '#54e4f5', '#ffd84a', '#ff4fc8', '#b6f04a'];
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
        const v0 = -Math.PI / 2 + (j / NV) * Math.PI, v1 = v0 + Math.PI / NV, u0 = (i / NU) * TAU + 0.07, u1 = u0 + TAU / NU, q = r(), w = r(), c = at((u0 + u1) / 2, (v0 + v1) / 2);
        if (c[2] < 0.02) continue;
        const pu = 0.017, pv = 0.02, P = [at(u0 + pu, v0 + pv), at(u1 - pu, v0 + pv), at(u1 - pu, v1 - pv), at(u0 + pu, v1 - pv)];
        // Mirrors: the ones facing the lamp flash white, their neighbours go lilac, the rest stay dark.
        const lit = -c[0] * 0.55 / R - c[1] * 0.62 / R + c[2] * 0.56, k = lit + (w - 0.5) * 0.3;
        g.fillStyle = q > 0.84 && lit < 0.9 ? LIT[Math.floor(w * 5)] : k > 1.04 ? '#ffffff' : k > 0.9 ? '#cdb8ea' : k > 0.68 ? '#7a5ca6' : k > 0.36 ? '#3c2560' : '#1d1033';
        g.beginPath(); P.forEach((e, n) => g[n ? 'lineTo' : 'moveTo'](e[0], e[1])); g.closePath(); g.fill();
      }
      g.restore();
      for (const [v, col, wd] of [[0.52, '#ffd84a', 3.5], [0, '#54e4f5', 6], [-0.52, '#ff7a3a', 3.5]]) {
        const y = -Math.sin(v) * ct * R, a = Math.cos(v) * R * 1.02;
        for (const [c, w] of [['#0b0412', wd + 4], [col, wd]]) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.ellipse(0, y, a, a * st, 0, 0.04, Math.PI - 0.04); g.stroke(); }
      }
      for (const [x, y, s] of [[-44, -50, 26], [52, 40, 15]]) b.p('#ffffff', `M${x} ${y - s}L${x + s * 0.13} ${y - s * 0.13}L${x + s} ${y}L${x + s * 0.13} ${y + s * 0.13}L${x} ${y + s}L${x - s * 0.13} ${y + s * 0.13}L${x - s} ${y}L${x - s * 0.13} ${y - s * 0.13}Z`);
    } },
    meeuw: { disc: '#2b5468', rim: '#e6bd3e', ink: '#070d11', turn: 0, draw(b) {
      b.p('#ffffff', 'M-74 96L-64 58L-40 24L-32-8C-46-52-24-86 12-86C38-86 54-68 54-48L50-22L36-6L34 26L48 58L54 96Z'); b.p('#a9bcc8', 'M54 96L48 58L34 26L36-6L26-2L18 28L26 62L20 96Z');
      b.p('#1b2329', 'M-74 96L-64 58L-52 42L-40 58L-28 48L-22 70L-8 62L-2 96Z'); b.l('#070d11', 3.5, 'M-20 14L-10 30M-8 6L2 20');
      b.p('#f6c829', 'M46-60L88-58L112-50L122-34L118-14L110-10L106-26L92-30L48-30Z'); b.p('#fff0a0', 'M46-60L88-58L112-50L92-48L48-50Z'); b.p('#c98a12', 'M48-28L92-22L84-10L60-8L44-14Z'); b.p('#d6321f', 'M76-20h9v6h-9Z'); b.l('#070d11', 4, 'M48-29L92-29L106-24');
      b.c('#070d11', 24, -54, 13); b.c('#ffffff', 24, -53, 9); b.c('#070d11', 28, -52, 5); b.p('#070d11', 'M4-68L42-60L40-54L6-60Z');
    } },
    // One of its glass eyes in the gold rim, lids half down.
    stay: { disc: '#3c2c58', rim: '#cda544', ink: '#0d0718', turn: 0, draw(b) {
      for (let i = 0; i < 8; i++) { b.g.save(); b.g.rotate(i / 8 * TAU + 0.39); b.p('#8d6416', 'M-11-104H11V-84H-11Z'); b.p('#e9c65c', 'M-11-104H0V-84H-11Z'); b.g.restore(); }
      b.c('#a87a20', 0, 0, 92); b.g.save(); b.g.beginPath(); b.g.arc(0, 0, 92, 0, TAU); b.g.clip(); b.p('#f0d071', 'M-100-100H70L-100 50Z'); b.g.restore(); b.c('#0d0718', 0, 0, 74);
      b.g.save(); b.g.beginPath(); b.g.arc(0, 0, 69, 0, TAU); b.g.clip(); b.c('#f7f4ee', 0, 0, 70); b.p('#c3bccb', 'M-70 26L-30 40L14 38L70 12V70H-70Z');
      b.l('#c23b4a', 3, 'M-70 4L-52 8L-46 2L-36 6M-52 8L-46 18M70 0L54 6L48 0L38 4M54 6L50 18M-20 66L-14 50L-20 42');
      b.c('#143a78', 6, 2, 35); b.c('#3f8fe0', 6, 2, 30); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; b.p('#9fd4ff', `M${6 + Math.cos(a) * 15} ${2 + Math.sin(a) * 15}L${6 + Math.cos(a + 0.12) * 28} ${2 + Math.sin(a + 0.12) * 28}L${6 + Math.cos(a - 0.1) * 24} ${2 + Math.sin(a - 0.1) * 24}Z`); }
      b.c('#0d0718', 6, 2, 15); b.p('#b0563c', 'M-74-74H74V-22L40-26L4-20L-34-28L-74-12Z'); b.p('#e08a62', 'M-74-74H60L30-46L-10-40L-46-46L-74-32Z'); b.l('#0d0718', 6, 'M-74-10L-34-26L4-18L40-24L74-20'); b.p('#b0563c', 'M-74 74H74V44L36 56L-10 60L-46 52L-74 38Z'); b.l('#0d0718', 5, 'M-74 38L-46 52L-10 60L36 56L74 44');
      b.p('#ffffff', 'M-12-10L2-14L-4 0L-14 4Z'); b.g.restore();
    } },
    storm: { disc: '#352560', rim: '#a58ad8', ink: '#0c0624', turn: 0, draw(b) {
      b.p('#cfa8ff', 'M-8 8H36L14 44H40L-22 116L-4 64H-30Z'); b.p('#ffffff', 'M2 8H24L0 52H22L-8 88L6 56H-16Z'); b.p('#cfa8ff', 'M-54 16H-40L-50 38H-38L-72 72L-60 46H-72ZM58 16H74L62 38H76L40 74L54 46H42Z');
      b.p('#6b56a8', 'M-82 22L-98 4L-92-18L-72-26L-70-50L-48-66L-26-60L-10-84L22-90L48-74L54-52L78-50L96-30L98 0L82 22Z');
      b.p('#ffffff', 'M-98 4L-92-18L-72-26L-70-50L-48-66L-26-60L-10-84L22-90L48-74L54-52L42-62L22-66L4-54L-4-34L-22-44L-42-36L-50-16L-72-14Z'); b.p('#c5b3ee', 'M-98 4L-72-14L-50-16L-42-36L-22-44L-4-34L4-54L22-66L42-62L54-52L78-50L96-30L74-34L54-24L46-6L26-16L6-10L-4 6L-26-4L-46 2L-56 14L-78 6Z');
      b.p('#3d2b75', 'M-82 22L-90 12L-60 16L-30 10L0 18L34 8L66 12L92 6L82 22Z');
    } },
    tp: { disc: '#17405f', rim: '#7fc8ea', ink: '#04101a', turn: 0, hard: true, draw(b) {
      b.p('#6b7549', 'M-92-4L-70-22H70L92-4V52H-92Z'); b.p('#9aa568', 'M-92-4L-70-22H70L92-4Z'); b.p('#454d2e', 'M-92 38H92V52H-92Z'); b.l('#04101a', 4, 'M-31-2V52M31-2V52');
      b.p('#d9cda8', 'M-92 4H-80V44H-92ZM80 4H92V44H80Z'); b.p('#24282c', 'M-66-4H-46V52H-66ZM46-4H66V52H46Z');
      b.e('#f2b81c', 0, -18, 50, 16); b.e('#04101a', 0, -20, 40, 12); b.p('#d8281c', 'M-36-22C-36-62 36-62 36-22C30-12-30-12-36-22Z'); b.p('#ff8a72', 'M-26-34C-20-52 6-54 14-48C0-48-16-42-22-30Z');
      b.l('#c8702e', 7, 'M-78-22V-52M78-22V-52'); b.c('#e6eef4', -78, -60, 10); b.c('#e6eef4', 78, -60, 10);
      b.p('#4fd0ff', 'M-70-64L-34-92L-26-76L6-100L10-82L40-94L70-62L36-80L30-66L0-84L-8-66L-38-78Z'); b.p('#ffffff', 'M-64-66L-34-86L-26-72L4-92L10-76L38-88L62-66L36-84L28-72L2-88L-8-70L-36-82Z');
    } },
    ray: { disc: '#54401d', rim: '#b9a24c', ink: '#150c02', turn: -0.34, draw(b) {
      b.p('#a06a22', 'M-90-14L-80-36L-54-46L-24-40L12-26V8L-10 18L-54 22L-82 10Z'); b.p('#ecc569', 'M-90-14L-80-36L-54-46L-24-40L12-26V-18L-26-28L-54-32L-72-22L-78-8Z'); b.p('#5f3a0e', 'M-82 10L-54 22L-10 18L12 8V-2L-16 6L-52 8L-76 0Z');
      b.p('#150c02', 'M-62-20L-46-24L-32-16V-2L-46 6L-60 0Z'); b.p('#b4e04a', 'M-58-16L-46-19L-37-13V-4L-46 1L-56-3Z'); b.p('#efffb8', 'M-58-16L-46-19L-50-10L-57-7Z');
      b.p('#6d2f16', 'M-58 20L-26 18L-36 72H-66Z'); b.p('#b0603a', 'M-58 20L-44 19L-56 72H-66Z'); b.l('#150c02', 3, 'M-54 38L-32 40M-58 54L-36 56'); b.l('#a06a22', 5, 'M-24 20L-18 36H-2L4 14');
      b.p('#a06a22', 'M12-15H70V-3H12Z'); for (const [x, h] of [[16, 24], [28, 21], [40, 18], [52, 15]]) { b.p('#8a3d1a', `M${x} ${-9 - h}h8v${h * 2}h-8Z`); b.p('#dd8a55', `M${x} ${-9 - h}h8v${h * 0.7}h-8Z`); }
      b.p('#ecc569', 'M64-36H71V18H64ZM76-27H82V9H76Z'); b.p('#a06a22', 'M68-13H90V-5H68Z'); b.p('#b4e04a', 'M90-17L98-20L106-9L98 2L90-1Z'); b.p('#efffb8', 'M90-17L98-20L98-10L90-9Z'); b.p('#ecc569', 'M-104-24H-88V-4H-104ZM-48-58H-38L-34-44H-52Z');
    } },
    // The blaster itself: its face, its grip and the sly look to the side.
    groen: { disc: '#1f5a35', rim: '#7fd694', ink: '#020503', turn: 0, draw(b) {
      const g = b.g, K = '#020503', G = '#00f52f'; g.save(); g.translate(-160, -168);
      b.p('#262d2a', 'M22 190H78L66 288L56 300H16L6 290Z'); b.l(K, 5, 'M26 240L48 232M23 256L45 248M20 272L42 264'); b.l(K, 13, 'M74 206C74 246 112 248 116 208'); b.l('#262d2a', 5, 'M74 206C74 246 112 248 116 208'); b.p('#262d2a', 'M60 200H250V224H60Z');
      b.p(K, 'M62 66L68 44H86L94 66ZM190 66L200 48H212L226 66Z');
      b.g.lineJoin = 'round'; const body = 'M60 60H238C286 60 304 86 304 136C304 190 286 212 246 212C248 236 246 246 238 246C230 246 230 232 228 214H208C208 236 206 240 199 240C191 240 192 226 191 213H76C76 224 72 228 67 228C62 228 60 226 59 222C58 238 54 244 47 244C39 244 40 226 38 208C16 198 8 176 8 136C8 88 22 60 60 60Z';
      b.l(K, 13, body); b.p(G, body); b.p('#00a821', 'M8 136C8 176 16 198 38 208C40 226 39 244 47 244C54 244 58 238 59 222L60 212H246C270 212 286 204 294 184C270 198 240 200 200 200H70C34 200 16 180 8 136Z');
      b.p('#c8ffd2', 'M126 72H204L200 80H126ZM106 72H116V80H106ZM22 104C24 90 30 82 38 78L42 84C34 90 30 98 29 108Z');
      b.e(K, 292, 138, 43, 60); b.e(G, 292, 138, 36, 53); b.e(K, 297, 138, 15, 31); b.p('#c8ffd2', 'M268 110C272 98 280 92 290 90L291 96C282 99 277 105 274 114Z');
      for (const [x, y, r, px, py, pr] of [[54, 118, 34, 62, 104, 15], [180, 112, 24, 190, 101, 11]]) {
        b.c(K, x, y, r); g.save(); g.beginPath(); g.arc(x, y, r - 5, 0, TAU); g.clip(); b.c('#ffffff', x, y, r); b.c(K, px, py, pr); b.p('#ffffff', `M${px + pr * 0.1} ${py - pr * 0.7}h${pr * 0.5}v${pr * 0.45}h-${pr * 0.5}Z`); b.p(G, `M${x - r} ${y + r * 0.14}L${x + r} ${y - r * 0.02}V${y + r}H${x - r}Z`); b.l(K, 5, `M${x - r} ${y + r * 0.14}L${x + r} ${y - r * 0.02}`); g.restore();
      }
      b.l(K, 5, 'M84 134L104 141M158 124L150 119'); b.p(K, 'M74 146C100 138 134 132 168 136C160 150 156 164 168 196C140 200 116 190 104 166C98 154 86 150 74 146Z'); b.p('#ffffff', 'M92 146C116 140 138 138 158 140C152 150 122 156 92 146Z'); b.p('#d8344a', 'M122 182C130 170 146 170 158 188C146 192 132 190 122 182Z');
      g.restore();
    } },
    bone: { disc: '#51472d', rim: '#cfbd86', ink: '#120d04', turn: 0, draw(b) {
      for (const s of [-1, 1]) { b.g.save(); b.g.translate(0, 34); b.g.rotate(s * 0.5); b.p('#a8966a', 'M-100-7H100V8H-100Z'); b.p('#efe6c8', 'M-100-7H100V-1H-100Z'); for (const x of [-1, 1]) b.p('#d9cba0', `M${x * 92}-9L${x * 100}-20L${x * 114}-16L${x * 113}-3L${x * 108} 1L${x * 114} 8L${x * 110} 20L${x * 98} 18L${x * 92} 9Z`); b.g.restore(); }
      b.p('#d9cba0', 'M0-100L38-94L64-70L70-36L60-8L66 8L44 22L40 58L22 66H-22L-40 58L-44 22L-66 8L-60-8L-70-36L-64-70L-38-94Z'); b.p('#fffaea', 'M0-100L38-94L52-82L14-80L-20-66L-40-40L-42-12L-58 6L-60-8L-70-36L-64-70L-38-94Z'); b.p('#a08c5c', 'M70-36L60-8L66 8L44 22L40 58L22 66L26 36L38 14L46-6L54-34L58-62L64-70Z');
      b.p('#120d04', 'M-50-30L-18-26L-8-10L-20 8L-42 4L-54-12ZM50-30L18-26L8-10L20 8L42 4L54-12Z'); b.p('#93e06a', 'M-36-14L-24-12L-26-3L-35-5ZM36-14L24-12L26-3L35-5Z'); b.p('#120d04', 'M0 0L9 20L2 18L0 24L-2 18L-9 20Z');
      b.p('#120d04', 'M-36 32H36L34 36H-34Z'); b.l('#120d04', 3.5, 'M-26 26L-25 60M-13 27V64M0 28V64M13 27V64M26 26L25 60'); b.l('#120d04', 3.5, 'M22-96L14-78L24-68L18-54M14-78L4-74');
    } },
    // The husky, with a set of teeth no dog should have.
    smile: { disc: '#5a1d12', rim: '#d9763a', ink: '#0f0302', turn: 0, draw(b) {
      b.p('#2a1614', 'M-60-104L-44-70L-20-58H20L44-70L60-104L78-58L76-34L96-10L82-6L94 22L76 22L80 46L60 48L54 70L32 70L0 100L-32 70L-54 70L-60 48L-80 46L-76 22L-94 22L-82-6L-96-10L-76-34L-78-58Z'); b.p('#9c3522', 'M-60-104L-44-70L-34-64L-54-46L-66-56ZM60-104L44-70L34-64L54-46L66-56Z');
      b.p('#efe0cf', 'M0-34L10-22L26-34L52-32L62-16L56 0L74 8L66 30L46 50L22 62L0 92L-22 62L-46 50L-66 30L-74 8L-56 0L-62-16L-52-32L-26-34L-10-22Z'); b.p('#b98d74', 'M66 30L46 50L22 62L0 92L-22 62L-46 50L-66 30L-40 42L0 54L40 42Z'); b.p('#efe0cf', 'M-6-34L0-58L6-34L0-22Z');
      b.p('#0f0302', 'M-54-20L-14-8L-20 4L-38 4L-50-6ZM54-20L14-8L20 4L38 4L50-6Z'); b.p('#ff4a1c', 'M-38-11L-24-7L-27 1L-36 0ZM38-11L24-7L27 1L36 0Z'); b.p('#fff3c0', 'M-32-8h4v5h-4ZM28-8h4v5h-4Z'); b.p('#0f0302', 'M-14 4H14L8 15L0 20L-8 15Z');
      b.p('#0f0302', 'M-70 8L-44 24L0 30L44 24L70 8L60 38L36 60L0 68L-36 60L-60 38Z');
      for (let i = 0; i < 10; i++) { const x = -54 + i * 10.8, t = (x + 5) / 54, y = 31 - t * t * 13, m = 49 - t * t * 13; b.p('#f7f0dc', `M${x + 0.8} ${y}h9.2v${m - y - 1.5}h-9.2Z`); if (i > 0 && i < 9) b.p('#d8c8a4', `M${x + 1.4} ${m + 1}h8.4l-1 ${13 - t * t * 5}h-6.4Z`); }
    } },
    medkit: { disc: '#6a2c24', rim: '#d99a8a', ink: '#180605', turn: -0.08, hard: true, draw(b) {
      b.l('#8a969c', 9, 'M-22-50L-18-72H18L22-50'); b.p('#d9d0b8', 'M-86-44L-80-50H80L86-44V60L80 66H-80L-86 60Z'); b.p('#f8f3e4', 'M-86-44L-80-50H80L86-44V-28H-86ZM-86-20H40L-20 66H-80L-86 60Z'); b.p('#a89e84', 'M86 40V60L80 66H-80L-86 60V54H60Z'); b.p('#180605', 'M-86-28H86V-23H-86Z');
      b.p('#6e6843', 'M-68-50h16V66h-16ZM52-50h16V66h-16Z'); b.p('#9c955f', 'M-68-50h6V66h-6ZM52-50h6V66h-6Z'); b.p('#c99a40', 'M-71-34h22v17h-22ZM49-34h22v17h-22Z'); b.p('#180605', 'M-65-29h10v6h-10ZM55-29h10v6h-10Z');
      b.p('#c4201c', 'M-14-14H14V10H38V36H14V58H-14V36H-38V10H-14Z'); b.p('#ee5a48', 'M-14-14H14L-4 10H-38V10H-14Z'); b.p('#8a969c', 'M-86-44L-80-50H-74L-84-36ZM86 52V60L80 66H70Z'); b.p('#a89e84', 'M20-46l10 2l-4 5l-9-2ZM-40 48l9 3l-5 6Z');
    } },
  };

  const tint = (src, col) => { const c = RH.art.canvas(S, S), g = c.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, S, S); return c; };
  // Lays the shape of src down in one colour, grown by r on every side; hard keeps corners square, turned with the drawing.
  const grow = (g, src, col, r, hard, turn) => {
    const t = tint(src, col);
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * TAU, k = hard ? r * 0.9 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) : r;
      g.drawImage(t, Math.cos(a + turn) * k, Math.sin(a + turn) * k);
    }
  };

  const made = {};
  function emblem(item) {
    if (item === 'yeet') return RH.loot.wolfBadge();
    if (item === 'knol') return RH.knol.badge();
    const A = ART[item];
    if (!A || made[item]) return made[item] || null;
    const fig = RH.art.canvas(S, S), f = fig.getContext('2d', { willReadFrequently: true });
    const paint = (k, x, y) => { f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, S, S); f.translate(S / 2 - x * k, S / 2 - y * k); f.scale(k, k); f.rotate(A.turn); A.draw(brush(f)); };
    // Once small to find the circle that just holds it, then for real: every drawing fills its medallion and sits in the middle.
    paint(0.75, 0, 0);
    const px = f.getImageData(0, 0, S, S).data, pts = [];
    for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) if (px[(y * S + x) * 4 + 3] > 40) pts.push([x - S / 2, y - S / 2]);
    let cx = 0, cy = 0, far = 1;
    for (let n = 0; n < 160; n++) {
      let q = null; far = 0;
      for (const p of pts) { const d = Math.hypot(p[0] - cx, p[1] - cy); if (d > far) { far = d; q = p; } }
      if (n < 159 && q) { cx += (q[0] - cx) / (n + 2); cy += (q[1] - cy) / (n + 2); }
    }
    paint(0.75 * 102 / far, cx / 0.75, cy / 0.75);
    const c = (made[item] = RH.art.canvas(S, S)), g = c.getContext('2d');
    RH.art.disc(g, 128, 128, 126, A.disc);
    RH.art.ring(g, 128, 128, 118, A.rim, 10);
    g.save(); g.beginPath(); g.arc(128, 128, 122, 0, TAU); g.clip();
    grow(g, fig, A.ink, 5.5, A.hard, A.turn); g.drawImage(fig, 0, 0);
    g.restore();
    return c;
  }
  RH.emblem = emblem;
})(globalThis.RH = globalThis.RH || {});
