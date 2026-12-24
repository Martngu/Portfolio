/* page-editor.js — owner-only inline editing of the static parts of pages (hero text, profile picture, About, Contact, buttons, links).
   Click text to type; click an image to replace it; click a link/button to change its label + URL. Saved as content.overrides. */
(function () {
  'use strict';
  var O = window.PortfolioOverrides, ctx = null, pop = null, api, bar, barSave, draft, saved, dirty = false, ED, PE;
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function map() { var d = ctx.draft; d.overrides = d.overrides || {}; return (d.overrides[O.page()] = d.overrides[O.page()] || {}); }
  function set(key, patch) {
    var m = map(), e = m[key] = Object.assign(m[key] || {}, patch);
    var it = ctx.items.filter(function (x) { return x.key === key; })[0];
    if (it) Object.keys(e).forEach(function (p) { if (e[p] === it.base[p] && !(p in it.had)) delete e[p]; });
    if (!Object.keys(e).length) delete m[key];
    PE.touched = true; ctx.touch(true);
  }
  function closePop() { if (pop) { pop.remove(); pop = null; } }
  function place(el) { var r = el.getBoundingClientRect(); pop.style.top = Math.min(window.innerHeight - 230, Math.max(8, r.bottom + 8)) + 'px'; pop.style.left = Math.min(window.innerWidth - 330, Math.max(8, r.left)) + 'px'; }
  function row(label, value, onInput) {
    var l = h('label', 'admin-field'); l.appendChild(h('span', '', label)); var i = h('input'); i.type = 'text'; i.value = value || ''; i.oninput = function () { onInput(i.value); }; l.appendChild(i); pop.appendChild(l); return i;
  }
  function popup(it) {
    closePop(); pop = h('div', 'ed-pop'); var m = map()[it.key] || {};
    pop.appendChild(h('strong', '', it.kind === 'img' ? 'Image' : 'Button / link'));
    if (it.kind === 'link') {
      var tn = O.linkText(it.el);
      if (tn) row('Label', (m.t != null ? m.t : tn.nodeValue.trim()), function (v) { set(it.key, { t: v }); O.applyOne(it, { t: v }); });
      row('Link (URL, page or file)', m.href || it.el.getAttribute('href') || '', function (v) { set(it.key, { href: v }); O.applyOne(it, { href: v }); });
    } else {
      var up = h('button', 'admin-btn ed-small', 'Replace image…'); up.type = 'button';
      up.onclick = function () { ED.upload('image/*', function (u) { set(it.key, { src: u }); O.applyOne(it, { src: u }); }); }; pop.appendChild(up);
      row('Alt text (describe the image)', m.alt != null ? m.alt : it.el.alt, function (v) { set(it.key, { alt: v }); O.applyOne(it, { alt: v }); });
    }
    var ok = h('button', 'admin-btn admin-btn--ghost ed-small', 'Done'); ok.type = 'button'; ok.onclick = closePop; pop.appendChild(ok);
    document.body.appendChild(pop); place(it.el);
  }
  function onClick(e) {
    if (!ctx || ctx.paused) return;
    if (e.target.closest && e.target.closest('.ed-pop, .ed-bar, .ed-dlg, .ed-ov')) return;
    var t = e.target, hit = ctx.items.filter(function (it) { return it.kind !== 'text' && (it.el === t || it.el.contains(t)); });
    hit.sort(function (a, b) { return (a.kind === 'img' ? 0 : 1) - (b.kind === 'img' ? 0 : 1); });   // image wins over its wrapping link
    if (hit.length) { e.preventDefault(); e.stopPropagation(); popup(hit[0]); return; }
    if (!t.closest('[contenteditable]')) closePop();
    var a = t.closest && t.closest('a'); if (a && ctx.root.contains(a)) { e.preventDefault(); e.stopPropagation(); }
  }
  function attach(d, touch) {
    if (ctx) { ctx.draft = d; ctx.touch = touch; return; }
    ctx = { draft: d, touch: touch, items: O.items(), root: document.querySelector('main') || document.body };
    document.body.classList.add('pg-editing');
    ctx.items.forEach(function (it) {
      it.el.classList.add('pg-edit', 'pg-edit--' + it.kind);
      var tn = it.kind === 'link' && O.linkText(it.el);
      it.had = Object.assign({}, (((d.overrides || {})[O.page()]) || {})[it.key]);
      it.base = { t: it.kind === 'text' ? it.el.innerText.replace(/\u00a0/g, ' ') : tn ? tn.nodeValue.trim() : undefined, href: it.el.getAttribute('href'), src: it.el.getAttribute('src'), alt: it.el.getAttribute('alt') };
      if (it.kind === 'text') {
        // not "plaintext-only": the browser forces that to show the indents of the HTML source (and they got saved). Formatting is blocked below.
        it.el.setAttribute('contenteditable', 'true');
        it.el.addEventListener('beforeinput', function (e) { if (/^format|^insertFromDrop/.test(e.inputType)) e.preventDefault(); });
        it.el.setAttribute('spellcheck', 'false');
        it.el.addEventListener('input', function () { var v = it.el.innerText.replace(/\u00a0/g, ' '); if (/\n/.test(v)) it.el.style.whiteSpace = 'pre-line'; set(it.key, { t: v }); });
        it.el.addEventListener('paste', function (e) { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); });
        it.el.addEventListener('keydown', function (e) { if (e.key !== 'Enter') return; e.preventDefault(); if (e.shiftKey || it.el.tagName === 'P' || it.el.tagName === 'DIV') document.execCommand('insertLineBreak'); });
      }
    });
    document.addEventListener('click', onClick, true);
  }
  function guard(e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } }
  function btn(label, fn, cls) { var b = h('button', 'admin-btn ' + (cls || 'admin-btn--ghost') + ' ed-small', label); b.type = 'button'; b.onclick = fn; bar.appendChild(b); return b; }
  function sync() {
    var st = document.getElementById('pg-state'); if (st) { st.textContent = dirty ? 'Unsaved changes' : 'Editing page'; st.classList.toggle('dirty', dirty); }
    var v = document.getElementById('pg-ver'); if (v) v.textContent = 'v' + ED.build + (ED.getVer() != null ? ' · saved #' + ED.getVer() : '');
    if (barSave) { barSave.textContent = dirty ? 'Save changes ●' : 'Saved ✓'; barSave.classList.toggle('ed-dirty', dirty); }
  }
  function save() {
    return api('/api/content', 'PUT', draft).then(function (r) { saved = clone(draft); dirty = false; if (r && r.version != null) ED.setVer(r.version); sync(); ED.toast('Saved ✓ (version #' + ED.getVer() + ')'); })
      .catch(function (e) { ED.toast(e.status === 401 ? 'Session expired — log in again' : e.message, true); });
  }
  function leave(url) { if (dirty && !confirm('You have unsaved changes. Leave anyway?')) return; dirty = false; location.href = url; }
  PE = window.PortfolioPageEdit = {
    touched: false, attach: attach,
    pause: function (on) {   // used by "Preview as visitor": switch editing off/on without losing edits
      if (!ctx) return; ctx.paused = on; closePop(); document.body.classList.toggle('pg-editing', !on);
      ctx.items.forEach(function (it) { if (it.kind !== 'text') return; if (on) it.el.removeAttribute('contenteditable'); else { it.el.setAttribute('contenteditable', 'true'); } });
    },
    enterPage: function (state, apiFn) {     // About / Contact (pages without cards)
      if (document.body.classList.contains('is-editing-page')) { window.PortfolioAdmin.setEditing(false); leave(location.pathname); return; }
      ED = window.PortfolioEditor; api = apiFn; ED.setApi(apiFn);
      fetch('/api/content', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
        ED.setVer(d.version != null ? d.version : null);
        return d.content || fetch('/seed/content.json', { cache: 'no-store' }).then(function (r) { return r.json(); });
      }).then(function (c) {
        draft = clone(c); saved = clone(c); document.body.classList.add('is-editing-page'); ED.frame();
        bar = h('div', 'ed-bar'); var st = h('button', 'ed-bar__state', 'Editing page'); st.type = 'button'; st.id = 'pg-state'; st.onclick = function () { if (dirty) ED.review({ saved: function () { return saved; }, draft: function () { return draft; }, save: save }); }; bar.appendChild(st);
        var vr = h('span', 'ed-ver'); vr.id = 'pg-ver'; bar.appendChild(vr);
        barSave = btn('Save changes', function () { ED.review({ saved: function () { return saved; }, draft: function () { return draft; }, save: save }); }, 'ed-save'); btn('Discard', function () { if (dirty && !confirm('Throw away all unsaved changes?')) return; dirty = false; location.reload(); });
        var pvb; btn('👁 Preview as visitor', function () {
          PE.pause(true); document.body.classList.add('ed-previewing');
          pvb = ED.previewBar(function () { pvb.remove(); document.body.classList.remove('ed-previewing'); PE.pause(false); }, save);
        }, '');
        btn('🕘 Changes', function () { ED.review({ history: true, saved: function () { return saved; }, draft: function () { return draft; }, save: save }); }); btn('📊 Page weight', ED.weight); btn('Exit', function () { if (dirty && !confirm('You have unsaved changes. Leave edit mode?')) return; dirty = false; window.PortfolioAdmin.setEditing(false); location.href = location.pathname; });
        ED.setSite({ draft: function () { return draft; }, changed: function () { dirty = ED.differs(draft, saved); sync(); } });
        ED.tidy(bar, ['Changes', 'Page weight', 'Discard']);
        document.body.appendChild(bar); window.addEventListener('beforeunload', guard);
        attach(draft, function () { dirty = ED.differs(draft, saved); sync(); }); sync();
        ED.toast('Click any text to edit it. Click an image or button to change it.');
      }).catch(function (e) { window.PortfolioEditor.toast('Could not start edit mode: ' + (e && e.message || e), true); });
    }
  };
  window.addEventListener('load', function () { ED = window.PortfolioEditor; });
})();
