/* changelog.js — owner-only history of every Save (like git log). Restore any earlier version. */
(function () {
  'use strict';
  var root = document.getElementById('project');
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function api(url, method, body) {
    return fetch(url, { method: method || 'GET', credentials: 'same-origin', headers: { 'x-requested-with': 'portfolio', 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) { var e = new Error(d.error || 'Request failed'); e.status = r.status; throw e; } return d; }); });
  }
  function draw(d) {
    root.textContent = '';
    var head = h('header', 'pp-head'); head.appendChild(h('h1', '', 'Change log'));
    head.appendChild(h('p', 'pp-lead', 'Every time you press Save, a version is recorded here (last 60). Restore puts an older version back live.')); root.appendChild(head);
    var list = h('div', 'cl-list');
    if (!d.entries.length) list.appendChild(h('p', 'pp-text', 'No saves recorded yet.'));
    d.entries.forEach(function (e, i) {
      var box = h('section', 'cl-item' + (i === 0 ? ' cl-current' : ''));
      var top = h('div', 'cl-top');
      top.appendChild(h('strong', '', '#' + e.id + (i === 0 ? ' — current' : '')));
      top.appendChild(h('time', '', new Date(e.created_at * 1000).toLocaleString()));
      box.appendChild(top);
      var ul = h('ul', 'cl-sum'); String(e.summary).split('\n').forEach(function (l) { if (l.trim()) ul.appendChild(h('li', '', l)); }); box.appendChild(ul);
      if (i > 0) {
        var b = h('button', 'pp-btn pp-btn--ghost', 'Restore this version'); b.type = 'button';
        b.onclick = function () {
          if (!confirm('Put version #' + e.id + ' live? (Your current version stays in this log, so you can undo.)')) return;
          b.disabled = true; api('/api/changelog', 'POST', { restore: e.id }).then(load).catch(function (x) { b.disabled = false; alert(x.message); });
        };
        box.appendChild(b);
      }
      list.appendChild(box);
    });
    root.appendChild(list);
  }
  function load() {
    api('/api/changelog').then(draw).catch(function (e) {
      root.textContent = '';
      root.appendChild(h('p', 'pp-text', e.status === 401 ? 'Please log in first (green strip at the left edge of the home page), then reload this page.' : 'Could not load the change log: ' + e.message));
    });
  }
  load();
})();
