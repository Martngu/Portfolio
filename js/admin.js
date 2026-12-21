/* admin.js — owner-only UI: hidden green login tab, login/register modal, "Edit mode" nav tab.
   Editor code (js/editor.js) is only downloaded after a successful login + clicking Edit mode. */
(function () {
  'use strict';
  var state = { registered: true, loggedIn: false, email: null, needsCode: false };

  function api(path, method, body, raw) {
    var o = { method: method || 'GET', credentials: 'same-origin', headers: { 'X-Requested-With': 'portfolio' } };
    if (raw) { o.body = raw.body; o.headers['content-type'] = raw.type; }
    else if (body !== undefined) { o.body = JSON.stringify(body); o.headers['content-type'] = 'application/json'; }
    return fetch(path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error(d.error || 'Request failed'); e.status = r.status; throw e; }
        return d;
      });
    });
  }
  window.PortfolioAPI = api;

  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /* ---------- secret green tab ---------- */
  var tab;
  function buildTab() {
    tab = h('button', 'admin-tab'); tab.type = 'button'; tab.setAttribute('aria-label', 'Owner login');
    tab.appendChild(h('span', 'admin-tab__label', 'Login'));
    tab.addEventListener('click', openAuth);
    document.body.appendChild(tab);
  }

  /* ---------- login / register modal ---------- */
  function openAuth() {
    var register = !state.registered;
    var ov = h('div', 'admin-overlay'); var box = h('form', 'admin-modal'); box.noValidate = true;
    box.appendChild(h('h2', '', register ? 'First-time setup' : 'Owner login'));
    if (register) box.appendChild(h('p', 'admin-hint', 'Create the one and only owner account. Registration closes permanently afterwards.'));
    function field(label, type, name, ac) {
      var l = h('label', 'admin-field'); l.appendChild(h('span', '', label));
      var i = h('input'); i.type = type; i.name = name; i.autocomplete = ac; i.required = true; l.appendChild(i); box.appendChild(l); return i;
    }
    var email = field('Email', 'email', 'email', 'username');
    var pass = field('Password' + (register ? ' (min. 10 characters)' : ''), 'password', 'password', register ? 'new-password' : 'current-password');
    var code = register && state.needsCode ? field('Setup code', 'password', 'code', 'off') : null;
    var err = h('p', 'admin-error'); err.setAttribute('role', 'alert'); box.appendChild(err);
    var row = h('div', 'admin-row');
    var cancel = h('button', 'admin-btn admin-btn--ghost', 'Cancel'); cancel.type = 'button';
    var go = h('button', 'admin-btn', register ? 'Create account' : 'Log in'); go.type = 'submit';
    row.appendChild(cancel); row.appendChild(go); box.appendChild(row);
    ov.appendChild(box); document.body.appendChild(ov); email.focus();
    function close() { ov.remove(); document.removeEventListener('keydown', esc); }
    function esc(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', esc);
    cancel.addEventListener('click', close);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); });
    box.addEventListener('submit', function (e) {
      e.preventDefault(); err.textContent = ''; go.disabled = true;
      api('/api/auth/' + (register ? 'register' : 'login'), 'POST',
        { email: email.value, password: pass.value, code: code ? code.value : undefined })
        .then(function () { close(); return refresh(); })
        .then(function () { enterIfRequested(true); })
        .catch(function (x) { err.textContent = x.message; go.disabled = false; });
    });
  }

  /* ---------- nav: "Edit mode" tab (visible only when logged in) ---------- */
  function syncNav() {
    document.querySelectorAll('[data-admin-nav]').forEach(function (n) { n.remove(); });
    if (tab) tab.hidden = state.loggedIn;
    if (!state.loggedIn) return;
    document.querySelectorAll('a.navbar__link[data-nav="contact"]').forEach(function (a) {
      var li = a.closest('li'); if (!li) return;
      var n = li.cloneNode(false); n.setAttribute('data-admin-nav', '');
      var l = h('a', 'navbar__link admin-nav-link', 'Edit mode'); l.href = '#'; l.setAttribute('role', 'button');
      l.addEventListener('click', function (e) { e.preventDefault(); toggleEdit(); });
      n.appendChild(l); li.parentNode.insertBefore(n, li.nextSibling);
    });
  }

  function onHome() { return !!document.querySelector('.tab-bar'); }
  function toggleEdit() {
    if (window.PortfolioProject) {
      if (window.PortfolioProjectEditor && document.body.classList.contains('is-editing-page')) { window.PortfolioProjectEditor.exit(); return; }
      loadScript('/js/editor.js').then(function () { return loadScript('/js/project-editor.js'); }).then(function () { window.PortfolioProjectEditor.enter(state, api); }); return;
    }
    if (!onHome() && !document.getElementById('project')) {       // About / Contact: edit text, images and buttons in place
      loadScript('/js/editor.js').then(function () { return loadScript('/js/page-editor.js'); }).then(function () { window.PortfolioPageEdit.enterPage(state, api); }); return;
    }
    if (!onHome()) { location.href = '/?edit=1'; return; }
    if (document.body.classList.contains('is-editing')) { window.PortfolioEditor && window.PortfolioEditor.exit(); return; }
    loadEditor().then(function () { return loadScript('/js/page-editor.js'); }).then(function () { window.PortfolioEditor.enter(state, api); });
  }
  var scripts = {};
  function loadScript(src) {
    if (scripts[src]) return scripts[src];
    return (scripts[src] = new Promise(function (res, rej) { var t = document.createElement('script'); t.src = src; t.onload = res; t.onerror = function () { delete scripts[src]; rej(); }; document.head.appendChild(t); }));
  }
  var editorP;
  function loadEditor() {
    if (editorP) return editorP;
    editorP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = '/js/editor.js'; s.onload = res; s.onerror = function () { editorP = null; rej(); };
      document.head.appendChild(s);
    });
    return editorP;
  }
  function enterIfRequested(force) {
    if (state.loggedIn && (onHome() || window.PortfolioProject || !document.getElementById('project')) && (force || /[?&]edit=1/.test(location.search))) toggleEdit();
  }

  function refresh() {
    return api('/api/auth/status').then(function (s) { state = s; syncNav(); }).catch(function () {});
  }

  window.PortfolioAdmin = { api: api, logout: function () { return api('/api/auth/logout', 'POST').then(function () { location.href = location.pathname; }); }, loadEditor: loadEditor };

  function init() { buildTab(); refresh().then(function () { enterIfRequested(false); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
