/* logo.js — the navbar's centre mark: a hexagonal HUD glyph (game pause-menu style).
   Outer: segmented brackets + dotted frame. Middle: bright hex. Core: three chevrons that snap round.
   Draws on <canvas class="polyhedron-svg"> (class kept: effects.js uses it for the orb game). */
(function () {
  'use strict';
  var cv = document.querySelector('canvas.polyhedron-svg');
  if (!cv || !cv.getContext) return;
  var S = 48, C = S / 2, TAU = Math.PI * 2, dpr = Math.min(window.devicePixelRatio || 1, 3);
  cv.width = cv.height = Math.round(S * dpr);
  var g = cv.getContext('2d'); g.scale(dpr, dpr);
  var G = function (a) { return 'rgba(127,255,0,' + a + ')'; }, W = function (a) { return 'rgba(236,255,224,' + a + ')'; };
  var burst = -10, now = 0;
  document.addEventListener('orbs-complete', function () { burst = now; });

  // point at position p (0..6, one unit per side) on a pointy-top hexagon of radius r
  function at(p, r) {
    p = ((p % 6) + 6) % 6;
    var i = Math.floor(p), f = p - i, a = i * TAU / 6 - TAU / 4, b = a + TAU / 6;
    return [C + r * (Math.cos(a) * (1 - f) + Math.cos(b) * f), C + r * (Math.sin(a) * (1 - f) + Math.sin(b) * f)];
  }
  function edge(from, len, r, colour, width) {       // stroke part of the hexagon, turning corners
    var p = from, end = from + len, q = at(p, r);
    g.beginPath(); g.moveTo(q[0], q[1]);
    while (p < end - 1e-6) { p = Math.min(end, Math.floor(p + 1e-6) + 1); q = at(p, r); g.lineTo(q[0], q[1]); }
    g.strokeStyle = colour; g.lineWidth = width; g.stroke();
  }

  function draw(t) {
    now = t;
    var breath = 0.5 - 0.5 * Math.cos(t * TAU / 4.5), boost = Math.max(0, 1 - (t - burst) / 2.5);
    var i, q;
    g.clearRect(0, 0, S, S); g.lineJoin = 'miter'; g.lineCap = 'butt';

    // thick bracket segments drifting round the outside
    var drift = t * 0.22 + boost * boost * 6, spread = 0.9 * breath;
    edge(drift + 0.15, 1.1, 21.5 + spread, G(0.85), 2.4);
    edge(drift + 2.35, 0.55, 21.5 + spread, G(0.4), 2.4);
    edge(drift + 3.15, 1.1, 21.5 + spread, G(0.85), 2.4);
    edge(drift + 5.35, 0.55, 21.5 + spread, G(0.4), 2.4);

    // dotted frame, turning the other way
    for (i = 0; i < 30; i++) {
      q = at(i / 5 - t * 0.12, 18.2);
      g.fillStyle = W(i % 10 < 6 ? 0.5 : 0.12); g.fillRect(q[0] - 0.45, q[1] - 0.45, 0.9, 0.9);
    }

    // bright hexagon with a light running along it
    g.shadowColor = '#7fff00'; g.shadowBlur = 3 + 5 * breath + 10 * boost;
    edge(0, 6, 14.6, G(0.9), 1.3);
    g.shadowBlur = 0;
    edge(t * 1.5, 0.45, 14.6, W(0.95), 1.3);

    // dashed spokes
    g.setLineDash([1.5, 1.5]); g.strokeStyle = G(0.3); g.lineWidth = 0.6;
    for (i = 0; i < 6; i++) { q = at(i, 13); var n = at(i, 9); g.beginPath(); g.moveTo(n[0], n[1]); g.lineTo(q[0], q[1]); g.stroke(); }
    g.setLineDash([]);

    // core glyph: three chevrons; they hold, then snap a third of a turn like a menu selection
    var cycle = t / 3, k = Math.floor(cycle), f = Math.min(1, (cycle - k) / 0.25);
    var turn = (k + 1 - Math.pow(1 - f, 3)) * TAU / 3 + boost * 8;
    g.save(); g.translate(C, C); g.rotate(turn);
    for (i = 0; i < 3; i++) {
      g.beginPath(); g.moveTo(-4.6, -4.4 - breath); g.lineTo(0, -8 - breath); g.lineTo(4.6, -4.4 - breath);
      g.strokeStyle = i ? G(0.95) : W(0.95); g.lineWidth = 1.7; g.stroke(); g.rotate(TAU / 3);
    }
    g.restore();
    g.beginPath(); for (i = 0; i <= 6; i++) { q = at(i, 2.4 + 0.7 * breath); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }
    g.fillStyle = W(0.6 + 0.4 * breath); g.fill();
  }

  cv.style.pointerEvents = 'auto'; cv.style.cursor = 'pointer'; cv.style.userSelect = 'none';
  cv.addEventListener('click', function (e) {   // click (or spam) the logo: it pulses
    e.preventDefault();
    if (cv.animate) cv.animate([{ scale: '1' }, { scale: '1.35' }, { scale: '1' }], { duration: 320, easing: 'ease-out' });
  });
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(1.6); return; }
  (function loop(ms) { draw((ms || 0) / 1000); requestAnimationFrame(loop); })(0);
})();
