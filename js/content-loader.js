/* content-loader.js — renders tabs + cards from /api/content (D1). If the API is
   unreachable or empty, the static HTML in index.html stays as-is (safe fallback).
   Exposes window.Portfolio for admin.js. Must load BEFORE cards.js. */
(function () {
  'use strict';
  var P = (window.Portfolio = { content: null, renderAll: renderAll, buildCard: buildCard, slugOf: slugOf });

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function slugOf(c) { return (c.detail && c.detail.slug) || c.id; }

  function buildCard(c) {
    var m = c.modal || {};
    var a = el('article', 'card card--' + (c.style || 'project') + ' glint-target card-stagger' + (c.comingSoon ? ' card--coming-soon' : '') + (c.hidden ? ' card--hidden' : ''));
    var set = function (k, v) { a.setAttribute('data-' + k, v == null ? '' : v); };
    a.dataset.cardId = c.id;
    set('modal-title', m.title || c.title); set('modal-tag', m.tag); set('modal-date', m.date);
    set('modal-role', m.role); set('modal-platform', m.platform); set('modal-overview', m.overview || c.desc);
    set('modal-contributions', (m.contributions || []).join('|'));
    set('modal-thumb', c.thumb); set('modal-team', m.team); set('modal-duration', m.duration); set('modal-programs', m.programs);
    set('popup-media', c.media); set('popup-image', c.popupImage);
    set('youtube', c.youtubeSoon ? '' : c.youtube); set('yt-soon', c.youtubeSoon ? '1' : '');
    var all = (c.buttons || []).slice(), ytBtn = null;
    if (c.ytSplit) {   // video and "Watch on YouTube" are separate: the first YouTube button takes the red button slot
      all.some(function (b, i) { if (b.type === 'youtube' && (b.url || b.soon)) { ytBtn = b; all.splice(i, 1); return true; } return false; });
    }
    set('split', c.ytSplit ? '1' : ''); set('yt-btn', ytBtn ? JSON.stringify(ytBtn) : '');
    var first = all.filter(function (b) { return b.url && !b.soon; })[0];
    set('ext-link', first ? first.url : ''); set('ext-label', first ? first.label : '');
    var list = all.filter(function (b) { return b.url || b.soon; }); if (first) list = [first].concat(list.filter(function (b) { return b !== first; }));
    set('buttons', JSON.stringify(list));
    set('detail', c.detail && c.detail.enabled ? slugOf(c) : '');
    set('card-title', c.title);
    a.setAttribute('aria-label', (c.title || 'Card') + (c.comingSoon ? ' — Coming Soon' : ' - click to expand'));

    var th = el('div', 'card__thumb' + (c.comingSoon ? ' card__thumb--blur' : ''));
    if (c.thumb) {
      var img = el('img', 'card__thumb-img');
      img.src = c.thumb; img.alt = c.thumbAlt || c.title || ''; img.loading = 'lazy';
      th.appendChild(img);
    }
    if (c.comingSoon) th.appendChild(el('span', 'card__coming-soon-badge', 'Coming Soon'));
    else if (c.detail && c.detail.enabled) th.appendChild(el('span', 'card__more', c.detail.underConstruction ? '🚧 Page in progress' : '📄 Read more'));
    var body = el('div', 'card__body');
    body.appendChild(el('h3', 'card__title', c.title));
    body.appendChild(el('p', 'card__desc', c.desc));
    var meta = el('div', 'card__meta');
    meta.appendChild(el('span', 'card__tag', c.tag));
    if (c.date) meta.appendChild(el('span', 'card__date', c.date));
    body.appendChild(meta);
    a.appendChild(th); a.appendChild(body);
    return a;
  }

  function renderAll(content, activeTab, showHidden) {
    P.content = content;
    var bar = document.querySelector('.tab-bar');
    var section = document.querySelector('.composition-section') || (bar && bar.parentNode);
    if (!bar || !section) return;
    var heading = document.querySelector('.composition-header__role');
    if (heading && content.heading && heading.textContent !== content.heading) heading.textContent = content.heading;
    var cur = activeTab || (document.querySelector('.tab-btn.active') || {}).dataset && document.querySelector('.tab-btn.active').dataset.tab;
    if (!content.tabs.some(function (t) { return t.id === cur; })) cur = content.tabs[0] && content.tabs[0].id;

    bar.textContent = '';
    section.querySelectorAll('.tab-panel').forEach(function (p) { p.remove(); });
    content.tabs.forEach(function (t) {
      var b = el('button', 'tab-btn' + (t.id === cur ? ' active' : ''), t.label);
      b.setAttribute('data-tab', t.id); b.id = 'tab-' + t.id; b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', t.id === cur ? 'true' : 'false'); b.setAttribute('aria-controls', 'panel-' + t.id);
      bar.appendChild(b);
      var p = el('div', 'tab-panel' + (t.id === cur ? ' active' : ''));
      p.setAttribute('data-panel', t.id); p.id = 'panel-' + t.id; p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', 'tab-' + t.id);
      var g = el('div', 'card-grid');
      content.cards.filter(function (c) { return c.tab === t.id && (showHidden || !c.hidden); }).forEach(function (c) { g.appendChild(buildCard(c)); });
      p.appendChild(g); section.appendChild(p);
    });
  }

  // Only the home page has the card area.
  if (document.querySelector('.tab-bar')) {
    window.__portfolioReady = fetch('/api/content', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) P.failed = true; return r.ok ? r.json() : null; })
      .then(function (d) { P.version = d && d.version; if (d && d.content) renderAll(d.content); else P.content = null; })
      .catch(function () { P.content = null; P.failed = true; });
  }
})();
