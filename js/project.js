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
        if (!m[3] && u.charAt(0) !== '#') { a.target = '_blank'; a.rel = 'noopener noreferrer'; a.classList.add('pp-link--new'); }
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
  // does this file really contain an audio track? Reads only the small index part of the file.
  var soundCache = {};
  function hasSound(src) {
    if (soundCache[src]) return soundCache[src];
    function part(a, b) {
      return fetch(src, { headers: { Range: 'bytes=' + a + '-' + b } }).then(function (r) {
        if (r.status !== 206) { if (r.body && r.body.cancel) r.body.cancel(); throw new Error('no ranges'); }
        return r.arrayBuffer().then(function (x) { return new Uint8Array(x); });
      });
    }
    function text(u) { var s = ''; for (var i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return s; }
    function mp4(at, n) {   // walk the top-level boxes until "moov", which lists the tracks
      if (n > 24) return Promise.reject(new Error('no index'));
      return part(at, at + 15).then(function (u) {
        var d = new DataView(u.buffer), len = d.getUint32(0), type = text(u.subarray(4, 8));
        if (len === 1) len = d.getUint32(8) * 4294967296 + d.getUint32(12);
        if (type !== 'moov') { if (len < 8) throw new Error('bad file'); return mp4(at + len, n + 1); }
        if (len > 6e6) throw new Error('index too big');
        return part(at, at + len - 1).then(function (m) { return /hdlr[\s\S]{8}soun/.test(text(m)); });
      });
    }
    var p = /\.webm(\?|$)/i.test(src) ? part(0, 65535).then(function (u) { var s = text(u); if (!/V_(VP8|VP9|AV1)|V_MPEG/.test(s)) throw new Error('unknown'); return /A_(OPUS|VORBIS|AAC|MPEG)/.test(s); }) : mp4(0, 0);
    return (soundCache[src] = p.catch(function () { return true; }));   // not sure = keep the button
  }
  var ratios = {};   // remembers each video's shape so redrawing the page does not make it jump
  function clip(src, alt, speed, sound) {
    var w = h('div', 'pp-clip'), v = h('video'), m = h('button', 'pp-mute');
    v.muted = true; v.loop = true; v.controls = true; v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.preload = 'metadata'; v.src = src;
    if (ratios[src]) v.style.aspectRatio = ratios[src];
    v.addEventListener('loadedmetadata', function () { if (v.videoWidth) v.style.aspectRatio = ratios[src] = v.videoWidth + ' / ' + v.videoHeight; });
    function start() { v.autoplay = true; var go = v.play(); if (go) go.catch(function () {}); }
    if (window.IntersectionObserver) { var io = new IntersectionObserver(function (es) { if (es[es.length - 1].isIntersecting) { io.disconnect(); start(); } }, { rootMargin: '250px' }); io.observe(v); } else start();
    if (alt) v.setAttribute('aria-label', alt);
    function icon() { m.textContent = v.muted ? '🔇' : '🔊'; m.title = v.muted ? 'Turn sound on' : 'Turn sound off'; m.setAttribute('aria-label', m.title); }
    m.hidden = true; if (sound !== 'off') hasSound(src).then(function (yes) { m.hidden = !yes; });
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
    text: function (b) {
      var d = paragraphs(h('div', 'pp-text'), b.text, '');
      if (b.box) { d.classList.add('pp-box'); d.style.setProperty('--pp-box', (b.boxw || 320) + 'px'); }
      return d;
    },
    quote: function (b) { var q = rich(h('blockquote', 'pp-quote'), b.text || ''); if (b.cite) q.appendChild(rich(h('cite', ''), b.cite)); return q; },
    image: function (b) {
      var f = h('figure', 'pp-fig'), s = safeUrl(b.src); if (!s) return null;
      if (isClip(s)) f.appendChild(clip(s, b.alt, b.speed, b.sound));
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
  var BACK = { x: 112, y: 28 };
  function backPos(c) { return (c.detail && c.detail.backPos) || (P.globalBack ? P.globalBack() : P.content && P.content.backPos) || BACK; }
  function placeBack(c) { var a = document.querySelector('.pp-back'), p = backPos(c); if (a) { a.style.setProperty('--back-x', p.x + 'px'); a.style.setProperty('--back-y', p.y + 'px'); } }
  function backButton(c, label) {
    var old = document.querySelector('.pp-back'); if (old) old.remove();
    var a = h('a', 'pp-back', '← Back to ' + label); a.href = '/?open=' + encodeURIComponent(c.id); document.body.appendChild(a); placeBack(c);
  }
  function slugify(t) { return String(t).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section'; }
  function unique() { var seen = {}; return function (t) { var s = slugify(t), n = seen[s] = (seen[s] || 0) + 1; return n > 1 ? s + '-' + n : s; }; }
  function headings(list) {   // every heading of a page, with the address a link needs
    var out = [], id = unique();
    function add(t) { t = String(t || '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '').trim(); if (t) out.push({ text: t, id: id(t) }); }
    (list || []).forEach(function (b) {
      if (b.type === 'heading') return add(b.text);
      if (b.type === 'text' || b.layout === 'left' || b.layout === 'right') String(b.text || '').split('\n').forEach(function (l) { var m = /^\s*#{1,4}\s+(.*)$/.exec(l); if (m) add(m[1]); });
    });
    return out;
  }
  // boxes set to "top left / top right" sit in the empty margin beside the page top; on narrow screens they stay in the page
  function placeAsides() {
    var head = document.querySelector('#project .pp-head'); if (!head) return;
    head.style.minHeight = '';
    var r = head.getBoundingClientRect(), vw = document.documentElement.clientWidth - (document.body.classList.contains('pe-side') ? 440 : 0);
    ['left', 'right'].forEach(function (side) {
      var col = head.querySelector('.pp-aside--' + side); if (!col) return;
      var space = Math.floor(side === 'right' ? vw - r.right - 56 : r.left - 92);
      col.classList.toggle('pp-aside--out', space >= 220); col.style.setProperty('--pp-space', space + 'px');
    });
    var low = 0; head.querySelectorAll('.pp-aside--out').forEach(function (c) { low = Math.max(low, c.getBoundingClientRect().bottom); });
    if (!low) return;
    var clash = [].some.call(document.querySelectorAll('#project .pp-body .pp-wide'), function (w) {
      var q = w.getBoundingClientRect(); return q.top < low && [].some.call(head.querySelectorAll('.pp-aside--out'), function (c) { var a = c.getBoundingClientRect(); return q.left < a.right && q.right > a.left; });
    });
    if (clash) head.style.minHeight = Math.ceil(low - head.getBoundingClientRect().top) + 'px';
  }
  window.addEventListener('resize', placeAsides);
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
    var head = root.querySelector('.pp-head');
    ((c.detail && c.detail.blocks) || []).forEach(function (b, i) {
      var f = BLOCKS[b.type]; var n = f && f(b); if (!n) return; n.dataset.bi = i;
      if (b.type === 'text' && b.box && b.side) {
        var col = head.querySelector('.pp-aside--' + b.side) || head.appendChild(h('div', 'pp-aside pp-aside--' + b.side)); col.appendChild(n);
      } else body.appendChild(n);
    });
    if (!body.children.length) body.appendChild(h('p', 'pp-text', 'More details coming soon.'));
    root.appendChild(body);
    var id = unique(); root.querySelectorAll('.pp-h, .pp-subh').forEach(function (e) { e.id = id(e.textContent.trim()); });
    placeAsides();
  }

  function notFound() {
    document.getElementById('project').textContent = '';
    document.getElementById('project').appendChild(h('p', 'pp-text', 'This page does not exist (yet).'));
    crumbs([{ label: 'Home', href: '/' }, { label: 'Not found' }]);
  }

  var P = window.PortfolioProject = { editing: false, content: null, card: null, show: show, header: header, isClip: isClip, clip: clip, look: look, notFound: notFound, h: h, safeUrl: safeUrl, ytId: ytId, blocks: BLOCKS, slug: slug, rich: rich, headings: headings, placeAsides: placeAsides, placeBack: placeBack, backPos: backPos, BACK: BACK };
  P.ready = fetch('/api/content').then(function (r) { return r.json(); }).then(function (d) {
    var s = slug(), c = d.content && d.content.cards.filter(function (x) { return x.detail && x.detail.enabled && (x.detail.slug || x.id) === s; })[0];
    P.content = d.content; P.card = c || null; P.version = d.version;
    if (c) show(c); else notFound();
    var to = c && location.hash && document.getElementById(location.hash.slice(1)); if (to) to.scrollIntoView();
  }).catch(notFound);
})();
