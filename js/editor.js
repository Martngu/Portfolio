/* editor.js — edit mode (M3-M5). Lazy-loaded by admin.js after login. Never shipped to visitors.
   Works on a `draft` copy of the content document; "Save" PUTs the whole document to /api/content. */
(function () {
  'use strict';
  var BUILD = '5.31';   // bump on every change so the owner can see in the edit bar that the new code is live
  var contentVer = null;
  var PF = window.Portfolio, api, draft, saved, dirty = false, bar, drawer, openId = null, tmr;

  /* ---------- tiny helpers ---------- */
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function slugify(s) { return String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); }
  function uniq(base, taken) { var id = base || 'item', n = 2; while (taken.indexOf(id) > -1) id = (base || 'item') + '-' + n++; return id; }
  function ytId(v) { var m = String(v || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : String(v || '').trim(); }
  function card(id) { return draft.cards.filter(function (c) { return c.id === id; })[0]; }
  function activeTab() { var b = document.querySelector('.tab-btn.active'); return b ? b.dataset.tab : draft.tabs[0].id; }
  function toast(msg, bad) {
    var t = h('div', 'ed-toast' + (bad ? ' ed-toast--bad' : ''), msg); document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }

  /* ---------- state changes ---------- */
  // "Unsaved" means the content really differs from what is saved. A setting that is empty or at its default counts the same as not set.
  function isDefault(o, k, v) {
    if (v === undefined || v === null || v === false || v === '') return true;
    if (typeof v === 'object') return !Object.keys(v).length;
    var side = o.layout === 'left' || o.layout === 'right';
    var d = { span: 0, size: side ? (o.type === 'video' ? 52 : 46) : 100, boxw: 320, level: 2, layout: 'below', gap: 28 };
    return d.hasOwnProperty(k) && d[k] === v;
  }
  function sameSaved(a, b, strict) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every(function (x, i) { return sameSaved(x, b[i], strict); });
    return Object.keys(Object.assign({}, a, b)).every(function (k) {
      var inA = a[k] !== undefined, inB = b[k] !== undefined;
      if (inA && inB) return sameSaved(a[k], b[k], strict || k === 'overrides');
      var o = inA ? a : b, v = o[k];
      // page text overrides: an emptied text is a real change, so only empty containers are ignored there
      if (strict || k === 'overrides') return !!v && typeof v === 'object' && Object.keys(v).every(function (j) { var x = v[j]; return x && typeof x === 'object' && !Object.keys(x).length; });
      return isDefault(o, k, v);
    });
  }
  function differs(a, b) { return !sameSaved(a, b); }
  function touch(skipRender) {
    dirty = differs(draft, saved); syncBar();
    if (dlg && openId) refreshPreview();
    histPush();
    if (skipRender) return;
    clearTimeout(tmr); tmr = setTimeout(function () { if (cardsLook() !== drawn) rerender(); }, 180);
  }
  var drawn = '';
  function cardsLook() {
    return JSON.stringify([draft.tabs, draft.heading, draft.cards.map(function (c) { var d = c.detail || {}; return [c.id, c.tab, c.style, c.title, c.desc, c.tag, c.date, c.thumb, c.thumbAlt, c.comingSoon, c.hidden, d.enabled, d.underConstruction]; })]);
  }
  function keepImages(from, to) {   // reuse already-loaded <img> elements so nothing blinks
    var old = {}; from.forEach(function (i) { old[i.getAttribute('src')] = old[i.getAttribute('src')] || []; old[i.getAttribute('src')].push(i); });
    return function () { to().forEach(function (n) { var o = (old[n.getAttribute('src')] || []).shift(); if (o) { o.alt = n.alt; n.replaceWith(o); } }); };
  }
  function rerender() {
    if (previewing) return;
    var imgs = function () { return document.querySelectorAll('.tab-panel .card__thumb-img'); }, restore = keepImages(imgs(), imgs);
    drawn = cardsLook(); PF.renderAll(draft, activeTab(), true); restore(); decorate(); window.PortfolioCards.reinit();
    var hd = document.querySelector('.composition-header__role');
    if (hd && !hd.isContentEditable) {
      hd.setAttribute('contenteditable', 'true'); hd.setAttribute('spellcheck', 'false'); hd.classList.add('pg-edit', 'pg-edit--text');
      hd.addEventListener('input', function () { draft.heading = hd.textContent; touch(); });
      hd.addEventListener('keydown', function (e) { if (e.key === 'Enter') e.preventDefault(); });
    }
    // Safety net: never leave cards stuck in their hidden "before reveal" state while editing.
    var cs = document.querySelectorAll('.card-stagger'); cs.forEach(function (c) { c.classList.add('no-transition', 'is-visible'); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { cs.forEach(function (c) { c.classList.remove('no-transition'); }); }); });
  }

  /* ---------- decorate cards while editing ---------- */
  var selId = null;
  function selectCard(id) {
    selId = id;
    document.querySelectorAll('.card.ed-selected').forEach(function (e) { e.classList.remove('ed-selected'); });
    var el = id && document.querySelector('.card[data-card-id="' + id + '"]'); if (el) el.classList.add('ed-selected');
  }
  function decorate() {
    document.querySelectorAll('.card[data-card-id]').forEach(function (el) {
      var id = el.dataset.cardId;
      el.classList.add('is-editable'); el.draggable = true; el.tabIndex = 0;
      if (id === selId) el.classList.add('ed-selected');
      var t = h('div', 'ed-tools');
      [['←', 'Move earlier', function () { move(id, -1); }],
       ['→', 'Move later', function () { move(id, 1); }],
       ['⧉', 'Duplicate', function () { dup(id); }]].forEach(function (d) {
        var b = h('button', 'ed-tool', d[0]); b.type = 'button'; b.title = d[1]; b.setAttribute('aria-label', d[1]);
        b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); d[2](); });
        t.appendChild(b);
      });
      el.appendChild(t);
      var open = h('button', 'ed-open', '✎ Open & edit this card'); open.type = 'button';
      open.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); openCardEditor(id); });
      var c1 = card(id), chs = []; if (c1 && c1.detail && c1.detail.enabled) chs.push(c1.detail.underConstruction ? '🚧 Read more: under construction' : '📄 Read more page'); if (c1 && c1.comingSoon) chs.push('◐ Blurred');
      if (chs.length) { var cd = h('div', 'ed-chips'); chs.forEach(function (t) { cd.appendChild(h('span', 'ed-chip', t)); }); el.appendChild(cd); }
      el.appendChild(open);
      var c0 = card(id), q = h('div', 'ed-quick');
      var bl = h('button', c0 && c0.comingSoon ? 'on' : '', c0 && c0.comingSoon ? '◐ Blur: ON' : '◐ Blur: off'); bl.type = 'button'; bl.title = 'Temporarily blur this card with a “Coming soon” badge';
      bl.onclick = function (e) { e.stopPropagation(); e.preventDefault(); var x = card(id); x.comingSoon = !x.comingSoon; touch(); };
      var hd = h('button', 'warn' + (c0 && c0.hidden ? ' on' : ''), c0 && c0.hidden ? '🚫 Hidden' : '👁 Visible'); hd.type = 'button'; hd.title = 'Hide this card from visitors (you still see it here)';
      hd.onclick = function (e) { e.stopPropagation(); e.preventDefault(); var x = card(id); x.hidden = !x.hidden; touch(); };
      q.appendChild(bl); q.appendChild(hd); el.appendChild(q);
      el.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; el.classList.add('ed-dragging'); });
      el.addEventListener('dragend', function () { el.classList.remove('ed-dragging'); });
      el.addEventListener('dragover', function (e) { e.preventDefault(); el.classList.add('ed-over'); });
      el.addEventListener('dragleave', function () { el.classList.remove('ed-over'); });
      el.addEventListener('drop', function (e) { e.preventDefault(); e.stopPropagation(); dropOn(e.dataTransfer.getData('text/plain'), id, null); });
    });
    document.querySelectorAll('.tab-panel').forEach(function (p) {
      var add = h('button', 'ed-add', '+ Add card'); add.type = 'button';
      add.addEventListener('click', function () { addCard(p.dataset.panel); });
      add.addEventListener('dragover', function (e) { e.preventDefault(); });
      add.addEventListener('drop', function (e) { e.preventDefault(); dropOn(e.dataTransfer.getData('text/plain'), null, p.dataset.panel); });
      p.querySelector('.card-grid').appendChild(add);
    });
    document.querySelectorAll('.tab-btn').forEach(function (b) {   // drop a card on a tab to move it there
      b.addEventListener('dragover', function (e) { e.preventDefault(); b.classList.add('ed-over'); });
      b.addEventListener('dragleave', function () { b.classList.remove('ed-over'); });
      b.addEventListener('drop', function (e) { e.preventDefault(); b.classList.remove('ed-over'); dropOn(e.dataTransfer.getData('text/plain'), null, b.dataset.tab); });
    });
    var hd = document.querySelector('.composition-header__role'); if (hd) hd.classList.add('ed-editable-text');
  }

  /* ---------- card operations ---------- */
  function dropOn(id, beforeId, tabId) {
    var c = card(id); if (!c || id === beforeId) return;
    draft.cards.splice(draft.cards.indexOf(c), 1);
    if (beforeId) { var t = card(beforeId); c.tab = t.tab; draft.cards.splice(draft.cards.indexOf(t), 0, c); }
    else { c.tab = tabId; draft.cards.push(c); }
    touch();
  }
  function move(id, dir) {
    var c = card(id), peers = draft.cards.filter(function (x) { return x.tab === c.tab; });
    var i = peers.indexOf(c), j = i + dir; if (j < 0 || j >= peers.length) return;
    var a = draft.cards.indexOf(c), b = draft.cards.indexOf(peers[j]);
    draft.cards[a] = peers[j]; draft.cards[b] = c; touch();
  }
  function blank(tab) {
    return { id: uniq('new-card', draft.cards.map(function (c) { return c.id; })), tab: tab, style: 'project', comingSoon: false,
      title: 'New card', desc: 'Short description.', tag: '', date: '', thumb: '', thumbAlt: '',
      modal: { title: '', tag: '', date: '', role: '', platform: '', team: '', duration: '', programs: '', overview: '', contributions: [] },
      youtube: '', ytSplit: true, buttons: [], detail: { enabled: false, slug: '', blocks: [] } };
  }
  function addCard(tab) { var c = blank(tab); draft.cards.push(c); touch(); openCardEditor(c.id); }
  function dup(id) {
    var c = clone(card(id)); c.id = uniq(c.id.replace(/-\d+$/, ''), draft.cards.map(function (x) { return x.id; }));
    c.title += ' (copy)'; c.detail = { enabled: false, slug: '', blocks: clone(c.detail.blocks || []) };
    draft.cards.splice(draft.cards.indexOf(card(id)) + 1, 0, c); touch();
  }
  function archiveCard(id) {   // "delete" = move to the Archive (kept 30 days)
    var c = card(id); if (!c) return;
    draft.archive = draft.archive || []; draft.archive.push({ card: clone(c), deletedAt: Date.now() });
    draft.cards.splice(draft.cards.indexOf(c), 1); if (selId === id) selId = null; closeDlg(); touch(); toast('Moved to the Archive (kept for 30 days)');
  }
  function purgeArchive() { var n = Date.now(); draft.archive = (draft.archive || []).filter(function (e) { return n - e.deletedAt < 30 * 864e5; }); }
  function openArchive() {
    purgeArchive(); var d = makeDlg(); d.titleEl.textContent = '🗄 Archive — deleted cards (kept 30 days)';
    function draw() {
      d.body.textContent = '';
      if (!draft.archive.length) d.body.appendChild(h('p', 'admin-hint', 'Nothing in the archive. Deleted cards appear here for 30 days.'));
      draft.archive.forEach(function (e, i) {
        var box = h('div', 'ed-btnbox'), left = Math.max(0, 30 - Math.floor((Date.now() - e.deletedAt) / 864e5));
        box.appendChild(h('strong', '', e.card.title || 'Untitled')); box.appendChild(h('p', 'admin-hint', 'Deleted ' + new Date(e.deletedAt).toLocaleDateString() + ' · ' + left + ' day(s) left'));
        var r = h('div', 'admin-row'), rs = h('button', 'admin-btn ed-small', 'Restore'), fx = h('button', 'admin-btn admin-btn--danger ed-small', 'Delete forever'); rs.type = fx.type = 'button';
        rs.onclick = function () {
          var cc = clone(e.card); if (draft.cards.some(function (x) { return x.id === cc.id; })) cc.id = uniq(cc.id, draft.cards.map(function (x) { return x.id; }));
          if (!draft.tabs.some(function (t) { return t.id === cc.tab; })) cc.tab = draft.tabs[0].id;
          draft.cards.push(cc); draft.archive.splice(i, 1); touch(); toast('Restored “' + (cc.title || 'card') + '”'); draw();
        };
        fx.onclick = function () { if (confirm('Delete “' + e.card.title + '” forever?')) { draft.archive.splice(i, 1); touch(); draw(); } };
        r.appendChild(rs); r.appendChild(fx); box.appendChild(r); d.body.appendChild(box);
      });
    }
    draw(); footBtns(d);
  }

  /* ---------- uploads ---------- */
  // Shrinks big photos in the browser before upload (max 2000px, ~85% quality). GIF/SVG/non-images are sent untouched.
  // Nothing is converted unless you choose it. For JPG / PNG / WebP you see the real sizes first and pick.
  function webp(img, f, max) {   // a WebP copy, no bigger than "max" on its longest side
    return new Promise(function (res) {
      var k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(function (b) {
        if (!b || b.type !== 'image/webp') return res(null);   // this browser cannot make WebP
        b.name = f.name.replace(/\.[^.]*$/, '') + '.webp'; res({ file: b, w: c.width, h: c.height });
      }, 'image/webp', 0.85);
    });
  }
  function choose(f) {   // resolves with the file to upload, or null when cancelled
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return Promise.resolve(f);
    return new Promise(function (res) {
      var img = new Image(), url = URL.createObjectURL(f);
      img.onload = function () {
        var W = img.naturalWidth, H = img.naturalHeight, big = Math.max(W, H) > 2000;
        if (f.type === 'image/webp' && !big && f.size <= 400 * 1024) { URL.revokeObjectURL(url); return res(f); }   // already small WebP: nothing to ask
        Promise.all([webp(img, f, Infinity), big ? webp(img, f, 2000) : null]).then(function (v) { URL.revokeObjectURL(url); ask(f, W, H, big, v[0], v[1], res); });
      };
      img.onerror = function () { URL.revokeObjectURL(url); res(f); };
      img.src = url;
    });
  }
  function ask(f, W, H, big, full, small, done) {
    var ov = h('div', 'ed-ov ed-choose'), box = h('div', 'ed-dlg ed-dlg--small'), head = h('div', 'ed-dlg__head'), body = h('div', 'ed-dlg__body');
    head.appendChild(h('strong', 'ed-dlg__title', 'How should this picture be uploaded?')); box.appendChild(head); box.appendChild(body); ov.appendChild(box);
    function finish(file) { ov.remove(); document.removeEventListener('keydown', key, true); done(file); }
    function key(e) { if (e.key === 'Escape') { e.stopPropagation(); finish(null); } }
    function option(title, v, file, ok, why) {
      var b = h('button', 'ed-opt'); b.type = 'button'; b.disabled = !ok;
      b.appendChild(h('strong', '', title));
      b.appendChild(h('span', '', v ? v.w + ' × ' + v.h + ' px · ' + sizeText(file.size) + (ok && file !== f && f.size > file.size ? ' · ' + Math.round(100 - file.size / f.size * 100) + '% smaller' : '') + (why ? ' · ' + why : '') : why));
      if (ok) b.onclick = function () { finish(file); }; body.appendChild(b); return b;
    }
    function variant(title, v) { if (!v) return option(title, null, f, false, 'This browser cannot make WebP'); var bigger = v.file.size >= f.size; option(title, v, v.file, true, bigger ? 'not smaller than the original' : ''); }
    body.appendChild(h('p', 'admin-hint', f.name + '. The file on your computer is not changed.'));
    var tooBig = f.size > 20 * 1048576;
    var first = option('Keep original', { w: W, h: H }, f, !tooBig, tooBig ? 'over the 20 MB limit' : 'exactly your file');
    variant(f.type === 'image/webp' ? 'Compress more, same dimensions' : 'Convert to WebP, same dimensions', full);
    if (big) variant(f.type === 'image/webp' ? 'Shrink' : 'Convert to WebP and shrink', small);
    var no = h('button', 'admin-btn admin-btn--ghost ed-small', 'Cancel upload'); no.type = 'button'; no.onclick = function () { finish(null); }; body.appendChild(no);
    document.addEventListener('keydown', key, true); document.body.appendChild(ov); if (!first.disabled) first.focus();
  }
  function upload(accept, cb) {
    var i = h('input'); i.type = 'file'; i.accept = accept;
    i.onchange = function () {
      var f = i.files[0]; if (!f) return;
      var mb = /^video\//.test(f.type) ? 50 : 20; if (f.size > mb * 1048576 && !/^image\/(jpeg|png|webp)$/.test(f.type)) return toast('That file is ' + Math.ceil(f.size / 1048576) + ' MB. The limit is ' + mb + ' MB.', true);
      choose(f).then(function (g) {
        if (!g) return;
        toast('Uploading…');
        return api('/api/upload?name=' + encodeURIComponent(g.name || f.name), 'POST', undefined, { body: g, type: g.type || 'application/octet-stream' })
          .then(function (r) { toast('Uploaded'); cb(r.url); });
      }).catch(function (e) { toast(e.message, true); });
    };
    i.click();
  }

  /* ---------- form builders (used by drawer) ---------- */
  function field(parent, label, value, onInput, o) {
    o = o || {}; var l = h('label', 'admin-field'); l.appendChild(h('span', '', label));
    var i = h(o.multiline ? 'textarea' : 'input'); if (o.multiline) i.rows = o.rows || 4; else i.type = o.type || 'text';
    i.value = value == null ? '' : value; if (o.placeholder) i.placeholder = o.placeholder;
    i.addEventListener('input', function () { onInput(i.value); });
    l.appendChild(i); parent.appendChild(l); return i;
  }
  function check(parent, label, value, onChange) {
    var l = h('label', 'ed-check'); var i = h('input'); i.type = 'checkbox'; i.checked = !!value;
    i.addEventListener('change', function () { onChange(i.checked); }); l.appendChild(i); l.appendChild(document.createTextNode(' ' + label)); parent.appendChild(l);
  }
  function select(parent, label, value, opts, onChange) {
    var l = h('label', 'admin-field'); l.appendChild(h('span', '', label)); var s = h('select');
    opts.forEach(function (o) { var op = h('option', '', o[1]); op.value = o[0]; if (o[0] === value) op.selected = true; s.appendChild(op); });
    s.addEventListener('change', function () { onChange(s.value); }); l.appendChild(s); parent.appendChild(l);
  }
  function section(parent, title, open) {
    var d = h('details', 'ed-section'); d.open = !!open; d.appendChild(h('summary', '', title)); parent.appendChild(d); return d;
  }
  function urlWithUpload(parent, label, value, accept, onSet) {
    var wrap = h('div', 'ed-urlrow'); var inp = field(wrap, label, value, onSet);
    var b = h('button', 'admin-btn admin-btn--ghost ed-small', 'Upload'); b.type = 'button';
    b.addEventListener('click', function () { upload(accept, function (u) { inp.value = u; onSet(u); }); });
    wrap.appendChild(b); parent.appendChild(wrap); return inp;
  }

  function hlBar(ta, names) {   // "Highlight selected words" button above a textarea (wraps the selection in **…**)
    var row = h('div', 'ed-hlbar'), b = h('button', 'admin-btn admin-btn--ghost ed-small', '✨ Highlight selected words'); b.type = 'button';
    b.onmousedown = function (e) { e.preventDefault(); };
    b.onclick = function () {
      var a = ta.selectionStart, z = ta.selectionEnd; if (a === z) return toast('First select some words in the box', true);
      ta.value = ta.value.slice(0, a) + '**' + ta.value.slice(a, z) + '**' + ta.value.slice(z); ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); ta.setSelectionRange(a, z + 4);
    };
    row.appendChild(b); row.appendChild(linkButton(ta, row)); row.appendChild(h('span', '', 'or type **word**')); ta.parentNode.insertBefore(row, ta);
    return showGreen(ta, names);
  }
  function linkButton(ta, row) {   // turns the selected words into [words](address); click inside a link to change or remove it
    var b = h('button', 'admin-btn admin-btn--ghost ed-small', '🔗 Add link'); b.type = 'button';
    b.onmousedown = function (e) { e.preventDefault(); };
    b.onclick = function () {
      var old = row.querySelector('.ed-linkbox'); if (old) return old.remove();
      var a = ta.selectionStart, z = ta.selectionEnd, v = ta.value, found = null, m, re = /\[([^\[\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)( same)?\)/g;
      while ((m = re.exec(v))) if (a >= m.index && z <= m.index + m[0].length) { found = m; a = m.index; z = a + m[0].length; break; }
      while (!found && z > a && /\s/.test(v[z - 1])) z--;
      var words = found ? found[1] : v.slice(a, z);
      if (!words) return toast('First select the words that should become a link', true);
      if (/[\[\]\n]/.test(words)) return toast('Select words on one line, without [ ] brackets', true);
      var box = h('div', 'ed-linkbox'), url = h('input'), lab = h('label'), tab = h('input'), ok = h('button', 'admin-btn ed-small', found ? 'Update link' : 'Add link');
      url.type = 'text'; url.placeholder = 'Paste the address (https://…)'; url.value = found ? found[2] : ''; url.setAttribute('aria-label', 'Link address');
      tab.type = 'checkbox'; tab.checked = !(found && found[3]); lab.appendChild(tab); lab.appendChild(h('span', '', 'Open in a new tab'));
      var heads = window.PortfolioEditor.headings ? window.PortfolioEditor.headings() : [], jump = null;
      if (heads.length) {
        jump = h('select', 'pe-style'); jump.setAttribute('aria-label', 'Link to a heading on this page');
        var first = h('option', '', '…or jump to a heading on this page'); first.value = ''; jump.appendChild(first);
        heads.forEach(function (x) { var o = h('option', '', x.text); o.value = '#' + x.id; jump.appendChild(o); });
        jump.onchange = function () { if (jump.value) { url.value = jump.value; tab.checked = false; } };
        var match = heads.filter(function (x) { return x.text.toLowerCase().indexOf(words.trim().toLowerCase()) >= 0; })[0];
        if (!found && match && words.trim().length > 3) { url.value = jump.value = '#' + match.id; tab.checked = false; }
      }
      function put(text) { ta.focus(); ta.setRangeText(text, a, z, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); box.remove(); }
      function add() {
        var u = url.value.trim().replace(/ /g, '%20');
        if (!u) return toast('Paste an address first', true);
        if (u.charAt(0) === '#') tab.checked = false;
        if (/^[a-z][\w+.-]*:/i.test(u) && !/^(https?:\/\/|mailto:)/i.test(u)) return toast('That kind of address is not allowed', true);
        put('[' + words + '](' + u + (tab.checked ? '' : ' same') + ')');
      }
      ok.type = 'button'; ok.onclick = add; url.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); add(); } };
      box.appendChild(url); if (jump) box.appendChild(jump); box.appendChild(lab); box.appendChild(ok);
      if (found) { var rm = h('button', 'admin-btn admin-btn--ghost ed-small', 'Remove link'); rm.type = 'button'; rm.onclick = function () { put(words); }; box.appendChild(rm); }
      row.appendChild(box); url.focus();
    };
    return b;
  }
  function showGreen(ta, names) {   // a textarea cannot colour words, so a copy of the text is drawn exactly behind it
    var wrap = h('div', 'ed-hlwrap'), back = h('div', 'ed-hlback'); back.setAttribute('aria-hidden', 'true');
    ta.parentNode.insertBefore(wrap, ta); wrap.appendChild(back); wrap.appendChild(ta);
    function paint() {
      var parts = ['\\[[^\\[\\]\\n]+\\]\\([^\\s]+?(?: same)?\\)', '\\*\\*[^*\\n]+\\*\\*'].concat((names ? names() : []).filter(Boolean).map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }));
      back.textContent = '';
      String(ta.value).split(new RegExp('(' + parts.concat(['^#{1,4} [^\\n]*']).join('|') + ')', 'gim')).forEach(function (seg, i) { if (seg) back.appendChild(i % 2 ? h('mark', '', seg) : document.createTextNode(seg)); });
      back.appendChild(document.createTextNode('\n '));
      back.scrollTop = ta.scrollTop;
    }
    function fit() {
      if (!ta.isConnected) return;
      var c = getComputedStyle(ta);
      if (!wrap.classList.contains('on')) {
        ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'textAlign', 'textTransform', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth'].forEach(function (p) { back.style[p] = c[p]; });
        back.style.color = c.color; ta.style.caretColor = c.color; wrap.classList.add('on');
      }
      back.style.left = ta.offsetLeft + 'px'; back.style.top = ta.offsetTop + 'px'; back.style.height = ta.offsetHeight + 'px';
      back.style.width = (ta.clientWidth + parseFloat(c.borderLeftWidth) + parseFloat(c.borderRightWidth)) + 'px';
      paint();
    }
    ta.addEventListener('input', fit); ta.addEventListener('scroll', function () { back.scrollTop = ta.scrollTop; });
    if (window.ResizeObserver) new ResizeObserver(fit).observe(ta);
    requestAnimationFrame(fit);
    return fit;
  }
  function frame() { if (document.querySelector('.ed-frame')) return; var f = h('div', 'ed-frame'); f.appendChild(h('span', 'ed-frame__tag', '✎ EDIT MODE')); document.body.appendChild(f); }
  function previewBar(onBack, onSave) {
    var pb = h('div', 'ed-prevbar'); pb.appendChild(h('span', '', '👁 Previewing as a visitor — nothing is saved yet'));
    var b1 = h('button', 'admin-btn admin-btn--ghost ed-small', '← Back to editing'), b2 = h('button', 'admin-btn ed-small', 'Save changes'); b1.type = b2.type = 'button'; b1.onclick = onBack; b2.onclick = onSave;
    pb.appendChild(b1); pb.appendChild(b2); document.body.appendChild(pb); return pb;
  }
  function reveal() { var cs = document.querySelectorAll('.card-stagger'); cs.forEach(function (c) { c.classList.add('no-transition', 'is-visible'); }); requestAnimationFrame(function () { requestAnimationFrame(function () { cs.forEach(function (c) { c.classList.remove('no-transition'); }); }); }); }
  var pvBar = null;
  // "where am I": the block at the top of the screen, so switching preview/edit keeps you there
  function place() {
    var out = { y: window.scrollY };
    [].some.call(document.querySelectorAll('#project [data-bi]'), function (e) {
      var r = e.getBoundingClientRect(); if (r.bottom <= 100 || e.closest('.pp-aside')) return false;
      if (window.scrollY > 150) { out.bi = e.dataset.bi; out.f = (100 - r.top) / (r.height || 1); } return true;
    });
    return out;
  }
  function goPlace(p) {
    var moved = false, stop = function () { moved = true; };
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (t) { window.addEventListener(t, stop, { once: true, capture: true, passive: true }); });
    function go() {
      if (moved) return;
      var e = p.bi != null && document.querySelector('#project [data-bi="' + p.bi + '"]'), y = p.y;
      if (e) { var r = e.getBoundingClientRect(); y = window.scrollY + r.top + p.f * r.height - 100; }
      window.scrollTo({ top: y, behavior: 'instant' });
    }
    go(); [80, 300, 800].forEach(function (ms) { setTimeout(go, ms); });   // again once pictures and text boxes have their size
  }
  function setPreview(on) {
    var at = place(); previewing = on; document.body.classList.toggle('ed-previewing', on);
    if (window.PortfolioPageEdit && window.PortfolioPageEdit.pause) window.PortfolioPageEdit.pause(on);
    if (on) { closeDlg(); PF.renderAll(draft, activeTab(), false); window.PortfolioCards.reinit(); reveal(); pvBar = previewBar(function () { setPreview(false); }, save); }
    else { if (pvBar) pvBar.remove(); rerender(); }
    goPlace(at);
  }

  /* ---------- undo / redo (Ctrl+Z / Ctrl+Y) ---------- */
  var hist = [], hi = 0, hT = null;
  function histInit() { hist = [JSON.stringify(draft)]; hi = 0; }
  function histFlush() { if (hT) { clearTimeout(hT); hT = null; } if (!draft) return; var j = JSON.stringify(draft); if (j === hist[hi]) return; hist = hist.slice(0, hi + 1); hist.push(j); if (hist.length > 80) hist.shift(); hi = hist.length - 1; }
  function histPush() { clearTimeout(hT); hT = setTimeout(histFlush, 450); }
  function histGo(d) {
    histFlush(); var n = hi + d; if (n < 0 || n >= hist.length) return toast(d < 0 ? 'Nothing to undo' : 'Nothing to redo');
    hi = n; draft = JSON.parse(hist[hi]); dirty = differs(draft, saved); closeDlg();
    if (window.PortfolioPageEdit) window.PortfolioPageEdit.attach(draft, touch); rerender(); syncBar(); toast(d < 0 ? '↶ Undone (Ctrl+Y to redo)' : '↷ Redone');
  }
  function undoKey(e) {
    if (previewing || !(e.ctrlKey || e.metaKey)) return; var t = e.target, k = e.key.toLowerCase();
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;   // inside a text box the browser's own undo works
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); histGo(-1); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); histGo(1); }
  }

  /* ---------- "Changes" review: what is different from the last save ---------- */
  var NAMES = { title: 'Title', desc: 'Short description', tag: 'Tag', date: 'Date', thumb: 'Card picture', thumbAlt: 'Picture alt text', comingSoon: 'Blur / coming soon', hidden: 'Hidden', youtube: 'Video', youtubeSoon: 'Video coming soon', buttons: 'Buttons', tab: 'Tab', facts: 'Page facts', media: 'Popup shows', popupImage: 'Popup picture', style: 'Style',
    lead: 'description', backPos: 'back button position', modal: 'Popup', detail: 'Read more', enabled: 'page on', slug: 'page address', blocks: 'page content', underConstruction: 'under construction', role: 'role', platform: 'platform', team: 'team size', duration: 'duration', programs: 'programs', overview: 'overview', contributions: 'contributions' };
  function show_(v) {
    if (v === true) return 'on'; if (v === false || v == null || v === '') return '—';
    if (Array.isArray(v)) return v.map(function (x) { return typeof x === 'string' ? x : [x.type, x.label || x.value, x.text, (x.items || []).join(', '), x.url || x.src, x.layout, x.soon ? 'coming soon' : '', x.size ? 'size ' + x.size + '%' : '', x.corners ? x.corners + ' corners' : '', x.gap != null ? 'gap ' + x.gap + 'px' : '', x.valign ? 'text ' + x.valign : '', x.span ? 'row width ' + x.span + '%' : '', x.wide ? 'extra wide' : '', x.autoplay ? 'autoplay' : '', x.speed ? 'speed ' + x.speed + '×' : '', x.hide ? 'hidden' : ''].filter(Boolean).join(' · '); }).join('\n') || '—';
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
  }
  function same(a, b) { var n = function (v) { return JSON.stringify(v == null || v === false || v === '' || (Array.isArray(v) && !v.length) ? null : v); }; return n(a) === n(b); }
  function listChanges(a, b) {   // a = saved, b = draft. Each entry can undo itself.
    var out = [], byId = function (d) { var m = {}; d.cards.forEach(function (c) { m[c.id] = c; }); return m; }, A = byId(a), B = byId(b);
    function add(where, what, before, after, undo) { out.push({ where: where, what: what, before: before, after: after, undo: undo }); }
    function fields(where, o, n, prefix) {
      Object.keys(Object.assign({}, o, n)).forEach(function (k) {
        var x = o[k], y = n[k]; if (same(x, y)) return;
        if (k === 'blocks' && prefix) return blockChanges(out, where, n, x || [], y || []);
        if (!prefix && (k === 'modal' || k === 'detail')) { n[k] = y || {}; return fields(where, x || {}, n[k], NAMES[k] + ': '); }
        add(where, prefix + (NAMES[k] || k), show_(x), show_(y), function () { if (x === undefined) delete n[k]; else n[k] = clone(x); });
      });
    }
    b.cards.forEach(function (c) {
      var where = c.title || 'Untitled card';
      if (!A[c.id]) add(where, 'New card', '—', where, function () { b.cards.splice(b.cards.indexOf(c), 1); });
      else fields(where, A[c.id], c, '');
    });
    a.cards.forEach(function (c, i) {
      if (!B[c.id]) add(c.title || 'Untitled card', 'Card deleted', c.title || '', '—', function () {
        b.cards.splice(i, 0, clone(c)); b.archive = (b.archive || []).filter(function (e) { return e.card.id !== c.id; }); });
    });
    var order = function (d, other) { return d.cards.filter(function (c) { return other[c.id]; }).map(function (c) { return c.id; }); };
    var oa = order(a, B), ob = order(b, A);
    if (oa.join() !== ob.join()) add('Home page', 'Card order', oa.map(function (i) { return A[i].title; }).join('\n'), ob.map(function (i) { return B[i].title; }).join('\n'), function () {
      var m = byId(b), sorted = a.cards.filter(function (c) { return m[c.id]; }).map(function (c) { return m[c.id]; });
      b.cards = sorted.concat(b.cards.filter(function (c) { return !A[c.id]; })); });
    var labels = function (t) { return (t || []).map(function (x) { return x.label; }).join('\n'); };
    if (!same(a.tabs, b.tabs)) add('Home page', 'Tabs', labels(a.tabs), labels(b.tabs), null);
    if (!same(a.backPos, b.backPos)) add('All Read more pages', 'Back button position', show_(a.backPos), show_(b.backPos), function () { if (a.backPos) b.backPos = clone(a.backPos); else delete b.backPos; });
    if (!same(a.heading, b.heading)) add('Home page', 'Heading above the tabs', show_(a.heading), show_(b.heading), function () { b.heading = a.heading; });
    var po = a.overrides || {}, pn = b.overrides || {};
    Object.keys(Object.assign({}, po, pn)).forEach(function (page) {
      var x = po[page] || {}, y = pn[page] || {};
      Object.keys(y).forEach(function (k) {
        if (same(x[k], y[k])) return;
        var txt = function (v) { return v ? [v.t, v.href, v.src, v.alt].filter(Boolean).join('\n') : '(original)'; };
        add(page === 'index' ? 'Home page' : page.charAt(0).toUpperCase() + page.slice(1) + ' page', 'Text / image / link', txt(x[k]), txt(y[k]), null);
      });
    });
    return out;
  }
  // ---- page content: compare block by block and paragraph by paragraph, so each edit can be kept or undone on its own ----
  var BLOCK_NAMES = { heading: 'Heading', text: 'Text', image: 'Image / video', gallery: 'Gallery', video: 'YouTube', button: 'Button', list: 'List', quote: 'Quote', divider: 'Divider' };
  var KEY_NAMES = { text: 'text', src: 'file', size: 'size', span: 'row width', gap: 'gap to text', corners: 'corners', valign: 'text position', speed: 'speed', layout: 'layout', caption: 'caption', alt: 'alt text', sound: 'sound button', box: 'box', side: 'box place', boxw: 'box width', level: 'heading size', items: 'bullets', images: 'pictures', url: 'link', label: 'button text', autoplay: 'autoplay', cite: 'who said it', download: 'download' };
  function words(t) { return String(t || '').toLowerCase().split(/\W+/).filter(Boolean); }
  function likeness(a, b) {
    if (a.type !== b.type) return 0;
    if (JSON.stringify(a) === JSON.stringify(b)) return 100;
    var score = 0;
    if ((a.src && a.src === b.src) || (a.url && a.url === b.url)) score += 10;
    var x = words(a.text), y = words(b.text);
    if (x.length && y.length) { var has = {}; x.forEach(function (w) { has[w] = 1; }); score += 8 * y.filter(function (w) { return has[w]; }).length / Math.max(x.length, y.length); }
    return score;
  }
  function paras(t) { return String(t || '').split(/\n\s*\n/).filter(function (p) { return p.trim(); }); }
  function hunks(a, b) {   // [{same:'…'}] or [{old:[…], new:[…]}]
    var n = a.length, m = b.length, L = [], i, j, out = [], cur = null;
    for (i = n; i >= 0; i--) { L[i] = []; for (j = m; j >= 0; j--) L[i][j] = i === n || j === m ? 0 : a[i].trim() === b[j].trim() ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]); }
    i = j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[i].trim() === b[j].trim()) { out.push({ same: b[j] }); cur = null; i++; j++; continue; }
      if (!cur) out.push(cur = { old: [], 'new': [] });
      if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) cur.old.push(a[i++]); else cur['new'].push(b[j++]);
    }
    // same number of paragraphs before and after = one choice per paragraph
    return out.reduce(function (all, x) {
      if (x.same == null && x.old.length === x['new'].length) return all.concat(x.old.map(function (o, k) { return { old: [o], 'new': [x['new'][k]] }; }));
      return all.concat([x]);
    }, []);
  }
  function blockLabel(b) { var t = (b.text || b.label || b.caption || b.src || b.url || (b.items || [])[0] || '').split('\n')[0].replace(/^#+\s*/, ''); return (BLOCK_NAMES[b.type] || b.type) + (t ? ' “' + t.replace(/^.*\//, '').slice(0, 40) + '”' : ''); }
  function blockChanges(out, where, detail, A, B) {
    var pairs = [], usedA = {}, mate = [];
    A.forEach(function (a, i) { B.forEach(function (b, j) { var s = likeness(a, b); if (s === 0 && a.type === b.type && i === j) s = 0.5; if (s > 0) pairs.push([s - Math.abs(i - j) / 1000, i, j]); }); });
    pairs.sort(function (x, y) { return y[0] - x[0]; }).forEach(function (p) { if (!usedA[p[1]] && mate[p[2]] == null) { usedA[p[1]] = 1; mate[p[2]] = p[1]; } });
    var ops = B.map(function (b, j) { return { n: b, i: mate[j] != null ? mate[j] : null, o: mate[j] != null ? A[mate[j]] : null, picks: {} }; });
    A.forEach(function (a, i) {   // removed blocks go back after the block that used to be before them
      if (usedA[i]) return; var at = 0; ops.forEach(function (op, k) { if (op.i != null && op.i < i) at = k + 1; });
      ops.splice(at, 0, { o: a, i: i, n: null, picks: {} });
    });
    var moved = false, last = -1; ops.forEach(function (op) { if (op.o && op.n) { if (op.i < last) moved = true; last = op.i; } });
    var group = { entries: [] };
    function add(what, before, after) { var e = { where: where, what: what, before: before, after: after, group: group }; group.entries.push(e); out.push(e); return e; }
    var order = moved && add('Block order', A.map(blockLabel).join('\n'), B.map(blockLabel).join('\n'));
    ops.forEach(function (op) {
      if (!op.o) { op.whole = add('Added: ' + blockLabel(op.n), '—', show_([op.n])); return; }
      if (!op.n) { op.whole = add('Removed: ' + blockLabel(op.o), show_([op.o]), '—'); return; }
      Object.keys(Object.assign({}, op.o, op.n)).forEach(function (k) {
        if (same(op.o[k], op.n[k])) return;
        var name = blockLabel(op.n) + ' — ' + (KEY_NAMES[k] || k);
        if (k !== 'text') { op.picks[k] = add(name, show_(op.o[k]), show_(op.n[k])); return; }
        op.hunks = hunks(paras(op.o.text), paras(op.n.text));
        op.hunks.forEach(function (x) { if (!x.same) x.entry = add(name, x.old.join('\n\n') || '—', x['new'].join('\n\n') || '—'); });
        if (!op.hunks.some(function (x) { return x.entry; })) delete op.hunks;
      });
    });
    group.rebuild = function () {
      var old = function (e) { return e && e.pick === 'old'; };
      var list = ops.filter(function (op) { return !(op.whole && (op.o ? !old(op.whole) : old(op.whole))); });
      if (old(order)) list.sort(function (x, y) { return (x.i == null ? 1e6 : x.i) - (y.i == null ? 1e6 : y.i); });
      detail.blocks = list.map(function (op) {
        if (!op.n) return clone(op.o);
        var r = clone(op.n);
        Object.keys(op.picks).forEach(function (k) { if (old(op.picks[k])) { if (op.o[k] === undefined) delete r[k]; else r[k] = clone(op.o[k]); } });
        if (op.hunks && op.hunks.some(function (x) { return old(x.entry); })) r.text = op.hunks.reduce(function (all, x) { return all.concat(x.same != null ? [x.same] : old(x.entry) ? x.old : x['new']); }, []).join('\n\n');
        return r;
      });
    };
  }
  function diffText(el, text, other) {   // marks the part that actually differs
    var s = 0, e = 0, max = Math.min(text.length, other.length);
    while (s < max && text[s] === other[s]) s++;
    while (e < max - s && text[text.length - 1 - e] === other[other.length - 1 - e]) e++;
    while (s && /\S/.test(text[s - 1])) s--; while (e && /\S/.test(text[text.length - e])) e--;
    el.appendChild(document.createTextNode(text.slice(0, s)));
    el.appendChild(h('mark', '', text.slice(s, text.length - e))); el.appendChild(document.createTextNode(text.slice(text.length - e)));
    return el;
  }
  function history_(body, open) {
    var d = h('details', 'ed-hist'), list = h('div'); d.open = !!open; d.appendChild(h('summary', '', '🕘 Earlier saves')); d.appendChild(list); body.appendChild(d);
    list.appendChild(h('p', 'admin-hint', 'Loading…'));
    api('/api/changelog').then(function (r) {
      list.textContent = '';
      (r.entries || []).forEach(function (x) { var it = h('div', 'ed-diff'); it.appendChild(h('strong', '', '#' + x.id + ' · ' + new Date(x.created_at * 1000).toLocaleString())); it.appendChild(h('div', 'ed-diff__line', x.summary)); list.appendChild(it); });
      if (!list.children.length) list.appendChild(h('p', 'admin-hint', 'Nothing saved yet.'));
      var a = h('a', 'admin-btn admin-btn--ghost ed-small', 'Restore an older version…'); a.href = '/changelog'; a.target = '_blank'; list.appendChild(a);
    }).catch(function (e) { list.textContent = ''; list.appendChild(h('p', 'admin-hint', 'Could not load the history: ' + e.message)); });
  }
  function review(o) {   // o = { saved(), draft(), save(), reverted(), history: open the list of earlier saves }
    if (document.querySelector('.ed-review')) return;
    var ov = h('div', 'ed-ov ed-review'), box = h('div', 'ed-dlg'), head = h('div', 'ed-dlg__head'), body = h('div', 'ed-dlg__body'), foot = h('div', 'ed-dlg__foot');
    var title = h('strong', 'ed-dlg__title'); head.appendChild(title); box.appendChild(head); box.appendChild(body); box.appendChild(foot); ov.appendChild(box);
    var ok = h('button', 'admin-btn ed-small', 'Save these changes'), use = h('button', 'admin-btn admin-btn--ghost ed-small', 'Apply choices, don’t save yet'), no = h('button', 'admin-btn admin-btn--ghost ed-small', 'Keep editing'); ok.type = use.type = no.type = 'button';
    var list = listChanges(o.saved(), o.draft());
    function close() { ov.remove(); document.removeEventListener('keydown', key, true); }
    function key(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    function apply() {   // put back the "previous" version of everything you picked
      var picked = list.filter(function (c) { return c.pick === 'old'; }); if (!picked.length) return;
      var groups = [];
      picked.forEach(function (c) { if (c.group && groups.indexOf(c.group) < 0) groups.push(c.group); });
      groups.forEach(function (g) { g.rebuild(); });
      picked.forEach(function (c) { if (c.undo) c.undo(); });
      o.reverted();
    }
    ok.onclick = function () { apply(); close(); o.save(); }; use.onclick = function () { apply(); close(); }; no.onclick = close;
    foot.appendChild(h('span', 'ed-spacer')); foot.appendChild(ok); foot.appendChild(use); foot.appendChild(no);
    document.addEventListener('keydown', key, true);
    title.textContent = list.length ? list.length + ' unsaved change' + (list.length > 1 ? 's' : '') : 'No unsaved changes';
    ok.disabled = !list.length; use.hidden = true;
    if (list.length && o.reverted) body.appendChild(h('p', 'admin-hint', 'Click a side to choose which version to keep. Your current version is selected.'));
    var last = '';
    list.forEach(function (c) {
      if (c.where !== last) body.appendChild(h('h3', 'ed-diff__where', last = c.where));
      var item = h('div', 'ed-diff'); item.appendChild(h('div', 'ed-diff__top', c.what));
      var cols = h('div', 'ed-diff__cols'), can = o.reverted && (c.group || c.undo), sides = [];
      [['old', 'Previous (saved)', c.before, c.after], ['new', 'Current (your edit)', c.after, c.before]].forEach(function (s) {
        var col = h(can ? 'button' : 'div', 'ed-diff__col' + (s[0] === 'new' ? ' on' : '')); if (can) { col.type = 'button'; col.setAttribute('aria-pressed', String(s[0] === 'new')); }
        col.appendChild(h('span', 'ed-diff__lab', s[1])); col.appendChild(diffText(h('span', 'ed-diff__line ed-diff__' + s[0]), s[2], s[3]));
        if (can) col.onclick = function () {
          if (String(window.getSelection())) return;
          c.pick = s[0]; sides.forEach(function (x) { x.classList.toggle('on', x === col); x.setAttribute('aria-pressed', String(x === col)); });
          use.hidden = !list.some(function (x) { return x.pick === 'old'; });
        };
        sides.push(col); cols.appendChild(col);
      });
      item.appendChild(cols); body.appendChild(item);
    });
    history_(body, o.history);
    document.body.appendChild(ov);
  }
  function reviewHome(history) {
    review({ history: history === true, saved: function () { return saved; }, draft: function () { return draft; }, save: save,
      reverted: function () { dirty = differs(draft, saved); histPush(); closeDlg(); rerender(); syncBar(); } });
  }

  /* ---------- big centered editor dialogs ---------- */
  var dlg = null, dlgSave = null;
  var cardEd = null, pvT, stageEl = null, previewing = false, showFull = false;
  function closeDlg() {
    if (dlg) { dlg.remove(); dlg = null; dlgSave = null; document.removeEventListener('keydown', dlgKey); }
    if (document.body.classList.contains('ed-split')) { document.body.classList.remove('ed-split'); if (window.PortfolioCards) window.PortfolioCards.closeModal(); }
    if (stageEl) { stageEl.remove(); stageEl = null; }
    openId = null; cardEd = null;
  }
  // Live preview = the REAL visitor popup, refreshed from the draft while you type.
  function refreshPreview() {
    clearTimeout(pvT);
    pvT = setTimeout(function () {
      var c = openId && card(openId); if (!c || !dlg) return;
      if (cardEd) cardEd.mode();
    }, 220);
  }
  var PV_MAP = { 'modal-title': ['popup', 'Popup title'], 'modal-tag': ['popup', 'Popup tag'], 'modal-date': ['popup', 'Date'], 'modal-role': ['popup', 'Role'],
    'modal-platform': ['popup', 'Platform'], 'modal-team': ['popup', 'Team size'], 'modal-duration': ['popup', 'Duration'], 'modal-programs': ['popup', 'Programs used'],
    'modal-overview': ['popup', 'Overview'], 'modal-contributions': ['popup', 'Contributions'], 'modal-video-wrap': ['media', 'YouTube'] };
  function previewClick(e) {   // click something in the popup preview -> jump to its field
    if (!cardEd) return; var t = e.target.closest && e.target.closest('#modal-box [id]'); if (!t) return;
    var m = PV_MAP[t.id] || PV_MAP[(t.closest('[id^=modal-]') || {}).id]; if (m) cardEd.go(m[0], m[1]);
  }
  function dlgKey(e) { if (e.key === 'Escape') closeDlg(); }
  function makeDlg(split) {
    closeDlg();
    var ov = h('div', 'ed-ov'), box = h('div', 'ed-dlg'), head = h('div', 'ed-dlg__head'), body = h('div', 'ed-dlg__body'), foot = h('div', 'ed-dlg__foot');
    var titleEl = h('strong', 'ed-dlg__title'), nav = h('div', 'ed-dlg__nav'), x = h('button', 'ed-tool', '✕'); x.type = 'button'; x.title = 'Close'; x.onclick = closeDlg;
    head.appendChild(titleEl); head.appendChild(nav); head.appendChild(x);
    box.appendChild(head); box.appendChild(body); box.appendChild(foot); ov.appendChild(box);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) closeDlg(); });
    if (split) { ov.classList.add('ed-ov--split'); box.classList.add('ed-dlg--split'); document.body.classList.add('ed-split'); }
    document.addEventListener('keydown', dlgKey); document.body.appendChild(ov); dlg = ov;
    return { head: head, titleEl: titleEl, nav: nav, body: body, foot: foot, box: box };
  }
  function footBtns(d, extra) {
    if (extra) extra(d.foot);
    d.foot.appendChild(h('span', 'ed-spacer'));
    var s = h('button', 'admin-btn ed-small ed-save', 'Save changes'); s.type = 'button'; s.onclick = function () { reviewHome(); }; d.foot.appendChild(s); dlgSave = s; syncBar();
    var done = h('button', 'admin-btn admin-btn--ghost ed-small', 'Done'); done.type = 'button'; done.onclick = closeDlg; d.foot.appendChild(done);
  }
  function grid(parent) { var g = h('div', 'ed-grid'); parent.appendChild(g); return g; }
  function full(el) { el.classList.add('ed-full'); return el; }

  // "Page facts": the small labels at the top of the Read more page
  var FACTS = [['tag', 'Tag'], ['role', 'Role'], ['platform', 'Platform'], ['duration', 'Duration'], ['programs', 'Programs used'], ['date', 'Date']];
  function drawFacts(g, c, touch) {
    var m = c.modal || {};
    var source = { tag: c.tag, role: m.role, platform: m.platform, duration: m.duration, programs: m.programs,
      date: String(c.date || m.date || '').replace(/[\[\]]/g, '').replace(/^Date:\s*/i, '') };
    var list = clone(c.facts || []);
    FACTS.forEach(function (f) { if (!list.some(function (x) { return x.key === f[0]; })) list.push({ key: f[0] }); });
    g.appendChild(full(h('p', 'admin-hint', 'Labels at the top of the Read more page. Grey text = taken from the card; type to replace it on that page only.')));
    var preview = full(h('div', 'pp-meta')), rows = full(h('div', 'ed-buttons')); g.appendChild(preview); g.appendChild(rows);
    function show() {
      preview.textContent = '';
      list.forEach(function (x) { var v = String(x.value || source[x.key] || '').trim(); if (v && !x.hide) preview.appendChild(h('span', 'pp-chip', x.label ? x.label + ': ' + v : v)); });
    }
    function save() {
      var plain = list.every(function (x, i) { return !x.value && !x.label && !x.hide && FACTS[i] && x.key === FACTS[i][0]; });
      if (plain) delete c.facts; else c.facts = clone(list);
      touch(); show();
    }
    function draw() {
      rows.textContent = '';
      list.forEach(function (x, i) {
        var box = h('div', 'ed-fact' + (x.hide ? ' off' : '')), known = FACTS.filter(function (f) { return f[0] === x.key; })[0];
        var top = h('div', 'ed-fact__top'); box.appendChild(top);
        check(top, known ? known[1] : 'Your own label', !x.hide, function (v) { x.hide = !v; box.classList.toggle('off', !v); save(); });
        [['↑', -1, 'Move up'], ['↓', 1, 'Move down']].forEach(function (d) { var b = h('button', 'ed-tool', d[0]); b.type = 'button'; b.title = d[2];
          b.onclick = function () { var j = i + d[1]; if (j < 0 || j >= list.length) return; list.splice(j, 0, list.splice(i, 1)[0]); save(); draw(); }; top.appendChild(b); });
        if (!known) { var rm = h('button', 'ed-tool', '✕'); rm.type = 'button'; rm.title = 'Remove'; rm.onclick = function () { list.splice(i, 1); save(); draw(); }; top.appendChild(rm); }
        var io = h('div', 'ed-fact__in'); box.appendChild(io);
        function box2(value, ph, label, set) { var n = h('input'); n.type = 'text'; n.value = value || ''; n.placeholder = ph; n.setAttribute('aria-label', label); n.oninput = function () { set(n.value); save(); }; io.appendChild(n); }
        box2(x.label, 'Prefix (optional)', 'Label in front', function (v) { x.label = v; });
        box2(x.value, source[x.key] || 'Text to show', 'Wording', function (v) { x.value = v; });
        rows.appendChild(box);
      });
      var add = h('button', 'admin-btn ed-small', '+ Add label'); add.type = 'button';
      add.onclick = function () { list.push({ key: '' }); save(); draw(); }; rows.appendChild(add);
    }
    draw(); show();
  }

  // Older cards had one YouTube field driving both the video and the button: give them a real button of their own.
  function splitYouTube(doc) {
    (doc.cards || []).forEach(function (c) {
      if (c.ytSplit) return;
      c.buttons = c.buttons || [];
      var isYt = function (b) { return b.type === 'youtube' || /youtu\.?be/i.test(b.url || ''); };
      var own = c.buttons.filter(isYt)[0];
      if (own) own.type = 'youtube';
      else if (c.youtube) c.buttons.unshift({ type: 'youtube', label: 'Watch on YouTube', url: 'https://www.youtube.com/watch?v=' + c.youtube, soon: !!c.youtubeSoon });
      c.ytSplit = true;
    });
    return doc;
  }

  var lastCardTab = 'card';
  /* ---------- "Page weight": what this page downloads, biggest first (only in edit mode) ---------- */
  var gone = {};   // files you replaced: no longer part of the page
  function sizeText(n) { return n == null ? '?' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function kindOf(u) { return /\.(mp4|webm)(\?|$)/i.test(u) ? 'video' : /\.(png|jpe?g|gif|webp|svg|avif|ico)(\?|$)/i.test(u) ? 'image' : /\.js(\?|$)/i.test(u) ? 'script' : /\.css(\?|$)/i.test(u) ? 'style' : /\.(woff2?|ttf)(\?|$)/i.test(u) || /fonts\./.test(u) ? 'font' : 'other'; }
  function sizeOf(u, perf) {
    if (u.indexOf(location.origin) !== 0) return Promise.resolve(perf && (perf.decodedBodySize || perf.transferSize) || null);
    if (perf && perf.decodedBodySize && kindOf(u) !== 'video') return Promise.resolve(perf.decodedBodySize);
    return fetch(u, { headers: { Range: 'bytes=0-0' }, credentials: 'same-origin' }).then(function (r) {
      var m = /\/(\d+)$/.exec(r.headers.get('content-range') || ''); if (m) return Number(m[1]);
      return r.blob().then(function (b) { return b.size; });
    }).catch(function () { return null; });
  }
  function weight(extra) {
    if (document.querySelector('.ed-weight')) return;
    var ov = h('div', 'ed-ov ed-review ed-weight'), box = h('div', 'ed-dlg'), head = h('div', 'ed-dlg__head'), body = h('div', 'ed-dlg__body'), x = h('button', 'ed-tool', '✕'); x.type = 'button'; x.title = 'Close';
    head.appendChild(h('strong', 'ed-dlg__title', '📊 Page weight')); head.appendChild(x); box.appendChild(head); box.appendChild(body); ov.appendChild(box); document.body.appendChild(ov);
    x.onclick = function () { ov.remove(); }; ov.addEventListener('mousedown', function (e) { if (e.target === ov) ov.remove(); });
    body.appendChild(h('p', 'admin-hint', 'Measuring…'));
    var perf = {}, urls = {};
    performance.getEntriesByType('resource').forEach(function (p) { if (!/\/api\//.test(p.name) && !gone[p.name]) { perf[p.name] = p; urls[p.name] = urls[p.name] || {}; } });
    if (typeof extra === 'string') urls[full_(extra)] = {};
    document.querySelectorAll('img[src], video[src]').forEach(function (e) {
      var u = e.currentSrc || e.src; if (!/^https?:/.test(u) || e.closest('.ed-weight')) return; var r = urls[u] = urls[u] || {};
      if (e.tagName === 'IMG' && e.naturalWidth) { r.natural = e.naturalWidth; r.shown = Math.max(r.shown || 0, e.clientWidth); }
    });
    Promise.all(Object.keys(urls).map(function (u) { return sizeOf(u, perf[u]).then(function (n) { return { url: u, size: n, kind: kindOf(u), info: urls[u], perf: perf[u] }; }); })).then(function (rows) {
      body.textContent = '';
      var limit = { video: [4, 10], image: [0.2, 0.5] };
      rows.forEach(function (r) {
        var l = limit[r.kind] || [0.1, 0.3], mb = (r.size || 0) / 1048576; r.level = mb > l[1] ? 2 : mb > l[0] ? 1 : 0;
        var tip = [];
        if (r.level && r.kind === 'image') {
          if (r.info.natural && r.info.shown && r.info.natural > r.info.shown * 2.2) tip.push('It is ' + r.info.natural + 'px wide but shown at about ' + r.info.shown + 'px. Resize it to about ' + Math.ceil(r.info.shown * 2 / 100) * 100 + 'px.');
          tip.push(/\.(png|jpe?g)(\?|$)/i.test(r.url) ? 'Save it as WebP (squoosh.app, quality about 80) and upload that.' : /\.gif(\?|$)/i.test(r.url) ? 'Turn the GIF into an MP4, usually many times smaller.' : 'Compress it, then upload it again.');
        }
        if (r.level && r.kind === 'video') tip.push('Compress it (HandBrake: 720p or 1080p, web optimised, remove audio if you do not need it) or trim it.');
        r.tip = tip.join(' ');
      });
      rows.sort(function (a, b) { return (b.size || 0) - (a.size || 0); });
      var total = rows.reduce(function (t, r) { return t + (r.size || 0); }, 0);
      body.appendChild(h('p', 'admin-hint', 'This page: ' + sizeText(total) + ' in ' + rows.length + ' files. 🔴 heavy · 🟠 could be smaller · 🟢 fine. Videos only download fully once you scroll near them. Open this on each page you want to check.'));
      rows.forEach(function (r) {
        var it = h('div', 'ed-w ed-w--' + r.level), top = h('div', 'ed-w__top'), a = h('a', 'ed-w__name', decodeURIComponent(r.url.split('?')[0].split('/').pop() || r.url));
        a.href = r.url; a.target = '_blank'; a.rel = 'noopener';
        top.appendChild(h('span', '', ['🟢', '🟠', '🔴'][r.level])); top.appendChild(a); top.appendChild(h('span', 'ed-w__meta', r.kind + (r.perf && r.perf.duration ? ' · took ' + (r.perf.duration / 1000).toFixed(1) + 's' : ''))); top.appendChild(h('strong', '', sizeText(r.size)));
        it.appendChild(top); if (r.tip) it.appendChild(h('div', 'ed-w__tip', r.tip));
        weightActions(r, it, function (u) { gone[r.url] = 1; ov.remove(); setTimeout(function () { weight(u); }, 300); }, function () { ov.remove(); });
        body.appendChild(it);
      });
    });
  }
  /* where a file is used, and swapping it for a new one. Each editor sets "site": { draft(), changed() } */
  var site = null;
  function setSite(s) { site = s; }
  function full_(u) { try { return new URL(u, location.origin + '/').href.split('#')[0]; } catch (e) { return u; } }
  function uses(url) {   // every place in your saved content that points at this file
    var out = [], want = full_(url);
    function walk(o, names) {
      Object.keys(o || {}).forEach(function (k) {
        var v = o[k], n = names.concat(k);
        if (typeof v === 'string') { if (/[\/.]/.test(v) && !/\s/.test(v.trim()) && full_(v.trim()) === want) out.push({ obj: o, key: k, path: n }); }
        else if (v && typeof v === 'object') walk(v, n);
      });
    }
    if (site) walk(site.draft(), []);
    return out;
  }
  function placeName(u) {
    var p = u.path, d = site.draft();
    if (p[0] === 'cards' || p[0] === 'archive') {
      var c = p[0] === 'cards' ? d.cards[p[1]] : (d.archive[p[1]] || {}).card, name = (p[0] === 'archive' ? 'Archived card “' : 'Card “') + ((c && c.title) || 'Untitled') + '”', b = p.indexOf('blocks');
      if (b > 0) return name + ' → Read more page, block ' + (Number(p[b + 1]) + 1);
      return name + ' → ' + (u.key === 'thumb' ? 'the picture on the card itself (in the grid of cards)' : u.key === 'popupImage' ? 'the picture inside its popup' : u.key);
    }
    if (p[0] === 'overrides') return (p[1] === 'index' ? 'Home' : p[1].charAt(0).toUpperCase() + p[1].slice(1)) + ' page picture';
    return p.join(' → ');
  }
  function onScreen(url) {
    var want = full_(url);
    return [].filter.call(document.querySelectorAll('img, video'), function (e) { return !e.closest('.ed-weight') && (full_(e.currentSrc || e.src || '') === want || full_(e.getAttribute('src') || '') === want); });
  }
  function visible(url) { return onScreen(url).filter(function (e) { return e.getClientRects().length; })[0]; }
  function showMe(el) {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('ed-found'); setTimeout(function () { el.classList.remove('ed-found'); }, 3500);
  }
  // pictures written into the page itself (not in your content) are swapped the same way as clicking them
  function pageImage(url) {
    var O = window.PortfolioOverrides; if (!O) return null;
    var el = onScreen(url)[0]; return el ? O.items().filter(function (i) { return i.el === el && i.kind === 'img'; })[0] : null;
  }
  function swap(url, next) {
    var list = uses(url), it = pageImage(url), d = site.draft();
    list.forEach(function (u) { u.obj[u.key] = next; });
    if (it) {
      var O = window.PortfolioOverrides, page = O.page(), o = d.overrides = d.overrides || {}; o[page] = o[page] || {};
      o[page][it.key] = Object.assign({}, o[page][it.key], { src: next }); O.applyOne(it, o[page][it.key]);
    }
    if (!list.length && !it) return false;
    site.changed(); return true;
  }
  function weightActions(r, it, redo, close) {
    if (!site || (r.kind !== 'image' && r.kind !== 'video')) return;
    var list = uses(r.url), el = visible(r.url), can = list.length || pageImage(r.url);
    var where = list.map(placeName).filter(function (x, i, a) { return a.indexOf(x) === i; });
    it.appendChild(h('div', 'ed-w__where', '📍 ' + (where.length ? where.join(' · ') : can ? 'Built into this page' : el ? 'Part of the site’s design, on this page' : 'Downloaded, but not shown on the page right now')));
    var row = h('div', 'ed-w__btns');
    if (el) { var s = h('button', 'admin-btn admin-btn--ghost ed-small', 'Show me'); s.type = 'button'; s.onclick = function () { close(); showMe(el); }; row.appendChild(s); }
    if (can) {
      var b = h('button', 'admin-btn ed-small', 'Replace…'); b.type = 'button';
      b.onclick = function () { upload(r.kind === 'video' ? 'video/mp4,video/webm' : 'image/*', function (u) { if (swap(r.url, u)) { toast('Replaced. Press Save to keep it.'); redo(u); } }); };
      row.appendChild(b);
    } else if (el) row.appendChild(h('span', 'ed-w__meta', 'Can only be changed in the code. Ask for it.'));
    it.appendChild(row);
  }
  // two tabs on the bar: "Edit" for what you use while working, "More" for the rest. State and Save show in both.
  function tidy(bar, names) {
    [].forEach.call(bar.children, function (b) { if (b.tagName === 'BUTTON' && names.some(function (n) { return b.textContent.indexOf(n) >= 0; })) b.setAttribute('data-more', ''); });
    var row = h('div', 'ed-bartabs'), tabs = []; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Toolbar');
    function set(more) { bar.classList.toggle('ed-showmore', more); tabs.forEach(function (t, i) { var on = (i === 1) === more; t.classList.toggle('on', on); t.setAttribute('aria-pressed', String(on)); }); }
    ['Edit', 'More'].forEach(function (label, i) { var t = h('button', 'ed-dtab', label); t.type = 'button'; t.onclick = function () { set(i === 1); }; tabs.push(t); row.appendChild(t); });
    // fixed layout: [version + state] [buttons of both tabs stacked in one spot] [Save] [Exit] - so nothing ever moves
    var meta = h('div', 'ed-meta'), mid = h('div', 'ed-mid'), edit = h('div', 'ed-set ed-set--edit'), extra = h('div', 'ed-set ed-set--more'), exitBtn;
    meta.appendChild(bar.querySelector('.ed-ver')); meta.appendChild(bar.querySelector('.ed-bar__state'));
    var saveBtn = bar.querySelector('.ed-save');
    [].slice.call(bar.children).forEach(function (b) {
      if (b === saveBtn) return;
      if (b.textContent === 'Exit') exitBtn = b; else (b.hasAttribute('data-more') ? extra : edit).appendChild(b);
    });
    mid.appendChild(edit); mid.appendChild(extra);
    [row, meta, mid, saveBtn, exitBtn].forEach(function (x) { bar.appendChild(x); });
    bar.classList.add('ed-tabbed'); set(false);
  }
  function onlyTurnedPageOn() {   // is switching a Read more page on the only unsaved change?
    var strip = function (doc) { var d = clone(doc); d.cards.forEach(function (c) { var x = c.detail || {}; c.detail = { blocks: x.blocks || [] }; }); return JSON.stringify(d); };
    var turnedOff = saved.cards.some(function (o) { var n = draft.cards.filter(function (c) { return c.id === o.id; })[0]; return n && o.detail && o.detail.enabled && !(n.detail && n.detail.enabled); });
    return !turnedOff && strip(draft) === strip(saved);
  }
  function leaveFor(url) {
    var go = function () { location.href = url; };
    if (!dirty) return go();
    if (!onlyTurnedPageOn() && !confirm('Save your changes before opening the page?\n\nOK = save and open\nCancel = stay here')) return;
    save().then(function (ok) { if (ok) go(); });
  }
  function rememberPlace() {
    if (!document.body.classList.contains('is-editing')) return;
    try { sessionStorage.setItem('pf-place', JSON.stringify({ y: window.scrollY, tab: activeTab(), card: openId, view: lastCardTab })); } catch (e) {}
  }
  function returnToPlace() {
    var p; try { p = JSON.parse(sessionStorage.getItem('pf-place') || 'null'); sessionStorage.removeItem('pf-place'); } catch (e) {}
    if (!p || /[?&]card=/.test(location.search)) return;
    var t = p.tab && document.querySelector('.tab-btn[data-tab="' + CSS.escape(p.tab) + '"]'); if (t) t.click();
    setTimeout(function () { window.scrollTo(0, p.y || 0); if (p.card && card(p.card)) openCardEditor(p.card, p.view); }, 350);
  }

  function openCardEditor(id, tabKey) {
    var c = card(id); if (!c) return; openId = id; selectCard(id);
    c.modal = c.modal || {}; c.buttons = c.buttons || []; c.detail = c.detail || { enabled: false, slug: '', blocks: [] };
    var d = makeDlg(true), cur = tabKey || 'card', m = c.modal; openId = id;   // makeDlg() resets openId, so set it after
    var TABS = [['card', 'Card'], ['popup', 'Popup'], ['media', 'Buttons'], ['page', 'Read more'], ['facts', 'Page facts']];
    var peers = draft.cards.filter(function (x) { return x.tab === c.tab; }), pi = peers.indexOf(c);
    function setTitle() { d.titleEl.textContent = '✎ ' + (c.title || 'Untitled card'); }
    setTitle();
    [['‹ Prev card', -1], ['Next card ›', 1]].forEach(function (n) {
      var b = h('button', 'admin-btn admin-btn--ghost ed-small', n[0]); b.type = 'button';
      var t = peers[pi + n[1]]; if (!t) b.disabled = true; else b.onclick = function () { openCardEditor(t.id, cur); };
      d.nav.appendChild(b);
    });
    var strip = h('div', 'ed-dlg__tabs'); d.box.insertBefore(strip, d.body);
    function drawTabs() {
      lastCardTab = cur; strip.textContent = '';
      TABS.forEach(function (t) { var b = h('button', 'ed-dtab' + (t[0] === cur ? ' on' : ''), t[1]); b.type = 'button'; b.onclick = function () { cur = t[0]; drawTabs(); draw(); mode(); }; strip.appendChild(b); });
    }
    function draw() {
      d.body.textContent = '';
      var g = grid(d.body);
      if (cur === 'card') {
        field(g, 'Title', c.title, function (v) { c.title = v; setTitle(); touch(); });
        field(g, 'Tag (small label)', c.tag, function (v) { c.tag = v; touch(); });
        field(g, 'Date label (shown on card)', c.date, function (v) { c.date = v; touch(); }, { placeholder: '[Date: 2026]' });
        select(g, 'Tab', c.tab, draft.tabs.map(function (t) { return [t.id, t.label]; }), function (v) { c.tab = v; touch(); });
        select(g, 'Style', c.style, [['project', 'Project'], ['composing', 'Composing']], function (v) { c.style = v; touch(); });
        check(g, 'Blur with “Coming soon” badge (temporary)', c.comingSoon, function (v) { c.comingSoon = v; touch(); });
        check(g, 'Hide this card from visitors (I still see it)', c.hidden, function (v) { c.hidden = v; touch(); });
        full(field(g, 'Short description (shown on the card)', c.desc, function (v) { c.desc = v; touch(); }, { multiline: true, rows: 3 }).parentNode);
        var tw = full(h('div', 'ed-thumbrow')); g.appendChild(tw);
        var im = h('img', 'ed-thumbprev'); im.alt = ''; if (c.thumb) im.src = c.thumb; tw.appendChild(im);
        var rt = h('div', 'ed-thumbfields'); tw.appendChild(rt);
        urlWithUpload(rt, 'Card picture: image or GIF (paste URL or upload)', c.thumb, 'image/*', function (v) { c.thumb = v; if (v) im.src = v; touch(); });
        field(rt, 'Thumbnail alt text', c.thumbAlt, function (v) { c.thumbAlt = v; touch(); });
        var dz = full(h('div', 'ed-danger')); g.appendChild(dz); dz.appendChild(h('strong', '', 'Danger zone'));
        dz.appendChild(h('p', 'admin-hint', 'Deleting moves this card to the Archive, where it is kept for 30 days and can be restored (Archive button in the bar).'));
        var db = h('button', 'admin-btn admin-btn--danger ed-small', 'Delete this card…'); db.type = 'button'; dz.appendChild(db);
        db.onclick = function () {
          db.remove(); var ti = h('input', 'ed-confirm'); ti.type = 'text'; ti.placeholder = 'Type DELETE to confirm';
          var go = h('button', 'admin-btn admin-btn--danger ed-small', 'Delete card'); go.type = 'button'; go.disabled = true;
          ti.oninput = function () { go.disabled = ti.value.trim() !== 'DELETE'; }; go.onclick = function () { archiveCard(id); };
          dz.appendChild(ti); dz.appendChild(go); ti.focus();
        };
      }
      if (cur === 'facts') drawFacts(g, card(openId), touch);
      if (cur === 'popup') {
        d.body.insertBefore(h('p', 'admin-hint', 'Highlighting: words listed in “Programs used” glow automatically. To highlight any other words, select them and press ✨ Highlight (or wrap them like **this**).'), g);
        var yb = full(h('div', 'ed-btnbox')); g.appendChild(yb); yb.appendChild(h('strong', '', 'Top of the popup: video or picture'));
        select(yb, 'Show', c.media || 'video', [['video', 'YouTube video (picture if no video)'], ['image', 'Picture or GIF']], function (v) { c.media = v; touch(); });
        var vf = field(yb, 'Video: YouTube link or ID (empty = no video, the picture shows)', c.youtube, function (v) { c.youtube = ytId(v); touch(); ybState(); });
        check(yb, 'Video coming soon (hide the video for now)', c.youtubeSoon, function (v) { c.youtubeSoon = v; touch(); });
        var add = h('button', 'admin-btn ed-small', ''); add.type = 'button'; yb.appendChild(add);
        var watch = function () { return 'https://www.youtube.com/watch?v=' + c.youtube; };
        var ybState = function () {
          var has = c.youtube && c.buttons.some(function (b) { return b.type === 'youtube' && ytId(b.url || '') === c.youtube; });
          add.disabled = !c.youtube || has;
          add.textContent = has ? '✓ A button for this video exists (edit it under Buttons)' : '+ Add this same video as a “Watch on YouTube” button';
        };
        add.onclick = function () { c.buttons.unshift({ type: 'youtube', label: 'Watch on YouTube', url: watch() }); touch(); ybState(); };
        ybState();
        yb.appendChild(h('p', 'admin-hint', 'The button is separate: change or remove it under Buttons without affecting the video.'));
        urlWithUpload(yb, 'Popup picture or GIF (empty = card thumbnail)', c.popupImage, 'image/*', function (v) { c.popupImage = v; touch(); });
        [['title', 'Popup title'], ['tag', 'Popup tag'], ['date', 'Date'], ['role', 'Role'], ['platform', 'Platform'], ['team', 'Team size'], ['duration', 'Duration'], ['programs', 'Programs used']]
          .forEach(function (f) { field(g, f[1], m[f[0]], function (v) { m[f[0]] = v; touch(); }); });
        var ovf = field(g, 'Overview', m.overview, function (v) { m.overview = v; touch(); }, { multiline: true, rows: 6 }); hlBar(ovf); full(ovf.closest('label'));
        var cof = field(g, 'Contributions (one per line)', (m.contributions || []).join('\n'), function (v) {
          m.contributions = v.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); touch(); }, { multiline: true, rows: 5 });
        var paintCof = hlBar(cof, function () { return String(m.programs || '').split(',').map(function (x) { return x.trim(); }); }); full(cof.closest('label'));
        g.addEventListener('input', function () { paintCof(); });
        var auto = String(m.programs || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        g.appendChild(full(h('p', 'admin-hint', auto.length ? 'Auto-highlighted words (from “Programs used”): ' + auto.join(', ') + '. They glow in the contributions, even if you retype them. Remove a name from “Programs used” to stop that. Other words: use ✨ Highlight.' : 'No auto-highlighted words: add names to “Programs used” (comma separated) and they glow in the contributions. Other words: use ✨ Highlight.')));
      }
      if (cur === 'media') {
        d.body.insertBefore(h('p', 'admin-hint', 'Everything at the bottom of the popup is managed here, in the same order visitors see it. The popup on the left updates live.'), g);
        g.appendChild(full(h('p', 'admin-hint', 'These are the buttons only. The video or picture at the top of the popup is set in the Popup tab.')));
        var list = full(h('div', 'ed-buttons')); g.appendChild(list);
        var drawButtons = function () {
          list.textContent = '';
          if (!c.buttons.length) list.appendChild(h('p', 'admin-hint', 'No extra buttons yet. Add a link, a YouTube button or a download below.'));
          c.buttons.forEach(function (bt, i) {
            var box = h('div', 'ed-btnbox'), bg = grid(box);
            select(bg, 'Type', bt.type || 'link', [['link', 'Link'], ['youtube', 'YouTube'], ['download', 'Download']], function (v) { bt.type = v; touch(); });
            field(bg, 'Button text', bt.label, function (v) { bt.label = v; touch(); });
            full(urlWithUpload(bg, 'URL (or upload a file)', bt.url, '.pdf,.zip,image/*', function (v) { bt.url = v; touch(); }).parentNode.parentNode);
            check(bg, 'Coming soon — show a disabled “… — Coming Soon” button (link stays hidden)', bt.soon, function (v) { bt.soon = v; touch(); }); bg.lastChild.classList.add('ed-full');
            var r = h('div', 'admin-row');
            [['↑', -1], ['↓', 1]].forEach(function (dd) { var x = h('button', 'admin-btn admin-btn--ghost ed-small', dd[0]); x.type = 'button';
              x.onclick = function () { var j = i + dd[1]; if (j < 0 || j >= c.buttons.length) return; c.buttons.splice(j, 0, c.buttons.splice(i, 1)[0]); touch(); drawButtons(); }; r.appendChild(x); });
            var rm = h('button', 'admin-btn admin-btn--danger ed-small', 'Remove'); rm.type = 'button';
            rm.onclick = function () { c.buttons.splice(i, 1); touch(); drawButtons(); }; r.appendChild(rm);
            box.appendChild(r); list.appendChild(box);
          });
        };
        drawButtons();
        var addRow = full(h('div', 'admin-row ed-left')); g.appendChild(addRow);
        [['+ YouTube button', 'youtube', 'Watch on YouTube'], ['+ Link button', 'link', 'View Project'], ['+ Download button', 'download', 'Download']].forEach(function (a) {
          var b = h('button', 'admin-btn ed-small', a[0]); b.type = 'button';
          b.onclick = function () { c.buttons.push({ type: a[1], label: a[2], url: '' }); touch(); drawButtons(); }; addRow.appendChild(b);
        });
        if (c.comingSoon) g.appendChild(full(h('p', 'admin-hint', 'Note: this card has the Blur / “Coming soon” switch ON, so visitors currently see placeholders instead of these buttons.')));
      }
      if (cur === 'page') {
        var wrap = full(h('div', 'ed-pagebox')); g.appendChild(wrap);
        check(wrap, 'Give this card its own page (adds a “Read more →” button to the popup)', c.detail.enabled, function (v) {
          c.detail.enabled = v;
          if (v && !c.detail.slug) c.detail.slug = uniq(slugify(c.title), draft.cards.filter(function (x) { return x !== c; }).map(function (x) { return x.detail && x.detail.slug || x.id; }));
          touch(); draw(); });
        if (!c.detail.enabled && (c.detail.blocks || []).length) wrap.appendChild(h('p', 'admin-hint', 'Read more is off, but your page (' + c.detail.blocks.length + ' blocks) is kept. Turn it on again any time.'));
        if (c.detail.enabled) {
          field(wrap, 'Page address: /p/…', c.detail.slug, function (v) { c.detail.slug = slugify(v); touch(); });
          check(wrap, 'Under construction — visitors see a placeholder (your content below is kept)', c.detail.underConstruction, function (v) { c.detail.underConstruction = v; touch(); });
          wrap.appendChild(h('p', 'admin-hint', 'The page has ' + (c.detail.blocks || []).length + ' content block(s). You build it directly on the page itself — headings, text, images, videos, buttons — exactly as visitors will see it.'));
          var go = h('button', 'admin-btn', 'Edit the page contents →'); go.type = 'button';
          go.onclick = function () { leaveFor('/p/' + encodeURIComponent(c.detail.slug || c.id) + '?edit=1'); };
          wrap.appendChild(go);
        }
      }
    }
    drawTabs(); draw();
    function mode() {   // Card tab = how the card looks on the page; other tabs = the visitor popup
      if (cur === 'card') {
        window.PortfolioCards.closeModal();
        if (!stageEl) { stageEl = h('div', 'ed-stage'); document.body.appendChild(stageEl); }
        var el = PF.buildCard(c); el.classList.add('is-visible'); el.draggable = false; var gr = h('div', 'card-grid ed-stage__grid'); gr.appendChild(el);
        var restore = keepImages(stageEl.querySelectorAll('img'), function () { return gr.querySelectorAll('img'); }); restore(); stageEl.textContent = ''; stageEl.appendChild(h('div', 'ed-stage__label', 'How this card looks on your page (type on the right)')); stageEl.appendChild(gr);
      } else { if (stageEl) { stageEl.remove(); stageEl = null; } window.PortfolioCards.openModal(PF.buildCard(c)); }
    }
    cardEd = { mode: mode, go: function (tab, label) {
      cur = tab; drawTabs(); draw(); mode();
      var ls = d.body.querySelectorAll('label'); for (var i = 0; i < ls.length; i++) if (ls[i].textContent.indexOf(label) === 0) { var f = ls[i].querySelector('input,textarea'); if (f) { f.focus(); f.scrollIntoView({ block: 'center' }); } break; }
    } };
    mode();
    footBtns(d);
  }

  /* ---------- tabs dialog ---------- */
  function openTabs() {
    var d = makeDlg(); d.titleEl.textContent = 'Tabs'; var b = d.body; openId = null;
    function draw() {
      b.textContent = '';
      draft.tabs.forEach(function (t, i) {
        var box = h('div', 'ed-btnbox'); field(box, 'Tab name', t.label, function (v) { t.label = v; touch(); });
        var r = h('div', 'admin-row');
        [['↑', -1], ['↓', 1]].forEach(function (dd) { var x = h('button', 'admin-btn admin-btn--ghost ed-small', dd[0]); x.type = 'button';
          x.onclick = function () { var j = i + dd[1]; if (j < 0 || j >= draft.tabs.length) return; draft.tabs.splice(j, 0, draft.tabs.splice(i, 1)[0]); touch(); draw(); }; r.appendChild(x); });
        var rm = h('button', 'admin-btn admin-btn--danger ed-small', 'Delete'); rm.type = 'button';
        rm.onclick = function () {
          if (draft.tabs.length < 2) return toast('Keep at least one tab', true);
          var n = draft.cards.filter(function (c) { return c.tab === t.id; }).length;
          if (!confirm('Delete tab "' + t.label + '"?' + (n ? ' Its ' + n + ' card(s) will be moved to the first remaining tab.' : ''))) return;
          draft.tabs.splice(i, 1); draft.cards.forEach(function (c) { if (c.tab === t.id) c.tab = draft.tabs[0].id; }); touch(); draw(); };
        r.appendChild(rm); box.appendChild(r); b.appendChild(box);
      });
      var add = h('button', 'admin-btn ed-small', '+ Add tab'); add.type = 'button';
      add.onclick = function () { var label = prompt('Tab name?'); if (!label) return;
        draft.tabs.push({ id: uniq(slugify(label), draft.tabs.map(function (t) { return t.id; })), label: label }); touch(); draw(); };
      b.appendChild(add);
    }
    draw(); footBtns(d);
  }

  /* ---------- password dialog ---------- */
  /* ---------- top bar ---------- */
  var barSave;
  function buildBar() {
    bar = h('div', 'ed-bar'); var st = h('button', 'ed-bar__state', 'Editing'); st.type = 'button'; st.id = 'ed-state'; st.onclick = function () { if (dirty) reviewHome(); }; bar.appendChild(st);
    var vr = h('span', 'ed-ver'); vr.id = 'ed-ver'; bar.appendChild(vr);
    function btn(label, fn, cls) { var b = h('button', 'admin-btn ' + (cls || 'admin-btn--ghost') + ' ed-small', label); b.type = 'button'; b.onclick = fn; bar.appendChild(b); return b; }
    btn('Tabs', openTabs); btn('Archive', openArchive);
    var cv = btn('Cards: Compact', function () { showFull = !showFull; document.body.classList.toggle('ed-fullcards', showFull); cv.textContent = showFull ? 'Cards: Full text' : 'Cards: Compact'; });
    cv.style.minWidth = '128px';
    btn('Page heading', function () { var v = prompt('Heading above the tabs:', draft.heading || ''); if (v != null) { draft.heading = v; touch(); } });
    btn('🕘 Changes', function () { reviewHome(true); });
    btn('📊 Page weight', weight);
    btn('↶ Undo', function () { histGo(-1); }); btn('↷ Redo', function () { histGo(1); });
    btn('👁 Preview as visitor', function () { setPreview(true); }, '');
    barSave = btn('Save changes', function () { reviewHome(); }, 'ed-save'); btn('Discard', discard); btn('Exit', exit);
    tidy(bar, ['Page heading', 'Cards:', 'Archive', 'Changes', 'Page weight', 'Discard']);
    document.body.appendChild(bar);
  }
  function verText() { return 'v' + BUILD + (contentVer != null ? ' · saved #' + contentVer : ''); }
  function syncBar() {
    var vr = document.getElementById('ed-ver'); if (vr) { vr.textContent = verText(); vr.title = 'Editor build v' + BUILD + ' (changes when I ship new code) · Content version #' + (contentVer || 0) + ' (changes on every Save; see History)'; }
    var st = document.getElementById('ed-state'); if (st) { st.textContent = dirty ? 'Unsaved changes' : 'Editing'; st.classList.toggle('dirty', dirty); }
    [barSave, dlgSave].forEach(function (b) { if (b) { b.textContent = dirty ? 'Save changes ●' : 'Saved ✓'; b.classList.toggle('ed-dirty', dirty); } });
  }

  function save() {
    return api('/api/content', 'PUT', draft).then(function (r) { saved = clone(draft); dirty = false; if (r && r.version != null) contentVer = r.version; syncBar(); toast('Saved ✓ (version #' + contentVer + ')'); return true; })
      .catch(function (e) { toast(e.status === 401 ? 'Session expired — log in again' : e.message, true); return false; });
  }
  function discard() {
    if (dirty && window.PortfolioPageEdit && window.PortfolioPageEdit.touched && confirm('Throw away all unsaved changes?')) { dirty = false; location.reload(); return; }
    if (dirty && !confirm('Throw away all unsaved changes?')) return;
    draft = clone(saved); histInit(); dirty = false; closeDlg(); syncBar(); rerender();
  }
  function exit() {
    if (dirty && !confirm('You have unsaved changes. Leave edit mode anyway?')) return;
    dirty = false; window.removeEventListener('pagehide', rememberPlace); window.PortfolioAdmin.setEditing(false); location.href = location.pathname;
  }
  function guard(e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } }
  function blockClicks(e) {   // in edit mode: click = select, double-click / Enter = open the editor (never the visitor popup)
    if (!document.body.classList.contains('is-editing') || previewing) return;
    if (e.target.closest && e.target.closest('#card-modal') && document.body.classList.contains('ed-split')) {   // popup preview: never navigate / close by accident
      if (e.type === 'click') { var pm = e.target.closest('a[href^="/p/"]'); if (pm) { e.preventDefault(); e.stopPropagation(); return leaveFor(pm.getAttribute('href') + '?edit=1'); } if (e.target.closest('a')) e.preventDefault(); if (e.target.id === 'card-modal' || e.target.closest('#modal-close')) e.stopPropagation(); else previewClick(e); }
      return;
    }
    var more = e.type === 'click' && e.target.closest && e.target.closest('a[href^="/p/"]');
    if (more) { e.preventDefault(); e.stopPropagation(); return leaveFor(more.getAttribute('href') + '?edit=1'); }
    if (e.target.closest && e.target.closest('.ed-dlg, .ed-bar, .ed-tools, .ed-open, .ed-quick, .ed-add')) return;
    var el = e.target.closest && e.target.closest('.card[data-card-id]');
    if (!el) return;
    if (e.type === 'keydown') { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); e.stopPropagation(); return openCardEditor(el.dataset.cardId); }
    e.preventDefault(); e.stopPropagation();
    if (e.type === 'dblclick') openCardEditor(el.dataset.cardId); else selectCard(el.dataset.cardId);
  }

  /* ---------- public ---------- */
  var entering = false;
  window.PortfolioEditor = {
    enter: function (state, apiFn) {
      if (document.body.classList.contains('is-editing') || entering) return;
      entering = true; api = apiFn;
      // Wait for the saved content. Starting before it arrives would edit the ORIGINAL cards and overwrite your changes on Save.
      var src = Promise.resolve(window.__portfolioReady).then(function () {
        if (PF.failed) throw new Error('could not load your saved content. Reload the page and try again');
        return PF.content || fetch('/seed/content.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('seed/content.json missing (' + r.status + ')'); return r.json(); });
      });
      src.then(function (c) {
        if (!c || !Array.isArray(c.tabs) || !Array.isArray(c.cards) || !c.cards.length) throw new Error('no cards found in the starting content');
        setSite({ draft: function () { return draft; }, changed: function () { touch(); rerender(); } }); draft = splitYouTube(clone(c)); saved = clone(draft); histInit(); document.addEventListener('keydown', undoKey); contentVer = PF.version != null ? PF.version : null;
        document.body.classList.add('is-editing'); frame(); buildBar(); syncBar(); rerender(); if (window.PortfolioPageEdit) window.PortfolioPageEdit.attach(draft, touch);
        window.addEventListener('beforeunload', guard); window.addEventListener('pagehide', rememberPlace);
        document.addEventListener('click', blockClicks, true); document.addEventListener('dblclick', blockClicks, true); document.addEventListener('keydown', blockClicks, true);
        if (!PF.content) toast('First save will copy your current site into the database.');
        returnToPlace();
        var want = new URLSearchParams(location.search).get('card'); if (want && card(want)) openCardEditor(want, new URLSearchParams(location.search).get('tab') || 'page');
      }).catch(function (e) { entering = false; toast('Edit mode failed: ' + (e && e.message || e), true); });
    },
    exit: exit, review: review, place: place, goPlace: goPlace, weight: weight, setSite: setSite, tidy: tidy, differs: differs, drawFacts: drawFacts, upload: upload, toast: toast, previewBar: previewBar, frame: frame, hlBar: hlBar, build: BUILD, getVer: function () { return contentVer; }, setVer: function (v) { contentVer = v; }, setApi: function (a) { api = a; }
  };
})();
