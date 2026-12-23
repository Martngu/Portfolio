/* project.js — renders /p/<slug> from /api/content (card.detail.blocks). Plain DOM, no innerHTML. */
(function () {
  'use strict';
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function safeUrl(u) { u = String(u || '').trim(); return /^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(u) ? u : ''; }
  function ytId(v) { var m = String(v || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : (/^[\w-]{11}$/.test(String(v).trim()) ? String(v).trim() : ''); }

  // **word** => highlighted, [words](address) => link (new tab), [words](address same) => link in this tab. DOM nodes only, no innerHTML
  function linkUrl(u) {
    if (/^[^\s\/:@]+@[^\s\/@]+\.\w+$/.test(u)) return 'mailto:' + u;
    if (/^[\w-]+(\.[\w-]+)+([\/?#]|$)/.test(u)) return 'https://' + u;   // "artstation.com/name"
    return safeUrl(u);
  }
  function rich(el, text) {
    String(text).split(/(\*\*(?:(?!\*\*).)+\*\*|\[[^\[\]]+\]\((?:[^()\s]|\([^()\s]*\))+(?: same)?\))/).forEach(function (seg) {
      var m;
      if ((m = /^\*\*(.+)\*\*$/.exec(seg))) return rich(el.appendChild(h('span', 'pp-hl')), m[1]);
      if ((m = /^\[([^\[\]]+)\]\((\S+?)( same)?\)$/.exec(seg))) {
        var u = linkUrl(m[2]); if (!u) return rich(el, m[1]);
        var a = el.appendChild(h('a', 'pp-link')); a.href = u;
        if (!m[3]) { a.target = '_blank'; a.rel = 'noopener noreferrer'; a.classList.add('pp-link--new'); }
        return rich(a, m[1]);
      }
      if (seg) el.appendChild(document.createTextNode(seg));
    }); return el;
  }
  // size, corners, gap and text position chosen per block (nothing set = the normal look)
  function look(el, b) {
    var set = function (k, v) { if (v === undefined || v === '') el.style.removeProperty(k); else el.style.setProperty(k, v); };
    set('--pp-w', b.size ? b.size + '%' : ''); set('--pp-n', b.size ? String(b.size / 100) : ''); set('--pp-r', b.corners === 'square' ? '0px' : b.corners === 'round' ? '32px' : '');
    set('--pp-gap', b.gap != null ? b.gap + 'px' : ''); set('--pp-align', b.valign === 'center' ? 'center' : b.valign === 'bottom' ? 'flex-end' : '');
    var span = b.span != null ? b.span : (b.wide ? 100 : 0);   // 0 = text column, 100 = screen edge to edge
    set('--pp-span', span ? String(span / 100) : ''); el.classList.toggle('pp-wide', span > 0); return el;
  }
  function beside(node, b) {           // media with text next to it (layout left = media left)
    if (b.layout !== 'left' && b.layout !== 'right') { node.classList.add('pp-solo'); return look(node, b); }
    var w = h('div', 'pp-media pp-media--' + b.layout); w.appendChild(node);
    var t = paragraphs(h('div', 'pp-side-text'), b.text, 'pp-text');
    w.appendChild(t); return look(w, b);
  }
  function isClip(src) { return /\.(mp4|webm)(\?.*)?$/i.test(src || ''); }
  // your own video file: plays like a GIF (muted, looping) but has a slider and a sound button
  function clip(src, alt, speed) {
    var w = h('div', 'pp-clip'), v = h('video'), m = h('button', 'pp-mute');
    v.muted = true; v.autoplay = true; v.loop = true; v.controls = true; v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.preload = 'metadata'; v.src = src;
    if (alt) v.setAttribute('aria-label', alt);
    function icon() { m.textContent = v.muted ? '🔇' : '🔊'; m.title = v.muted ? 'Turn sound on' : 'Turn sound off'; m.setAttribute('aria-label', m.title); }
    m.type = 'button'; m.onclick = function () { v.muted = !v.muted; if (!v.muted && !v.volume) v.volume = 1; icon(); }; v.addEventListener('volumechange', icon); icon();
    w.appendChild(v); w.appendChild(m);
    // speed button: flips between the speed you picked and the original speed
    var sp = h('button', 'pp-speed'), chosen = 1; sp.type = 'button';
    function label() { sp.textContent = v.playbackRate + '×'; sp.title = v.playbackRate !== 1 ? 'Play at original speed (1×)' : 'Play at ' + chosen + '×'; sp.setAttribute('aria-label', 'Speed ' + v.playbackRate + '×. ' + sp.title); }
    function rate(n) { v.defaultPlaybackRate = v.playbackRate = n; label(); }
    sp.onclick = function () { rate(v.playbackRate !== 1 ? 1 : chosen); };
    v.addEventListener('ratechange', label);
    w.setSpeed = function (n) { chosen = Math.min(4, Math.max(0.25, Number(n) || 1)); sp.hidden = chosen === 1; rate(chosen); };
    w.appendChild(sp); w.setSpeed(speed); return w;
  }
  function ytSrc(id, auto) { return 'https://www.youtube-nocookie.com/embed/' + id + '?rel=0' + (auto ? '&autoplay=1&mute=1&loop=1&playlist=' + id : ''); }
  // text as typed: Enter = new line, blank line = new paragraph, lines starting with "- " = bullet list
  function paragraphs(into, text, cls) {
    String(text || '').split(/\n\s*\n/).forEach(function (part) {
      var p = null, ul = null;
      part.split('\n').forEach(function (line) {
        if (!line.trim()) return;
        var head = /^\s*(#{1,4})\s+(.*)$/.exec(line);   // "# My role" = heading inside the text
        if (head) { p = null; ul = null; into.appendChild(rich(h('h' + Math.max(2, head[1].length), 'pp-subh pp-size' + head[1].length), head[2])); return; }
        var bullet = /^\s*[-•]\s+(.*)$/.exec(line);
        if (bullet) { p = null; if (!ul) ul = into.appendChild(h('ul', 'pp-list')); ul.appendChild(rich(h('li', ''), bullet[1])); return; }
        ul = null; if (p) p.appendChild(h('br')); else p = into.appendChild(h('p', cls));
        rich(p, line.trim());
      });
    });
    return into;
  }
  var BLOCKS = {
    heading: function (b) { var n = b.level || 2; return h('h' + Math.max(2, n), 'pp-h pp-size' + n, b.text); },
    text: function (b) { return paragraphs(h('div', 'pp-text'), b.text, ''); },
    quote: function (b) { var q = rich(h('blockquote', 'pp-quote'), b.text || ''); if (b.cite) q.appendChild(rich(h('cite', ''), b.cite)); return q; },
    image: function (b) {
      var f = h('figure', 'pp-fig'), s = safeUrl(b.src); if (!s) return null;
      if (isClip(s)) f.appendChild(clip(s, b.alt, b.speed));
      else { var i = h('img'); i.src = s; i.alt = b.alt || ''; i.loading = 'lazy'; f.appendChild(i); }
      if (b.caption) f.appendChild(rich(h('figcaption', ''), b.caption));
      return beside(f, b);
    },
    gallery: function (b) {
      var g = h('div', 'pp-gallery'); (b.images || []).forEach(function (src) { var s = safeUrl(src); if (!s) return;
        var a = h('a'); a.href = s; a.target = '_blank'; a.rel = 'noopener'; var i = h('img'); i.src = s; i.alt = ''; i.loading = 'lazy'; a.appendChild(i); g.appendChild(a); });
      return g.children.length ? g : null;
    },
    video: function (b) {
      var id = ytId(b.url); if (!id) return null; var w = h('div', 'pp-video'); var f = h('iframe');
      f.src = ytSrc(id, b.autoplay); f.title = b.caption || 'Video'; f.allowFullscreen = true; f.loading = 'lazy';
      f.setAttribute('allow', 'accelerometer; autoplay; encrypted-media; picture-in-picture'); w.appendChild(f); return beside(w, b);
    },
    button: function (b) {
      var u = safeUrl(b.url); if (!u) return null; var a = h('a', 'pp-btn', b.label || 'Open'); a.href = u;
      if (/^https?:/i.test(u)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } if (b.type === 'download' || b.download) a.setAttribute('download', '');
      var w = h('div', 'pp-btnrow'); w.appendChild(a); return w;
    },
    list: function (b) { var u = h('ul', 'pp-list'); (b.items || []).forEach(function (t) { if (String(t).trim()) u.appendChild(rich(h('li', ''), String(t))); }); return u.children.length ? u : null; },
    divider: function () { return h('hr', 'pp-hr'); }
  };

  function slug() { var m = location.pathname.match(/\/p\/([^/]+)/); return m ? decodeURIComponent(m[1]) : ''; }
  function crumbs(items) {
    var ol = document.getElementById('crumbs'); ol.textContent = '';
    items.forEach(function (it, i) {
      var li = h('li'); if (it.href) { var a = h('a', '', it.label); a.href = it.href; li.appendChild(a); }
      else { li.textContent = it.label; li.setAttribute('aria-current', 'page'); } ol.appendChild(li);
    });
  }

  function header(c) {
    var label = c.title || 'Project';
    var head = h('header', 'pp-head');
    if (c.thumb && safeUrl(c.thumb)) { var i = h('img', 'pp-cover'); i.src = safeUrl(c.thumb); i.alt = c.thumbAlt || ''; head.appendChild(i); }
    head.appendChild(h('h1', '', 'About ' + label));
    var lead = (c.detail && c.detail.lead) || c.desc;   // the page can have its own description
    if (lead || P.editing) head.appendChild(h('p', 'pp-lead', lead || ''));
    var meta = h('div', 'pp-meta'); var m = c.modal || {};
    var source = { tag: c.tag, role: m.role, platform: m.platform, duration: m.duration, programs: m.programs,
      date: String(c.date || m.date || '').replace(/[\[\]]/g, '').replace(/^Date:\s*/i, '') };
    (c.facts || Object.keys(source).map(function (k) { return { key: k }; })).forEach(function (x) {
      var v = String(x.value || source[x.key] || '').trim();
      if (v && !x.hide) meta.appendChild(h('span', 'pp-chip', x.label ? x.label + ': ' + v : v));
    });
    if (meta.children.length) head.appendChild(meta);
    return head;
  }
  // stays at the top left while you scroll (lives on <body> so nothing can push it around)
  function backButton(c, label) {
    var old = document.querySelector('.pp-back'); if (old) old.remove();
    var a = h('a', 'pp-back', '← Back to ' + label); a.href = '/?open=' + encodeURIComponent(c.id); document.body.appendChild(a);
  }
  function show(c) {
    var root = document.getElementById('project'); root.textContent = '';
    var label = c.title || 'Project';
    document.title = 'About ' + label + ' — Martin Nguyen';
    crumbs([{ label: 'Home', href: '/' }, { label: label, href: '/?open=' + encodeURIComponent(c.id) }, { label: 'About ' + label }]);
    root.appendChild(header(c));
    backButton(c, label);
    if (c.detail && c.detail.underConstruction && !P.editing) {      // placeholder: the real blocks are kept but not shown
      var uc = h('div', 'pp-uc'), im = h('img'); im.src = '/assets/images/under-construction.png'; im.alt = 'Under construction'; uc.appendChild(im);
      uc.appendChild(h('h2', '', 'This page is under construction')); uc.appendChild(h('p', 'pp-text', 'Check back soon — I’m still working on it.'));
      root.appendChild(uc);
      return;
    }
    var body = h('div', 'pp-body');
    ((c.detail && c.detail.blocks) || []).forEach(function (b) { var f = BLOCKS[b.type]; var n = f && f(b); if (n) body.appendChild(n); });
    if (!body.children.length) body.appendChild(h('p', 'pp-text', 'More details coming soon.'));
    root.appendChild(body);
  }

  function notFound() {
    document.getElementById('project').textContent = '';
    document.getElementById('project').appendChild(h('p', 'pp-text', 'This page does not exist (yet).'));
    crumbs([{ label: 'Home', href: '/' }, { label: 'Not found' }]);
  }

  var P = window.PortfolioProject = { editing: false, content: null, card: null, show: show, header: header, isClip: isClip, clip: clip, look: look, notFound: notFound, h: h, safeUrl: safeUrl, ytId: ytId, blocks: BLOCKS, slug: slug };
  P.ready = fetch('/api/content').then(function (r) { return r.json(); }).then(function (d) {
    var s = slug(), c = d.content && d.content.cards.filter(function (x) { return x.detail && x.detail.enabled && (x.detail.slug || x.id) === s; })[0];
    P.content = d.content; P.card = c || null; P.version = d.version;
    if (c) show(c); else notFound();
  }).catch(notFound);
})();
