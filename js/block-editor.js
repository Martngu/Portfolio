/* block-editor.js — block-based page builder UI used inside the card drawer (M6).
   PortfolioBlocks.mount(host, detail, onChange, upload, h) edits detail.blocks in place. */
(function () {
  'use strict';
  var TYPES = [['heading', 'Heading'], ['text', 'Text'], ['image', 'Image'], ['gallery', 'Image gallery'], ['video', 'YouTube video'],
               ['button', 'Button / link'], ['list', 'Bullet list'], ['quote', 'Quote'], ['divider', 'Divider']];

  function mount(host, detail, onChange, upload, h) {
    detail.blocks = detail.blocks || [];
    function field(parent, label, value, set, o) {
      o = o || {}; var l = h('label', 'admin-field'); l.appendChild(h('span', '', label));
      var i = h(o.multiline ? 'textarea' : 'input'); if (o.multiline) i.rows = o.rows || 4;
      i.value = value == null ? '' : value; i.addEventListener('input', function () { set(i.value); onChange(); });
      l.appendChild(i); parent.appendChild(l); return i;
    }
    function pick(parent, label, accept, onUrl) {
      var b = h('button', 'admin-btn admin-btn--ghost ed-small', label); b.type = 'button';
      b.onclick = function () { upload(accept, onUrl); }; parent.appendChild(b);
    }

    function draw() {
      host.textContent = '';
      detail.blocks.forEach(function (b, i) {
        var box = h('div', 'ed-btnbox'); box.appendChild(h('strong', '', (TYPES.filter(function (t) { return t[0] === b.type; })[0] || [0, b.type])[1]));
        if (b.type === 'heading') field(box, 'Heading text', b.text, function (v) { b.text = v; });
        if (b.type === 'text') field(box, 'Text (blank line = new paragraph)', b.text, function (v) { b.text = v; }, { multiline: true, rows: 6 });
        if (b.type === 'quote') { field(box, 'Quote', b.text, function (v) { b.text = v; }, { multiline: true, rows: 3 }); field(box, 'Who said it (optional)', b.cite, function (v) { b.cite = v; }); }
        if (b.type === 'image') {
          var u = field(box, 'Image URL', b.src, function (v) { b.src = v; });
          pick(box, 'Upload image', 'image/*', function (url) { b.src = url; u.value = url; onChange(); });
          field(box, 'Alt text', b.alt, function (v) { b.alt = v; }); field(box, 'Caption', b.caption, function (v) { b.caption = v; });
        }
        if (b.type === 'gallery') {
          var g = field(box, 'Image URLs (one per line)', (b.images || []).join('\n'), function (v) { b.images = v.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); }, { multiline: true, rows: 4 });
          pick(box, 'Upload & add image', 'image/*', function (url) { b.images = (b.images || []).concat(url); g.value = b.images.join('\n'); onChange(); });
        }
        if (b.type === 'video') field(box, 'YouTube link or ID', b.url, function (v) { b.url = v; });
        if (b.type === 'button') {
          field(box, 'Label', b.label, function (v) { b.label = v; });
          var bu = field(box, 'URL', b.url, function (v) { b.url = v; });
          pick(box, 'Upload file (PDF/zip)', '.pdf,.zip,image/*', function (url) { b.url = url; b.download = true; bu.value = url; onChange(); });
          var dl = h('label', 'ed-check'); var cb = h('input'); cb.type = 'checkbox'; cb.checked = b.download === true;
          cb.onchange = function () { b.download = cb.checked; onChange(); }; dl.appendChild(cb); dl.appendChild(document.createTextNode(' Download link')); box.appendChild(dl);
        }
        if (b.type === 'list') field(box, 'Items (one per line)', (b.items || []).join('\n'), function (v) { b.items = v.split('\n').filter(function (x) { return x.trim(); }); }, { multiline: true, rows: 5 });
        var r = h('div', 'admin-row');
        [['↑', -1], ['↓', 1]].forEach(function (d) { var x = h('button', 'admin-btn admin-btn--ghost ed-small', d[0]); x.type = 'button';
          x.onclick = function () { var j = i + d[1]; if (j < 0 || j >= detail.blocks.length) return; detail.blocks.splice(j, 0, detail.blocks.splice(i, 1)[0]); onChange(); draw(); }; r.appendChild(x); });
        var rm = h('button', 'admin-btn admin-btn--danger ed-small', 'Remove'); rm.type = 'button';
        rm.onclick = function () { detail.blocks.splice(i, 1); onChange(); draw(); }; r.appendChild(rm); box.appendChild(r); host.appendChild(box);
      });
      var row = h('div', 'ed-urlrow'); var l = h('label', 'admin-field'); l.appendChild(h('span', '', 'Add block')); var s = h('select');
      s.appendChild(h('option', '', 'Choose type…')).value = ''; TYPES.forEach(function (t) { var o = h('option', '', t[1]); o.value = t[0]; s.appendChild(o); });
      s.onchange = function () { if (!s.value) return; var nb = { type: s.value }; if (s.value === 'gallery') nb.images = []; if (s.value === 'list') nb.items = [];
        detail.blocks.push(nb); onChange(); draw(); };
      l.appendChild(s); row.appendChild(l); host.appendChild(row);
      var pv = h('a', 'admin-btn admin-btn--ghost ed-small', 'Preview page ↗ (save first)'); pv.href = '/p/' + encodeURIComponent(detail.slug || ''); pv.target = '_blank'; pv.rel = 'noopener'; host.appendChild(pv);
    }
    draw();
  }
  window.PortfolioBlocks = { mount: mount };
})();
