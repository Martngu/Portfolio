/* admin.js — owner-only UI: hidden green login tab, login/register modal, "Edit mode" nav tab.
   Editor code (js/editor.js) is only downloaded after a successful login + clicking Edit mode. */
(function () {
  'use strict';
  var V = '5.29';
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
    if (!register) {
      var forgot = h('button', 'admin-link', 'Forgot password?'); forgot.type = 'button';
      forgot.addEventListener('click', function () { var typed = email.value; close(); openReset(typed); });
      box.appendChild(forgot);
    }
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

  /* ---------- forgot password: emailed one-time code, or the setup code ---------- */
  function openReset(prefill) {
    var ov = h('div', 'admin-overlay'); var box = h('form', 'admin-modal'); box.noValidate = true;
    box.appendChild(h('h2', '', 'Reset password'));
    box.appendChild(h('p', 'admin-hint', 'Get a code by email, or type your Cloudflare setup code. Then choose a new password.'));
    function field(label, type, ac) {
      var l = h('label', 'admin-field'); l.appendChild(h('span', '', label));
      var i = h('input'); i.type = type; i.autocomplete = ac; l.appendChild(i); box.appendChild(l); return i;
    }
    var email = field('Email', 'email', 'username'); email.value = prefill || '';
    var send = h('button', 'admin-btn admin-btn--ghost', 'Email me a code'); send.type = 'button'; box.appendChild(send);
    var code = field('Reset code or setup code', 'text', 'off');
    var next = field('New password (min. 10 characters)', 'password', 'new-password');
    var msg = h('p', 'admin-error'); msg.setAttribute('role', 'alert'); box.appendChild(msg);
    var row = h('div', 'admin-row');
    var cancel = h('button', 'admin-btn admin-btn--ghost', 'Cancel'); cancel.type = 'button';
    var go = h('button', 'admin-btn', 'Set new password'); go.type = 'submit';
    row.appendChild(cancel); row.appendChild(go); box.appendChild(row);
    ov.appendChild(box); document.body.appendChild(ov); email.focus();
    function close() { ov.remove(); document.removeEventListener('keydown', esc); }
    function esc(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', esc);
    cancel.addEventListener('click', close);
    send.addEventListener('click', function () {
      msg.textContent = ''; send.disabled = true;
      api('/api/auth/forgot', 'POST', { email: email.value })
        .then(function () { msg.textContent = 'If that is the owner address, a code is on its way (check spam). It lasts 15 minutes.'; })
        .catch(function (x) { msg.textContent = x.message; })
        .then(function () { send.disabled = false; });
    });
    box.addEventListener('submit', function (e) {
      e.preventDefault(); msg.textContent = ''; go.disabled = true;
      api('/api/auth/reset', 'POST', { email: email.value, code: code.value, next: next.value })
        .then(function () { close(); return refresh(); })
        .then(function () { enterIfRequested(true); })
        .catch(function (x) { msg.textContent = x.message; go.disabled = false; });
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
      n.appendChild(l); accountMenu(n); li.parentNode.insertBefore(n, li.nextSibling);
    });
  }

  /* ---------- account menu: hover "Edit mode" (or press ▾) ---------- */
  function accountMenu(li) {
    li.classList.add('admin-acct');
    var more = h('button', 'admin-caret', '▾'); more.type = 'button'; more.setAttribute('aria-label', 'Account menu'); more.setAttribute('aria-expanded', 'false');
    var drop = h('div', 'admin-menu'), box = h('div', 'admin-menu__box');
    box.appendChild(h('div', 'admin-menu__who', state.email || ''));
    function close() { li.classList.remove('open'); more.setAttribute('aria-expanded', 'false'); }
    [['Change email', openEmail], ['Change password', openPassword], ['Log out', logout]].forEach(function (item) {
      var b = h('button', 'admin-menu__item', item[0]); b.type = 'button';
      b.addEventListener('click', function () { close(); b.blur(); item[1](); });
      box.appendChild(b);
    });
    more.addEventListener('click', function () { var on = li.classList.toggle('open'); more.setAttribute('aria-expanded', String(on)); });
    li.addEventListener('keydown', function (e) { if (e.key === 'Escape') { close(); document.activeElement.blur(); } });
    document.addEventListener('click', function (e) { if (!li.contains(e.target)) close(); });
    drop.appendChild(box); li.appendChild(more); li.appendChild(drop);
  }
  function accountForm(title, hint, fields, action, submit) {
    var ov = h('div', 'admin-overlay'), box = h('form', 'admin-modal'); box.noValidate = true;
    box.appendChild(h('h2', '', title)); if (hint) box.appendChild(h('p', 'admin-hint', hint));
    var inputs = fields.map(function (f) {
      var l = h('label', 'admin-field'); l.appendChild(h('span', '', f[0]));
      var i = h('input'); i.type = f[1]; i.autocomplete = f[2]; l.appendChild(i); box.appendChild(l); return i;
    });
    var err = h('p', 'admin-error'); err.setAttribute('role', 'alert'); box.appendChild(err);
    var row = h('div', 'admin-row');
    var cancel = h('button', 'admin-btn admin-btn--ghost', 'Cancel'); cancel.type = 'button';
    var go = h('button', 'admin-btn', action); go.type = 'submit';
    row.appendChild(cancel); row.appendChild(go); box.appendChild(row);
    ov.appendChild(box); document.body.appendChild(ov); inputs[0].focus();
    function close() { ov.remove(); document.removeEventListener('keydown', esc); }
    function esc(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', esc); cancel.addEventListener('click', close);
    box.addEventListener('submit', function (e) {
      e.preventDefault(); err.textContent = ''; go.disabled = true;
      submit(inputs.map(function (i) { return i.value; }))
        .then(function (done) { close(); note(done); })
        .catch(function (x) { err.textContent = x.message; go.disabled = false; });
    });
  }
  function note(text) { var t = h('div', 'ed-toast', text); document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3500); }
  function openEmail() {
    accountForm('Change email', 'You will log in with the new address from now on. Check the spelling: a typo would lock you out.',
      [['New email', 'email', 'off'], ['New email again', 'email', 'off'], ['Current password', 'password', 'current-password']], 'Change email',
      function (v) {
        if (v[0].trim().toLowerCase() !== v[1].trim().toLowerCase()) return Promise.reject(new Error('The two email addresses do not match.'));
        return api('/api/auth/email', 'POST', { email: v[0], current: v[2] }).then(function (r) { return refresh().then(function () { return 'Email changed to ' + r.email; }); });
      });
  }
  function openPassword() {
    accountForm('Change password', '', [['Current password', 'password', 'current-password'], ['New password (min. 10 characters)', 'password', 'new-password']], 'Change password',
      function (v) { return api('/api/auth/password', 'POST', { current: v[0], next: v[1] }).then(function () { return 'Password changed ✓'; }); });
  }
  function logout() {
    if (document.querySelector('.ed-bar__state.dirty')) {
      if (!confirm('Unsaved changes will be lost. Log out?')) return;
      window.addEventListener('beforeunload', function (e) { e.stopImmediatePropagation(); }, true);   // already asked
    }
    setEditing(false);
    api('/api/auth/logout', 'POST').then(function () { location.href = location.pathname; }).catch(function (x) { note('Could not log out: ' + x.message); });
  }

  function setEditing(on) { try { if (on) sessionStorage.setItem('pf-editing', '1'); else sessionStorage.removeItem('pf-editing'); } catch (e) {} }
  function wasEditing() { try { return sessionStorage.getItem('pf-editing') === '1'; } catch (e) { return false; } }
  function onHome() { return !!document.querySelector('.tab-bar'); }
  function toggleEdit() {
    if (!/^\/changelog/.test(location.pathname)) setEditing(true);   // exit paths clear it again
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
    return (scripts[src] = new Promise(function (res, rej) { var t = document.createElement('script'); t.src = src + '?v=' + V; t.onload = res; t.onerror = function () { delete scripts[src]; rej(); }; document.head.appendChild(t); }));
  }
  var editorP;
  function loadEditor() {
    if (editorP) return editorP;
    editorP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = '/js/editor.js?v=' + V; s.onload = res; s.onerror = function () { editorP = null; rej(); };
      document.head.appendChild(s);
    });
    return editorP;
  }
  function enterIfRequested(force) {
    if (/^\/changelog/.test(location.pathname)) return;
    if (state.loggedIn && (onHome() || window.PortfolioProject || !document.getElementById('project')) && (force || wasEditing() || /[?&]edit=1/.test(location.search))) toggleEdit();
  }

  function refresh() {
    return api('/api/auth/status').then(function (s) { state = s; syncNav(); }).catch(function () {});
  }

  window.PortfolioAdmin = { api: api, setEditing: setEditing, loadEditor: loadEditor };

  window.addEventListener('pageshow', function (e) { if (e.persisted && wasEditing()) location.reload(); });   // browser Back button
  function init() { buildTab(); refresh().then(function () { enterIfRequested(false); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
