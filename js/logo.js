/* logo.js — the navbar's centre mark: a game-menu style HUD emblem.
   Audio-level ticks (sound design), counter-rotating arcs, a faceted crystal core (games).
   Draws on <canvas class="polyhedron-svg"> (class kept: effects.js uses it for the orb game). */
(function () {
  'use strict';
  var cv = document.querySelector('canvas.polyhedron-svg');
  if (!cv || !cv.getContext) return;
  var S = 44, C = S / 2, TAU = Math.PI * 2, dpr = Math.min(window.devicePixelRatio || 1, 3);
  cv.width = cv.height = Math.round(S * dpr);
  var g = cv.getContext('2d'); g.scale(dpr, dpr);
  var G = function (a) { return 'rgba(127,255,0,' + a + ')'; }, W = function (a) { return 'rgba(236,255,224,' + a + ')'; };

  function arc(r, from, len, colour, width) {
    g.beginPath(); g.arc(C, C, r, from, from + len); g.strokeStyle = colour; g.lineWidth = width; g.stroke();
  }
  function poly(pts, fill, stroke) {
    g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 0.7; g.stroke(); }
  }

  function draw(t) {
    var breath = 0.5 - 0.5 * Math.cos(t * TAU / 4.5);      // one breath every 4.5 s
    g.clearRect(0, 0, S, S);
    g.lineCap = 'butt';

    // outer ring: two long arcs with a bright leading dot
    var a = t * 0.45;
    arc(20.5, a, 2.2, G(0.85), 0.9);
    arc(20.5, a + Math.PI, 1.3, G(0.4), 0.9);
    g.fillStyle = W(0.95); g.beginPath(); g.arc(C + Math.cos(a + 2.2) * 20.5, C + Math.sin(a + 2.2) * 20.5, 1.2, 0, TAU); g.fill();

    // equaliser ticks
    for (var i = 0; i < 28; i++) {
      var an = i / 28 * TAU - Math.PI / 2;
      var level = Math.max(0, Math.sin(i * 0.9 + t * 2.6) * Math.sin(i * 0.37 - t * 1.7));
      var r0 = 14.6, r1 = r0 + 1 + 3 * level;
      g.beginPath(); g.moveTo(C + Math.cos(an) * r0, C + Math.sin(an) * r0); g.lineTo(C + Math.cos(an) * r1, C + Math.sin(an) * r1);
      g.strokeStyle = G(0.3 + 0.6 * level); g.lineWidth = 0.9; g.stroke();
    }

    // inner ring: three segments turning the other way
    for (var k = 0; k < 3; k++) arc(12.4, -t * 0.8 + k * TAU / 3, 1.25, G(0.55), 0.7);

    // crystal core: four facets that catch the light in turn
    var h = 8.4 + 0.9 * breath, w = 6 + 0.6 * breath;
    var top = [C, C - h], right = [C + w, C], bottom = [C, C + h], left = [C - w, C], mid = [C, C];
    g.shadowColor = '#7fff00'; g.shadowBlur = 4 + 8 * breath;
    poly([top, right, bottom, left], '#0a2400');
    g.shadowBlur = 0;
    [[top, right], [right, bottom], [bottom, left], [left, top]].forEach(function (edge, n) {
      var light = 0.5 + 0.5 * Math.sin(t * 1.4 - n * Math.PI / 2);
      poly([edge[0], edge[1], mid], G(0.15 + 0.6 * light), G(0.9));
    });
    g.fillStyle = W(0.55 + 0.45 * breath); poly([[C, C - 2], [C + 1.5, C], [C, C + 2], [C - 1.5, C]], g.fillStyle);
  }

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(1.6); return; }
  (function loop(ms) { draw((ms || 0) / 1000); requestAnimationFrame(loop); })(0);
})();
