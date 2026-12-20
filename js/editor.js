/* editor.js — edit mode (M3-M5). Lazy-loaded by admin.js after login. Never shipped to visitors.
   Works on a `draft` copy of the content document; "Save" PUTs the whole document to /api/content. */
(function () {
  'use strict';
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
  function touch(skipRender) {
    dirty = true; syncBar();
    if (skipRender) return;
    clearTimeout(tmr); tmr = setTimeout(rerender, 180);
  }
  function rerender() {
    PF.renderAll(draft, activeTab()); decorate(); window.PortfolioCards.reinit();
    // Safety net: never leave cards stuck in their hidden "before reveal" state while editing.
    var cs = document.querySelectorAll('.card-stagger'); cs.forEach(function (c) { c.classList.add('no-transition', 'is-visible'); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { cs.forEach(function (c) { c.classList.remove('no-transition'); }); }); });
  }

  /* ---------- decorate cards while editing ---------- */
  function decorate() {
    document.querySelectorAll('.card[data-card-id]').forEach(function (el) {
      el.classList.add('is-editable'); el.draggable = true;
      var t = h('div', 'ed-tools');
      [['←', 'Move earlier', function () { move(el.dataset.cardId, -1); }],
       ['→', 'Move later', function () { move(el.dataset.cardId, 1); }],
       ['✎', 'Edit', function () { openDrawer(el.dataset.cardId); }],
       ['⧉', 'Duplicate', function () { dup(el.dataset.cardId); }],
       ['✕', 'Delete', function () { del(el.dataset.cardId); }]].forEach(function (d) {
        var b = h('button', 'ed-tool', d[0]); b.type = 'button'; b.title = d[1]; b.setAttribute('aria-label', d[1]);
        b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); d[2](); });
        t.appendChild(b);
      });
      el.appendChild(t);
      el.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', el.dataset.cardId); e.dataTransfer.effectAllowed = 'move'; el.classList.add('ed-dragging'); });
      el.addEventListener('dragend', function () { el.classList.remove('ed-dragging'); });
      el.addEventListener('dragover', function (e) { e.preventDefault(); el.classList.add('ed-over'); });
      el.addEventListener('dragleave', function () { el.classList.remove('ed-over'); });
      el.addEventListener('drop', function (e) { e.preventDefault(); e.stopPropagation(); dropOn(e.dataTransfer.getData('text/plain'), el.dataset.cardId, null); });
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
      youtube: '', buttons: [], detail: { enabled: false, slug: '', blocks: [] } };
  }
  function addCard(tab) { var c = blank(tab); draft.cards.push(c); touch(); openDrawer(c.id); }
  function dup(id) {
    var c = clone(card(id)); c.id = uniq(c.id.replace(/-\d+$/, ''), draft.cards.map(function (x) { return x.id; }));
    c.title += ' (copy)'; c.detail = { enabled: false, slug: '', blocks: clone(c.detail.blocks || []) };
    draft.cards.splice(draft.cards.indexOf(card(id)) + 1, 0, c); touch();
  }
  function del(id) {
    var c = card(id); if (!confirm('Delete "' + c.title + '"? (You can still Discard before saving.)')) return;
    draft.cards.splice(draft.cards.indexOf(c), 1); if (openId === id) closeDrawer(); touch();
  }

  /* ---------- uploads ---------- */
  // Shrinks big photos in the browser before upload (max 2000px, ~85% quality). GIF/SVG/non-images are sent untouched.
  function shrink(f) {
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return Promise.resolve(f);
    return new Promise(function (res) {
      var img = new Image(), url = URL.createObjectURL(f);
      img.onload = function () {
        URL.revokeObjectURL(url);
        var k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        if (k === 1 && f.size < 400 * 1024) return res(f);
        var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) {
          if (!b || b.size >= f.size) return res(f);
          b.name = f.name.replace(/\.[^.]*$/, '') + '.webp'; res(b);
        }, 'image/webp', 0.85);
      };
      img.onerror = function () { URL.revokeObjectURL(url); res(f); };
      img.src = url;
    });
  }
  function upload(accept, cb) {
    var i = h('input'); i.type = 'file'; i.accept = accept;
    i.onchange = function () {
      var f = i.files[0]; if (!f) return; toast('Uploading…');
      shrink(f).then(function (g) {
        return api('/api/upload?name=' + encodeURIComponent(g.name || f.name), 'POST', undefined, { body: g, type: g.type || 'application/octet-stream' });
      }).then(function (r) { toast('Uploaded'); cb(r.url); }).catch(function (e) { toast(e.message, true); });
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

  /* ---------- card drawer ---------- */
  function ensureDrawer() {
    if (drawer) return drawer;
    drawer = h('aside', 'ed-drawer'); drawer.setAttribute('aria-label', 'Editor'); document.body.appendChild(drawer); return drawer;
  }
  function closeDrawer() { if (drawer) drawer.classList.remove('open'); openId = null; }
  function drawerShell(title) {
    var d = ensureDrawer(); d.textContent = '';
    var head = h('div', 'ed-drawer__head'); head.appendChild(h('strong', '', title));
    var x = h('button', 'ed-tool', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.onclick = closeDrawer; head.appendChild(x);
    var body = h('div', 'ed-drawer__body'); d.appendChild(head); d.appendChild(body); d.classList.add('open'); return body;
  }

  function openDrawer(id) {
    var c = card(id); if (!c) return; openId = id; var b = drawerShell('Edit card');
    c.modal = c.modal || {}; c.buttons = c.buttons || []; c.detail = c.detail || { enabled: false, blocks: [] };
    var s1 = section(b, 'Card', true);
    field(s1, 'Title', c.title, function (v) { c.title = v; touch(); });
    field(s1, 'Short description', c.desc, function (v) { c.desc = v; touch(); }, { multiline: true, rows: 3 });
    field(s1, 'Tag (small label)', c.tag, function (v) { c.tag = v; touch(); });
    field(s1, 'Date label (shown on card)', c.date, function (v) { c.date = v; touch(); }, { placeholder: '[Date: 2026]' });
    select(s1, 'Tab', c.tab, draft.tabs.map(function (t) { return [t.id, t.label]; }), function (v) { c.tab = v; touch(); });
    select(s1, 'Style', c.style, [['project', 'Project'], ['composing', 'Composing']], function (v) { c.style = v; touch(); });
    check(s1, 'Mark as "Coming soon"', c.comingSoon, function (v) { c.comingSoon = v; touch(); });
    urlWithUpload(s1, 'Thumbnail image (URL or upload)', c.thumb, 'image/*', function (v) { c.thumb = v; touch(); });
    field(s1, 'Thumbnail alt text', c.thumbAlt, function (v) { c.thumbAlt = v; touch(); });

    var s2 = section(b, 'Popup details (opens when visitors click the card)', false), m = c.modal;
    [['title', 'Popup title'], ['tag', 'Popup tag'], ['date', 'Date'], ['role', 'Role'], ['platform', 'Platform'], ['team', 'Team size'], ['duration', 'Duration'], ['programs', 'Programs used']]
      .forEach(function (f) { field(s2, f[1], m[f[0]], function (v) { m[f[0]] = v; touch(); }); });
    field(s2, 'Overview', m.overview, function (v) { m.overview = v; touch(); }, { multiline: true, rows: 5 });
    field(s2, 'Contributions (one per line)', (m.contributions || []).join('\n'), function (v) {
      m.contributions = v.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); touch(); }, { multiline: true, rows: 5 });

    var s3 = section(b, 'Video & buttons', true);
    field(s3, 'YouTube video (embeds in popup) — paste link or ID', c.youtube, function (v) { c.youtube = ytId(v); touch(); });
    var list = h('div', 'ed-buttons'); s3.appendChild(list);
    function drawButtons() {
      list.textContent = '';
      c.buttons.forEach(function (bt, i) {
        var box = h('div', 'ed-btnbox');
        select(box, 'Type', bt.type || 'link', [['link', 'Link'], ['youtube', 'YouTube'], ['download', 'Download']], function (v) { bt.type = v; touch(); });
        field(box, 'Label', bt.label, function (v) { bt.label = v; touch(); });
        urlWithUpload(box, 'URL (or upload a file)', bt.url, '.pdf,.zip,image/*', function (v) { bt.url = v; touch(); });
        var r = h('div', 'admin-row');
        [['↑', -1], ['↓', 1]].forEach(function (d) { var x = h('button', 'admin-btn admin-btn--ghost ed-small', d[0]); x.type = 'button';
          x.onclick = function () { var j = i + d[1]; if (j < 0 || j >= c.buttons.length) return; c.buttons.splice(j, 0, c.buttons.splice(i, 1)[0]); touch(); drawButtons(); }; r.appendChild(x); });
        var rm = h('button', 'admin-btn admin-btn--danger ed-small', 'Remove'); rm.type = 'button';
        rm.onclick = function () { c.buttons.splice(i, 1); touch(); drawButtons(); }; r.appendChild(rm);
        box.appendChild(r); list.appendChild(box);
      });
    }
    drawButtons();
    var addB = h('button', 'admin-btn ed-small', '+ Add button'); addB.type = 'button';
    addB.onclick = function () { c.buttons.push({ type: 'link', label: 'View Project', url: '' }); touch(); drawButtons(); }; s3.appendChild(addB);

    var s4 = section(b, '"Read more" page', !!c.detail.enabled);
    check(s4, 'Give this card its own page (adds a "Read more" button)', c.detail.enabled, function (v) {
      c.detail.enabled = v; if (v && !c.detail.slug) c.detail.slug = uniq(slugify(c.title), draft.cards.filter(function (x) { return x !== c; }).map(function (x) { return x.detail && x.detail.slug || x.id; })); touch(); openDrawer(id); });
    if (c.detail.enabled) {
      field(s4, 'Page address: /p/…', c.detail.slug, function (v) { c.detail.slug = slugify(v); touch(); });
      var host = h('div', 'ed-blocks'); s4.appendChild(host);
      var mount = function () { window.PortfolioBlocks.mount(host, c.detail, function () { touch(true); }, upload, h); };
      if (window.PortfolioBlocks) mount(); else { var sc = h('script'); sc.src = '/js/block-editor.js'; sc.onload = mount; sc.onerror = function () { host.textContent = 'Block editor not installed yet (milestone M6).'; }; document.head.appendChild(sc); }
    }
  }

  /* ---------- tabs drawer ---------- */
  function openTabs() {
    var b = drawerShell('Tabs'); openId = null;
    function draw() {
      b.textContent = '';
      draft.tabs.forEach(function (t, i) {
        var box = h('div', 'ed-btnbox'); field(box, 'Tab name', t.label, function (v) { t.label = v; touch(); });
        var r = h('div', 'admin-row');
        [['↑', -1], ['↓', 1]].forEach(function (d) { var x = h('button', 'admin-btn admin-btn--ghost ed-small', d[0]); x.type = 'button';
          x.onclick = function () { var j = i + d[1]; if (j < 0 || j >= draft.tabs.length) return; draft.tabs.splice(j, 0, draft.tabs.splice(i, 1)[0]); touch(); draw(); }; r.appendChild(x); });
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
    draw();
  }

  /* ---------- top bar ---------- */
  function buildBar() {
    bar = h('div', 'ed-bar'); var st = h('span', 'ed-bar__state', 'Editing'); st.id = 'ed-state'; bar.appendChild(st);
    function btn(label, fn, cls) { var b = h('button', 'admin-btn ' + (cls || 'admin-btn--ghost') + ' ed-small', label); b.type = 'button'; b.onclick = fn; bar.appendChild(b); return b; }
    btn('Tabs', openTabs);
    btn('Page heading', function () { var v = prompt('Heading above the tabs:', draft.heading || ''); if (v != null) { draft.heading = v; touch(); } });
    btn('Password', openPassword);
    btn('Save', save, ''); btn('Discard', discard); btn('Exit', exit);
    btn('Log out', function () { if (dirty && !confirm('Unsaved changes will be lost. Log out?')) return; window.PortfolioAdmin.logout(); });
    document.body.appendChild(bar);
  }
  function openPassword() {
    var o = h('div', 'ed-modal'), box = h('div', 'ed-btnbox'); o.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center';
    box.style.cssText = 'background:#111;border:1px solid #2a2a2a;border-radius:14px;padding:22px;width:min(380px,92vw)';
    box.appendChild(h('h3', '', 'Change password'));
    var cur = field(box, 'Current password', '', function () {}, { type: 'password' });
    var nw = field(box, 'New password (min 10 characters)', '', function () {}, { type: 'password' });
    var row = h('div', 'admin-row'), ok = h('button', 'admin-btn ed-small', 'Change'), no = h('button', 'admin-btn admin-btn--ghost ed-small', 'Cancel');
    ok.type = no.type = 'button'; no.onclick = function () { o.remove(); };
    ok.onclick = function () {
      api('/api/auth/password', 'POST', { current: cur.value, next: nw.value })
        .then(function () { toast('Password changed ✓'); o.remove(); }).catch(function (e) { toast(e.message, true); });
    };
    row.appendChild(ok); row.appendChild(no); box.appendChild(row); o.appendChild(box); document.body.appendChild(o); cur.focus();
  }
  function syncBar() { var s = document.getElementById('ed-state'); if (s) { s.textContent = dirty ? 'Unsaved changes' : 'Editing'; s.classList.toggle('dirty', dirty); } }

  function save() {
    api('/api/content', 'PUT', draft).then(function () { saved = clone(draft); dirty = false; syncBar(); toast('Saved ✓'); })
      .catch(function (e) { toast(e.status === 401 ? 'Session expired — log in again' : e.message, true); });
  }
  function discard() {
    if (dirty && !confirm('Throw away all unsaved changes?')) return;
    draft = clone(saved); dirty = false; closeDrawer(); syncBar(); rerender();
  }
  function exit() {
    if (dirty && !confirm('You have unsaved changes. Leave edit mode anyway?')) return;
    dirty = false; location.href = location.pathname;
  }
  function guard(e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } }
  function blockClicks(e) {   // in edit mode, clicking a card edits it instead of opening the popup
    if (!document.body.classList.contains('is-editing')) return;
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    var el = e.target.closest && e.target.closest('.card[data-card-id]');
    if (!el || e.target.closest('.ed-tools')) return;
    e.preventDefault(); e.stopPropagation(); openDrawer(el.dataset.cardId);
  }

  /* ---------- public ---------- */
  window.PortfolioEditor = {
    enter: function (state, apiFn) {
      if (document.body.classList.contains('is-editing')) return;
      api = apiFn;
      var src = PF.content ? Promise.resolve(PF.content)
        : fetch('/seed/content.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('seed/content.json missing (' + r.status + ')'); return r.json(); });
      src.then(function (c) {
        if (!c || !Array.isArray(c.tabs) || !Array.isArray(c.cards) || !c.cards.length) throw new Error('no cards found in the starting content');
        draft = clone(c); saved = clone(c);
        document.body.classList.add('is-editing'); buildBar(); rerender();
        window.addEventListener('beforeunload', guard);
        document.addEventListener('click', blockClicks, true); document.addEventListener('keydown', blockClicks, true);
        if (!PF.content) toast('First save will copy your current site into the database.');
      }).catch(function (e) { toast('Edit mode failed: ' + (e && e.message || e), true); });
    },
    exit: exit, upload: upload
  };
})();
