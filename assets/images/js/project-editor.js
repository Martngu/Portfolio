/* project-editor.js — edit a "Read more" page directly on the page itself (owner only).
   Loaded lazily by admin.js after editor.js. Works on a draft copy of the whole site document; Save PUTs it. */
(function () {
  'use strict';
  var P = window.PortfolioProject, ED = window.PortfolioEditor, h = P.h, api, draft, saved, card, dirty = false, bar, barSave, root;
  var TYPES = [['heading', 'Heading'], ['text', 'Text'], ['image', 'Image / GIF / video file'], ['gallery', 'Gallery'], ['video', 'YouTube'], ['button', 'Button'], ['list', 'List'], ['quote', 'Quote'], ['divider', 'Divider']];
  TYPES.splice(2, 0, ['imagetext', 'Image / GIF / video + text'], ['videotext', 'YouTube + text']);
  TYPES.push(['credits', 'Team / credits box (beside the top)']);
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function toast(m, bad) { ED.toast(m, bad); }
  var hist = [], hi = 0, hT = null;
  function hInit() { hist = [JSON.stringify(draft)]; hi = 0; }
  function hFlush() { if (hT) { clearTimeout(hT); hT = null; } var j = JSON.stringify(draft); if (j === hist[hi]) return; hist = hist.slice(0, hi + 1); hist.push(j); if (hist.length > 80) hist.shift(); hi = hist.length - 1; }
  function hGo(d) {
    hFlush(); var n = hi + d; if (n < 0 || n >= hist.length) return toast(d < 0 ? 'Nothing to undo' : 'Nothing to redo');
    hi = n; closeSide(); draft = JSON.parse(hist[hi]); card = draft.cards.filter(function (c) { return c.id === P.card.id; })[0]; dirty = ED.differs(draft, saved); draw(); sync(); toast(d < 0 ? '↶ Undone (Ctrl+Y to redo)' : '↷ Redone');
  }
  function hKey(e) {
    if (!(e.ctrlKey || e.metaKey) || document.body.classList.contains('ed-previewing')) return; var t = e.target, k = e.key.toLowerCase();
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); hGo(-1); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); hGo(1); }
  }
  function touch() { dirty = ED.differs(draft, saved); sync(); ghosts(); clearTimeout(hT); hT = setTimeout(hFlush, 450); }
  function sync() {
    var vr = document.getElementById('pe-ver'); if (vr) vr.textContent = 'v' + ED.build + (ED.getVer() != null ? ' · saved #' + ED.getVer() : '');
    var st = document.getElementById('pe-state'); if (st) { st.textContent = dirty ? 'Unsaved changes' : 'Editing page'; st.classList.toggle('dirty', dirty); }
    if (barSave) { barSave.textContent = dirty ? 'Save changes ●' : 'Saved ✓'; barSave.classList.toggle('ed-dirty', dirty); }
  }
  function btn(parent, label, fn, cls) { var b = h('button', 'admin-btn ' + (cls || 'admin-btn--ghost') + ' ed-small', label); b.type = 'button'; b.onclick = fn; parent.appendChild(b); return b; }
  function grow(t) { t.style.height = 'auto'; t.style.height = Math.max(t.peMin || 60, t.scrollHeight + 2) + 'px'; t.peAuto = t.offsetHeight; }
  // big text boxes: grow while you type, re-fit when the width changes, and can be dragged taller (remembered)
  function roomy(t) {
    var saved = 0; try { saved = Number(localStorage.getItem('pe-text-height')); } catch (e) {}
    t.peMin = saved > 120 ? saved : 320;
    var w = 0;
    t.addEventListener('mouseup', function () { if (t.peAuto && Math.abs(t.offsetHeight - t.peAuto) > 4) { t.peMin = t.offsetHeight; t.peAuto = t.offsetHeight; try { localStorage.setItem('pe-text-height', t.peMin); } catch (e) {} } });
    if (window.ResizeObserver) new ResizeObserver(function () { if (t.isConnected && t.clientWidth !== w) { w = t.clientWidth; grow(t); } }).observe(t);
  }
  function input(parent, cls, value, ph, set) { var i = h('input', cls); i.type = 'text'; i.value = value || ''; i.placeholder = ph || ''; i.oninput = function () { set(i.value); touch(); }; parent.appendChild(i); return i; }
  function area(parent, cls, value, ph, set) {
    var t = h('textarea', cls); t.value = value || ''; t.placeholder = ph || ''; t.rows = 2;
    t.oninput = function () { set(t.value); grow(t); touch(); }; parent.appendChild(t); setTimeout(function () { grow(t); }, 0); return t;
  }
  function blocks() { card.detail.blocks = card.detail.blocks || []; return card.detail.blocks; }

  // Word-like buttons above a text box: turn the current line(s) into a heading or a bullet
  var SIZES = [['1', 'Heading 1 (biggest)'], ['2', 'Heading 2'], ['3', 'Heading 3'], ['4', 'Heading 4 (small)']];
  function styleButtons(ta) {
    var bar = ta.parentNode.previousSibling;
    function apply(mark) {   // '' = normal text
      var v = ta.value, from = ta.selectionStart, a = from ? v.lastIndexOf('\n', from - 1) + 1 : 0, z = v.indexOf('\n', ta.selectionEnd); if (z < 0) z = v.length;
      var lines = v.slice(a, z).split('\n');
      var out = lines.map(function (l) { var bare = l.replace(/^\s*(#{1,4}|[-•])\s+/, ''); return bare.trim() || lines.length === 1 ? mark + bare : bare; }).join('\n');
      ta.focus(); ta.setRangeText(out, a, z, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
    var sel = h('select', 'pe-style'); sel.setAttribute('aria-label', 'Text style of this line'); sel.title = 'Click on a line, then pick its style';
    [['', 'Style…'], ['n', 'Normal text']].concat(SIZES).concat([['b', '• Bullet']]).forEach(function (o) { var op = h('option', '', o[1]); op.value = o[0]; sel.appendChild(op); });
    sel.onchange = function () { var v = sel.value; sel.value = ''; if (v) apply(v === 'n' ? '' : v === 'b' ? '- ' : new Array(Number(v) + 1).join('#') + ' '); };
    bar.insertBefore(sel, bar.firstChild);
  }
  function richArea(parent, b) {
    var ta = area(parent, 'pe-in pe-text', b.text, parent.className === 'pe-split__text' ? 'Type the text that sits next to it… (blank line = new paragraph)' : 'Write your text here… (blank line = new paragraph)', function (v) { b.text = v; });
    ED.hlBar(ta); styleButtons(ta); roomy(ta);
  }
  // layout buttons + side text for image and video blocks; returns where the media controls go
  // sliders and buttons for how a picture / video looks; changes show straight away without restarting the video
  function lookControls(b, wrap, side) {
    var box = h('div', 'pe-look');
    function apply() { P.look(wrap, b); touch(); }
    function slider(label, key, min, max, def, unit) {
      var l = h('label', 'pe-slider'), i = h('input'), out = h('span'); i.type = 'range'; i.min = min; i.max = max; i.value = b[key] != null ? b[key] : def; out.textContent = i.value + unit;
      i.oninput = function () { b[key] = Number(i.value); out.textContent = i.value + unit; apply(); };
      l.appendChild(h('span', 'pe-type', label)); l.appendChild(i); l.appendChild(out); box.appendChild(l);
    }
    function speedControl() {   // preset buttons, or type any speed from 0.25 to 4
      var r = h('div', 'pe-row'), all = [], n = h('input', 'pe-speed'); r.appendChild(h('span', 'pe-type', 'Speed:'));
      function set(v, typing) {
        if (v && v !== 1) b.speed = v; else delete b.speed;
        all.forEach(function (x) { x.classList.toggle('admin-btn--ghost', Number(x.dataset.v) !== (b.speed || 1)); });
        if (!typing) n.value = b.speed || 1;
        wrap.querySelectorAll('.pp-clip').forEach(function (c) { c.setSpeed(b.speed); }); touch();
      }
      [0.5, 1, 1.5, 2, 3].forEach(function (v) {
        var x = h('button', 'admin-btn ed-small' + ((b.speed || 1) === v ? '' : ' admin-btn--ghost'), v === 1 ? 'Normal' : v + '×'); x.type = 'button'; x.dataset.v = v; x.onclick = function () { set(v); }; all.push(x); r.appendChild(x);
      });
      n.type = 'number'; n.min = 0.25; n.max = 4; n.step = 0.05; n.value = b.speed || 1; n.setAttribute('aria-label', 'Your own speed');
      n.oninput = function () { var v = Number(n.value); if (v >= 0.25 && v <= 4) set(v, true); }; n.onchange = function () { n.value = b.speed || 1; };
      r.appendChild(h('span', '', 'or your own:')); r.appendChild(n); r.appendChild(h('span', '', '×')); box.appendChild(r);
    }
    function choice(label, key, opts) {
      var r = h('div', 'pe-row'), all = []; r.appendChild(h('span', 'pe-type', label));
      opts.forEach(function (o) {
        var x = h('button', 'admin-btn ed-small' + ((b[key] || '') === o[0] ? '' : ' admin-btn--ghost'), o[1]); x.type = 'button'; all.push(x); r.appendChild(x);
        x.onclick = function () { if (o[0]) b[key] = o[0]; else delete b[key]; all.forEach(function (y) { y.classList.toggle('admin-btn--ghost', y !== x); }); apply();
          };
      }); box.appendChild(r);
    }
    if (b.span == null && b.wide) b.span = 100; delete b.wide;
    if (b.type === 'image' && P.isClip(b.src)) { speedControl(); choice('Sound button:', 'sound', [['', 'Only if it has sound'], ['off', 'Never']]); wrap.addEventListener('click', function () { wrap.querySelectorAll('.pp-mute').forEach(function (m) { if (b.sound === 'off') m.hidden = true; }); }); }
    slider('Row width', 'span', 0, 100, 0, '%');   // how far the whole block reaches towards the screen edges
    slider(side ? 'Media size' : 'Size', 'size', 25, side ? 80 : 100, side ? (b.type === 'video' ? 52 : 46) : 100, '%');
    choice('Corners:', 'corners', [['square', 'Square'], ['', 'Rounded'], ['round', 'Extra round']]);
    if (side) { slider('Gap to text', 'gap', 8, 96, 28, 'px'); choice('Text sits:', 'valign', [['', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']]); }
    P.look(wrap, b); wrap.appendChild(box);
  }
  function sideLayout(b, wrap, redraw, noun) {
    var lr = h('div', 'pe-row'); lr.appendChild(h('span', 'pe-type', 'Layout:'));
    [['below', noun + ' only'], ['left', noun + ' left · text right'], ['right', 'Text left · ' + noun.toLowerCase() + ' right']].forEach(function (o) {
      var x = h('button', 'admin-btn ed-small ' + ((b.layout || 'below') === o[0] ? '' : 'admin-btn--ghost'), o[1]); x.type = 'button';
      x.onclick = function () { b.layout = o[0]; delete b.size; touch(); redraw(); }; lr.appendChild(x);
    }); wrap.appendChild(lr);
    lookControls(b, wrap, b.layout === 'left' || b.layout === 'right');
    if (b.layout !== 'left' && b.layout !== 'right') return wrap;
    var sp = h('div', 'pe-split pe-split--' + b.layout), li = h('div', 'pe-split__img'), tx = h('div', 'pe-split__text');
    sp.appendChild(li); sp.appendChild(tx); wrap.appendChild(sp);
    richArea(tx, b);
    return li;
  }
  function editBlock(b, wrap, redraw) {
    if (b.type === 'heading') {
      var row = h('div', 'pe-row'); input(row, 'pe-in pe-heading pp-size' + (b.level || 2), b.text, 'Heading…', function (v) { b.text = v; });
      var lv = h('select', 'pe-style'); lv.setAttribute('aria-label', 'Heading size');
      SIZES.forEach(function (o) { var op = h('option', '', o[1]); op.value = o[0]; if (Number(o[0]) === (b.level || 2)) op.selected = true; lv.appendChild(op); });
      lv.onchange = function () { b.level = Number(lv.value); touch(); redraw(); }; row.appendChild(lv); wrap.appendChild(row);
    }
    if (b.type === 'text') {
      var opts = h('div', 'pe-look');
      function pick(label, key, list, after) {
        var r = h('div', 'pe-row'), all = []; r.appendChild(h('span', 'pe-type', label));
        list.forEach(function (o) {
          var x = h('button', 'admin-btn ed-small' + ((b[key] || '') === o[0] ? '' : ' admin-btn--ghost'), o[1]); x.type = 'button'; all.push(x); r.appendChild(x);
          x.onclick = function () { if (o[0]) b[key] = o[0]; else delete b[key]; all.forEach(function (y) { y.classList.toggle('admin-btn--ghost', y !== x); }); touch(); if (after) after(); };
        }); opts.appendChild(r); return r;
      }
      pick('Show as:', 'box', [['', 'Plain text'], ['1', 'Box']], function () { if (!b.box) { delete b.side; delete b.boxw; } redraw(); });
      if (b.box) {
        pick('Place:', 'side', [['', 'Here in the page'], ['left', 'Beside the top, left'], ['right', 'Beside the top, right']], null);
        var sl = h('label', 'pe-slider'), r = h('input'), out = h('span'); r.type = 'range'; r.min = 220; r.max = 560; r.step = 10; r.value = b.boxw || 320; out.textContent = r.value + 'px';
        r.oninput = function () { b.boxw = Number(r.value); out.textContent = r.value + 'px'; touch(); };
        sl.appendChild(h('span', 'pe-type', 'Box width')); sl.appendChild(r); sl.appendChild(out); opts.appendChild(sl);
        var pv = h('button', 'admin-btn admin-btn--ghost ed-small pe-live-btn', pvOn ? 'Hide preview window' : 'Show preview window'); pv.type = 'button'; pv.onclick = function () { setPreview(!pvOn); }; opts.appendChild(pv);
        opts.appendChild(h('span', 'ed-ver', 'You type here. The preview window shows the box as you type (pick a side first). On narrow screens visitors see it here in the page.'));
      }
      wrap.appendChild(opts); richArea(wrap, b);
    }
    if (b.type === 'quote') { ED.hlBar(area(wrap, 'pe-in pe-quote', b.text, 'Quote…', function (v) { b.text = v; })); input(wrap, 'pe-in pe-small', b.cite, 'Who said it (optional)', function (v) { b.cite = v; }); }
    if (b.type === 'list') ED.hlBar(area(wrap, 'pe-in pe-text', (b.items || []).join('\n'), 'One bullet per line…', function (v) { b.items = v.split('\n').filter(function (x) { return x.trim(); }); }));
    if (b.type === 'image') {
      var holder = sideLayout(b, wrap, redraw, P.isClip(b.src) ? 'Video' : 'Image');
      var im = h('img', 'pe-img'); if (P.isClip(b.src)) { var cl = P.clip(b.src, b.alt, b.speed, b.sound); cl.classList.add('pp-solo'); holder.appendChild(cl); } else { if (b.src) im.src = b.src; im.classList.add('pp-solo'); holder.appendChild(im); }
      var r = h('div', 'pe-row');
      btn(r, b.src ? 'Replace file' : 'Upload image / GIF / video', function () { ED.upload('image/*,video/mp4,video/webm', function (u) { b.src = u; touch(); redraw(); }); }, '');
      var ui = input(r, 'pe-in pe-small', b.src, 'or paste image / video URL', function (v) { b.src = v; if (!P.isClip(v)) im.src = v; }); ui.onchange = redraw; holder.appendChild(r);
      input(holder, 'pe-in pe-small', b.caption, 'Caption (optional)', function (v) { b.caption = v; }); input(holder, 'pe-in pe-small', b.alt, 'Alt text (describe the image)', function (v) { b.alt = v; });
    }
    if (b.type === 'gallery') {
      b.images = b.images || []; var g = h('div', 'pe-gal');
      b.images.forEach(function (src, i) {
        var f = h('div', 'pe-gitem'), im2 = h('img'); im2.src = src; f.appendChild(im2);
        var x = h('button', 'ed-tool pe-gx', '✕'); x.type = 'button'; x.onclick = function () { b.images.splice(i, 1); touch(); redraw(); }; f.appendChild(x); g.appendChild(f);
      });
      wrap.appendChild(g); var gr = h('div', 'pe-row');
      btn(gr, '+ Upload image', function () { ED.upload('image/*', function (u) { b.images.push(u); touch(); redraw(); }); }, '');
      input(gr, 'pe-in pe-small', '', 'or paste URL and press Enter', function () {}).onkeydown = function (e) { if (e.key === 'Enter' && e.target.value.trim()) { b.images.push(e.target.value.trim()); touch(); redraw(); } };
      wrap.appendChild(gr);
    }
    if (b.type === 'video') {
      var vh = sideLayout(b, wrap, redraw, 'Video');
      var vi = input(vh, 'pe-in', b.url, 'Paste a YouTube link…', function (v) { b.url = v; }); vi.onchange = redraw;
      var al = h('label', 'ed-check'), ac = h('input'); ac.type = 'checkbox'; ac.checked = !!b.autoplay; ac.onchange = function () { b.autoplay = ac.checked; touch(); redraw(); };
      al.appendChild(ac); al.appendChild(document.createTextNode(' Autoplay (muted, loops)')); vh.appendChild(al);
      var id = P.ytId(b.url); if (id) { var pv = h('div', 'pp-video pp-solo'), f = h('iframe'); f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?rel=0'; f.title = 'Video'; pv.appendChild(f); vh.appendChild(pv); }
    }
    if (b.type === 'button') {
      var br = h('div', 'pe-row'); input(br, 'pe-in pe-small', b.label, 'Button text', function (v) { b.label = v; }); input(br, 'pe-in pe-small', b.url, 'Link URL', function (v) { b.url = v; }); wrap.appendChild(br);
      var lv = P.blocks.button && P.blocks.button(b); if (lv) { wrap.appendChild(h('div', 'pe-live-label', 'Preview')); var pv2 = h('div', 'pe-live'); pv2.appendChild(lv); pv2.addEventListener('click', function (e) { e.preventDefault(); }); wrap.appendChild(pv2); }
      var br2 = h('div', 'pe-row'); btn(br2, 'Upload file (PDF/zip)', function () { ED.upload('.pdf,.zip,image/*', function (u) { b.url = u; b.download = true; touch(); redraw(); }); }, '');
      var l = h('label', 'ed-check'), cb = h('input'); cb.type = 'checkbox'; cb.checked = b.download === true; cb.onchange = function () { b.download = cb.checked; touch(); };
      l.appendChild(cb); l.appendChild(document.createTextNode(' Download link')); br2.appendChild(l); wrap.appendChild(br2);
    }
    if (b.type === 'divider') wrap.appendChild(h('hr', 'pp-hr'));
  }

  function adder(at, redraw) {
    var box = h('div', 'pe-add'), open = h('button', 'pe-plus', '+ Add block here'); open.type = 'button';
    open.onclick = function () {
      box.textContent = ''; box.classList.add('open');
      TYPES.forEach(function (t) {
        var c = h('button', 'pe-chip', t[1]); c.type = 'button';
        c.onclick = function () { var nb = { type: t[0] }; if (t[0] === 'imagetext') nb = { type: 'image', layout: 'left', text: '' }; if (t[0] === 'videotext') nb = { type: 'video', layout: 'left', text: '' }; if (t[0] === 'credits') nb = { type: 'text', box: '1', side: 'right', text: '### Team\n- Name, what they did\n- Name, what they did' }; if (t[0] === 'gallery') nb.images = []; if (t[0] === 'list') nb.items = []; blocks().splice(typeof at === 'function' ? at() : at, 0, nb); touch(); redraw(); };
        box.appendChild(c);
      });
      var x = h('button', 'pe-chip pe-chip--x', 'Cancel'); x.type = 'button'; x.onclick = redraw; box.appendChild(x);
    };
    box.appendChild(open); return box;
  }

  // a box placed beside the top is also shown there while editing, exactly where visitors get it
  function ghosts() {
    var head = root && root.querySelector('.pp-head'); if (!head) return;
    head.querySelectorAll('.pp-aside').forEach(function (a) { a.remove(); });
    blocks().forEach(function (b) {
      if (b.type !== 'text' || !b.box || !b.side) return;
      var col = head.querySelector('.pp-aside--' + b.side) || head.appendChild(h('div', 'pp-aside pp-aside--' + b.side)), g = P.blocks.text(b);
      g.classList.add('pe-ghost'); col.appendChild(g);
    });
    P.placeAsides();
    livePreview();
  }
  var pvOn = false;   // floating copy of the top boxes, so you can watch them while typing further down
  function livePreview() {
    var old = document.querySelector('.pe-live'), y = old ? old.scrollTop : 0; if (old) old.remove();
    var list = blocks().filter(function (b) { return b.type === 'text' && b.box && b.side; });
    if (!pvOn || !list.length) return;
    var win = h('aside', 'pe-live pe-live--' + list[0].side), top = h('div', 'pe-live__head'), x = h('button', 'ed-tool', '✕');
    x.type = 'button'; x.title = 'Close preview'; x.onclick = function () { setPreview(false); };
    top.appendChild(h('span', 'pe-type', 'Live preview')); top.appendChild(x); win.appendChild(top);
    list.forEach(function (b) { win.appendChild(P.blocks.text(b)); });
    document.body.appendChild(win); win.scrollTop = y;
  }
  function setPreview(on) {
    pvOn = on; livePreview();
    root.querySelectorAll('.pe-live-btn').forEach(function (b) { b.textContent = on ? 'Hide preview window' : 'Show preview window'; });
  }
  function editLead() {   // type straight into the description; it changes this page only
    var el = root.querySelector('.pp-lead'); if (!el) return;
    el.contentEditable = 'true'; el.classList.add('pe-lead'); el.setAttribute('data-ph', 'Click to write a description…'); el.title = 'Click to change the description (this page only). Clear it to use the card’s text again.';
    el.addEventListener('input', function () { card.detail.lead = el.innerText.trim(); if (!card.detail.lead || card.detail.lead === String(card.desc || '').trim()) delete card.detail.lead; touch(); });
    el.addEventListener('paste', function (e) { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
    el.addEventListener('blur', function () { if (!card.detail.lead) el.textContent = card.desc || ''; });
  }
  function refreshHead() {   // redraw only the top of the page, keeping the loaded picture
    var old = root.querySelector('.pp-head'), fresh = P.header(card), a = old.querySelector('.pp-cover'), b = fresh.querySelector('.pp-cover');
    if (a && b && a.getAttribute('src') === b.getAttribute('src')) b.replaceWith(a);
    old.replaceWith(fresh); editLead(); ghosts();
  }

  // the description box keeps the height you dragged it to, separately for each page (in this browser)
  function rememberHeight(box, key) {
    var saved = 0; try { saved = Number(localStorage.getItem(key)); } catch (e) {}
    box.className = 'pe-desc'; box.style.height = (saved > 80 ? saved : 260) + 'px';
    if (window.ResizeObserver) new ResizeObserver(function () { if (box.isConnected && box.offsetHeight) try { localStorage.setItem(key, box.offsetHeight); } catch (e) {} }).observe(box);
  }

  /* side panel: card details / page facts, with this page as the live preview */
  var side = null, sideKind = '';
  function closeSide() { if (side) side.remove(); side = null; sideKind = ''; document.body.classList.remove('pe-side'); }
  function openSide(kind) {
    closeSide(); sideKind = kind;
    side = h('div', 'ed-ov ed-ov--split'); var box = h('div', 'ed-dlg ed-dlg--split'), head = h('div', 'ed-dlg__head'), body = h('div', 'ed-dlg__body'), g = h('div', 'ed-grid');
    head.appendChild(h('strong', 'ed-dlg__title', 'Edit details'));
    var tabs = h('div', 'ed-dtabs');
    [['card', 'Card details'], ['facts', 'Page facts'], ['back', 'Back button' + (card.detail.backPos ? ' *' : '')]].forEach(function (t) {
      var b = h('button', 'ed-dtab' + (t[0] === kind ? ' on' : ''), t[1]); b.type = 'button'; b.onclick = function () { if (t[0] !== sideKind) openSide(t[0]); }; tabs.appendChild(b);
    });
    var x = h('button', 'ed-tool', '✕'); x.type = 'button'; x.title = 'Close'; x.onclick = closeSide; head.appendChild(x);
    box.appendChild(head); box.appendChild(body); body.appendChild(tabs); body.appendChild(g); side.appendChild(box); document.body.appendChild(side); document.body.classList.add('pe-side');
    function changed() { touch(); refreshHead(); }
    if (kind === 'facts') return ED.drawFacts(g, card, changed);
    if (kind === 'back') return backTab(g);
    card.modal = card.modal || {};
    function field(label, obj, key) {
      var l = h('label', 'admin-field'); l.appendChild(h('span', '', label));
      var i = h(key === 'desc' ? 'textarea' : 'input'); if (key === 'desc') rememberHeight(i, 'pe-desc-height:' + card.id); i.value = obj[key] || '';
      i.oninput = function () { obj[key] = i.value; changed(); }; l.appendChild(i); g.appendChild(l); return i;
    }
    field('Title', card, 'title'); field('Card description', card, 'desc'); field('Tag', card, 'tag'); field('Date', card, 'date');
    var pic = field('Picture (URL)', card, 'thumb'); btn(g, 'Upload picture', function () { ED.upload('image/*', function (u) { card.thumb = pic.value = u; changed(); }); }, '');
    [['role', 'Role'], ['platform', 'Platform'], ['team', 'Team size'], ['duration', 'Duration'], ['programs', 'Programs used']].forEach(function (f) { field(f[1], card.modal, f[0]); });
  }

  function backTab(g) {
    var own = !!card.detail.backPos, p = P.backPos(card);
    function full(e) { e.classList.add('ed-full'); g.appendChild(e); return e; }
    full(h('p', 'admin-hint', own ? '* This page has its own position.' : 'This position is used by every Read more page (except pages with their own).'));
    var lab = h('label', 'ed-check'), cb = h('input'); cb.type = 'checkbox'; cb.checked = own; lab.appendChild(cb); lab.appendChild(document.createTextNode(' Different on this page only')); full(lab);
    cb.onchange = function () { if (cb.checked) card.detail.backPos = { x: p.x, y: p.y }; else delete card.detail.backPos; touch(); P.placeBack(card); openSide('back'); };
    [['From the left', 'x', 12, 500], ['From the top', 'y', 0, 300]].forEach(function (s) {
      var l = h('label', 'pe-slider'), i = h('input'), out = h('span'); i.type = 'range'; i.min = s[2]; i.max = s[3]; i.value = p[s[1]]; out.textContent = i.value + 'px';
      i.oninput = function () {
        var now = P.backPos(card), next = { x: now.x, y: now.y }; next[s[1]] = Number(i.value); out.textContent = i.value + 'px';
        if (card.detail.backPos) card.detail.backPos = next; else draft.backPos = next;
        touch(); P.placeBack(card);
      };
      l.appendChild(h('span', 'pe-type', s[0])); l.appendChild(i); l.appendChild(out); full(l);
    });
    var reset = h('button', 'admin-btn admin-btn--ghost ed-small', own ? 'Reset to the global position' : 'Reset to the default'); reset.type = 'button';
    reset.onclick = function () { if (own) delete card.detail.backPos; else delete draft.backPos; touch(); P.placeBack(card); openSide('back'); }; full(reset);
  }

  // rebuild the page without the screen jumping: hold the height and put the scroll back instantly
  function draw() {
    var y = window.scrollY, tall = root.offsetHeight; root.style.minHeight = tall + 'px';
    render();
    window.scrollTo({ top: y, behavior: 'instant' });
    clearTimeout(draw.t); draw.t = setTimeout(function () { root.style.minHeight = ''; }, 700);
  }
  function render() {
    P.show(card); editLead();
    if (card.detail && card.detail.underConstruction) root.insertBefore(h('div', 'pe-banner', '🚧 Under construction mode is ON — visitors see a placeholder instead of this page. Your content below is kept.'), root.firstChild);
    var body = root.querySelector('.pp-body'); if (!body) { body = h('div', 'pp-body'); root.appendChild(body); }
    ghosts();
    body.textContent = ''; body.classList.add('pe-body');
    var redraw = draw2;
    function draw2() { draw(); }
    body.appendChild(adder(0, redraw));
    blocks().forEach(function (b) {
      var at = function () { return blocks().indexOf(b); };
      var wrap = h('section', 'pe-block'), tb = h('div', 'pe-tb');
      tb.appendChild(h('span', 'pe-type', (b.layout === 'left' || b.layout === 'right') ? (b.type === 'video' ? 'Video + text' : 'Image + text') : (TYPES.filter(function (t) { return t[0] === b.type; })[0] || [0, b.type])[1]));
      // move and delete only touch this block, so nothing else reloads or shifts around
      [['↑', 'Move up', -1], ['↓', 'Move down', 1]].forEach(function (d) {
        var x = h('button', 'ed-tool', d[0]); x.type = 'button'; x.title = d[1];
        x.onclick = function () {
          var i = at(), j = i + d[2]; if (j < 0 || j >= blocks().length) return;
          blocks().splice(j, 0, blocks().splice(i, 1)[0]); touch();
          var top = x.getBoundingClientRect().top, add = wrap.nextSibling;
          var before = d[2] < 0 ? wrap.previousSibling.previousSibling : add.nextSibling.nextSibling.nextSibling;
          body.insertBefore(wrap, before); body.insertBefore(add, before);
          wrap.querySelectorAll('video').forEach(function (v) { v.play().catch(function () {}); });
          window.scrollBy({ top: x.getBoundingClientRect().top - top, behavior: 'instant' }); x.focus({ preventScroll: true });
        };
        tb.appendChild(x);
      });
      var del = h('button', 'ed-tool', '✕'); del.type = 'button'; del.title = 'Delete block';
      del.onclick = function () {
        var i = at(); blocks().splice(i, 1); touch();
        if (!blocks().length) return redraw();
        wrap.nextSibling.remove(); wrap.remove(); toast('Block deleted. Undo brings it back.');
      };
      tb.appendChild(del);
      wrap.dataset.bi = at(); wrap.appendChild(tb); editBlock(b, wrap, redraw); body.appendChild(wrap); body.appendChild(adder(function () { return at() + 1; }, redraw));
    });
    if (!blocks().length) body.insertBefore(h('p', 'pp-text pe-empty', 'This page is empty. Use “+ Add block here” to add a heading, text, images, a YouTube video or a button.'), body.firstChild);
  }

  function save() {
    return api('/api/content', 'PUT', draft).then(function (r) { saved = clone(draft); dirty = false; if (r && r.version != null) ED.setVer(r.version); sync(); toast('Saved ✓ (version #' + ED.getVer() + ')'); return true; })
      .catch(function (e) { toast(e.status === 401 ? 'Session expired — log in again' : e.message, true); return false; });
  }
  function guard(e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } }

  window.PortfolioProjectEditor = {
    enter: function (state, apiFn) {
      if (document.body.classList.contains('is-editing-page')) return;
      api = apiFn; ED.setApi(apiFn); root = document.getElementById('project');
      P.ready.then(function () {
        if (!P.content || !P.card) { toast('This page is not saved yet. Open the card on the home page, tick “Give this card its own page”, press Save, then come back.', true); return; }
        draft = clone(P.content); saved = clone(P.content); hInit(); document.addEventListener('keydown', hKey);
        card = draft.cards.filter(function (c) { return c.id === P.card.id; })[0];
        document.body.classList.add('is-editing-page'); P.editing = true; ED.frame();
        P.globalBack = function () { return draft.backPos; };
        ED.setSite({ draft: function () { return draft; }, changed: function () { closeSide(); touch(); draw(); } });
        ED.headings = function () { return P.headings(card.detail.blocks); };
        bar = h('div', 'ed-bar'); var st = h('button', 'ed-bar__state', 'Editing page'); st.type = 'button'; st.id = 'pe-state'; st.onclick = function () { if (dirty) review(false); }; bar.appendChild(st);
        ED.setVer(P.version != null ? P.version : null); var vr = h('span', 'ed-ver'); vr.id = 'pe-ver'; bar.appendChild(vr);
        var review = function (history) {
          var mine = function () { return draft.cards.filter(function (c) { return c.id === P.card.id; })[0]; };
          ED.review({ history: history, saved: function () { return saved; }, draft: function () { return draft; }, save: save,
            reverted: function () { closeSide(); card = mine(); card.detail = card.detail || {}; dirty = ED.differs(draft, saved); clearTimeout(hT); hFlush(); sync(); draw(); } });
        };
        barSave = btn(bar, 'Save changes', function () { review(false); }, 'ed-save');
        btn(bar, 'Discard', function () { if (dirty && !confirm('Throw away all unsaved changes?')) return; closeSide(); draft = clone(saved); card = draft.cards.filter(function (c) { return c.id === P.card.id; })[0]; hInit(); dirty = false; sync(); draw(); });
        var ucb = btn(bar, '', function () { card.detail.underConstruction = !card.detail.underConstruction; touch(); ucs(); draw(); }); ucb.style.minWidth = '215px'; function ucs() { ucb.textContent = card.detail.underConstruction ? '🚧 Under construction: ON' : '🚧 Under construction: off'; } ucs();
                btn(bar, 'Edit details', function () { if (side) closeSide(); else openSide('card'); });
        btn(bar, '↶ Undo', function () { hGo(-1); }); btn(bar, '↷ Redo', function () { hGo(1); });
        var pvb; btn(bar, '👁 Preview as visitor', function () {
          closeSide(); var at = ED.place(); document.body.classList.add('ed-previewing'); P.editing = false; P.show(card); ED.goPlace(at);
          pvb = ED.previewBar(function () { var back = ED.place(); pvb.remove(); document.body.classList.remove('ed-previewing'); P.editing = true; draw(); ED.goPlace(back); }, save);
        }, '');
        btn(bar, '🕘 Changes', function () { review(true); });
        btn(bar, '📊 Page weight', ED.weight);
        btn(bar, 'Exit', leaveEdit);
        ED.tidy(bar, ['Under construction', 'Changes', 'Page weight', 'Discard']);
        document.body.appendChild(bar); window.addEventListener('beforeunload', guard); sync(); draw();
      });
    },
    exit: leaveEdit
  };
  function leaveEdit() {
    if (dirty && !confirm('You have unsaved changes. Leave edit mode?')) return;
    dirty = false; window.PortfolioAdmin.setEditing(false); location.href = location.pathname;
  }
  function go(url) {
    if (!dirty) { location.href = url; return; }
    if (confirm('Save your changes before leaving?\n\nOK = save and continue\nCancel = stay here')) save().then(function (ok) { if (ok) location.href = url; });
  }
  document.addEventListener('click', function (e) {   // "Back to …" and breadcrumbs while editing
    var a = document.body.classList.contains('is-editing-page') && !document.body.classList.contains('ed-previewing') && e.target.closest && e.target.closest('#crumbs a, .pp-foot a, .pp-btn--ghost[href^="/"]');
    if (a) { e.preventDefault(); e.stopPropagation(); go(a.getAttribute('href')); }
  }, true);
})();
