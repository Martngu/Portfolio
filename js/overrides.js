/* overrides.js — applies the owner's text / link / image edits to static pages (home hero, About, Contact).
   Edits are stored in content.overrides[page][key]; a key is "<tag>:<n>" = n-th such element inside <main>. Public + owner. */
(function () {
  'use strict';
  var SKIP = '.navbar,nav,.ed-bar,.ed-dlg,.ed-ov,.ed-pop,.modal-overlay,.tab-bar,.tab-panel,.card-grid,.composition-header__role,script,style,noscript,svg,[class*="admin-"],[id^="admin"],[class*="toast"]';
  var INLINE = /^(SPAN|STRONG|EM|B|I|BR|MARK|SMALL|U)$/;
  function page() { var p = location.pathname.replace(/\/+$/, '').replace(/\.html$/, '').split('/').pop(); return p || 'index'; }
  function safeUrl(u) { u = String(u || '').trim(); return u && !/^(javascript|data|vbscript):/i.test(u) ? u : ''; }
  function isTextLeaf(el) {
    if (!el.textContent.trim() || el.closest('a,button')) return false;
    var d = el.querySelectorAll('*'); for (var i = 0; i < d.length; i++) if (!INLINE.test(d[i].tagName)) return false; return true;
  }
  function items() {
    var r = document.querySelector('main') || document.body, counts = {}, out = [];
    r.querySelectorAll('h1,h2,h3,h4,h5,p,li,figcaption,blockquote,dt,dd,a,img,span,div').forEach(function (el) {
      if (el.closest(SKIP)) return;
      var tag = el.tagName.toLowerCase(), key = tag + ':' + (counts[tag] = (counts[tag] == null ? 0 : counts[tag] + 1)), kind = null;
      if (tag === 'img') kind = 'img'; else if (tag === 'a') kind = 'link'; else if (isTextLeaf(el)) kind = 'text';
      if (kind) out.push({ el: el, key: key, kind: kind });
    });
    return out;
  }
  function linkText(a) { var n = a.childNodes, t = null; for (var i = 0; i < n.length; i++) if (n[i].nodeType === 3 && n[i].nodeValue.trim()) t = n[i]; return t; }
  function setText(el, v) {   // keeps the styled words (green highlights, italics) that the page already had
    if (!el.__marks) el.__marks = Array.prototype.filter.call(el.children, function (c) { return c.tagName !== 'BR' && c.textContent.trim(); }).map(function (c) { return c.cloneNode(true); });
    el.textContent = v; if (/\n/.test(v)) el.style.whiteSpace = 'pre-line';
    var from = el.firstChild;   // highlights are in page order, so only search after the previous one
    el.__marks.forEach(function (m) {
      var re = new RegExp(m.textContent.trim().split(/\s+/).map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('\\s+'));
      for (var n = from; n; n = n.nextSibling) {
        var hit = n.nodeType === 3 && re.exec(n.nodeValue); if (!hit) continue;
        var mid = n.splitText(hit.index), rest = mid.splitText(hit[0].length), c = m.cloneNode(false); c.textContent = hit[0];
        el.replaceChild(c, mid); from = rest; return;
      }
    });
  }
  function applyOne(it, v) {
    var el = it.el;
    if (it.kind === 'text' && v.t != null) setText(el, v.t);
    if (it.kind === 'link') {
      if (v.t != null) { var tn = linkText(el); if (tn) tn.nodeValue = ' ' + v.t + ' '; else if (!el.children.length) el.textContent = v.t; }
      if (v.href) { var h = safeUrl(v.href); if (h) el.setAttribute('href', h); }
    }
    if (it.kind === 'img') {
      if (v.src) { var s = safeUrl(v.src); if (s) { el.removeAttribute('srcset'); el.removeAttribute('sizes'); el.src = s; var pic = el.closest('picture'); if (pic) pic.querySelectorAll('source').forEach(function (x) { x.remove(); }); } }
      if (v.alt != null) el.alt = v.alt;
    }
  }
  function apply(map) { items().forEach(function (it) { if (map[it.key]) applyOne(it, map[it.key]); }); }
  window.PortfolioOverrides = { page: page, items: items, apply: apply, applyOne: applyOne, linkText: linkText, safeUrl: safeUrl };
  function early() {
    try {
      var c = JSON.parse(localStorage.getItem('pf-img:' + page()) || '{}');
      items().forEach(function (it) { if (it.kind === 'img' && c[it.key]) applyOne(it, c[it.key]); });
    } catch (e) {}
  }
  function keep(o) { try { var c = {}; items().forEach(function (it) { if (it.kind === 'img' && o[it.key]) c[it.key] = o[it.key]; }); localStorage.setItem('pf-img:' + page(), JSON.stringify(c)); } catch (e) {} }
  function run() {
    early();
    fetch('/api/content', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var o = d && d.content && d.content.overrides && d.content.overrides[page()]; if (o) apply(o); keep(o || {});
    }).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
