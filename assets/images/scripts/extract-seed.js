// One-off: converts the static cards in index.html into seed/content.json.
const fs = require('fs'); const cheerio = require('cheerio');
const $ = cheerio.load(fs.readFileSync('index.html', 'utf8'));
const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
const slug = (s) => clean(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const tabs = []; $('.tab-btn').each((_, b) => tabs.push({ id: $(b).attr('data-tab'), label: clean($(b).text()) }));
const cards = []; const used = new Set();
$('.tab-panel').each((_, p) => {
  const tab = $(p).attr('data-panel');
  $(p).find('article.card').each((_, a) => {
    const c = $(a); const d = (k) => c.attr('data-' + k) || '';
    let id = slug(c.find('.card__title').text()) || 'card'; let n = 2; const base = id; while (used.has(id)) id = base + '-' + n++; used.add(id);
    const ext = d('ext-link');
    cards.push({
      id, tab, style: c.hasClass('card--composing') ? 'composing' : 'project', comingSoon: c.hasClass('card--coming-soon'),
      title: clean(c.find('.card__title').text()), desc: clean(c.find('.card__desc').text()),
      tag: clean(c.find('.card__tag').text()), date: clean(c.find('.card__date').text()),
      thumb: c.find('.card__thumb-img').attr('src') || '', thumbAlt: c.find('.card__thumb-img').attr('alt') || '',
      modal: { title: d('modal-title'), tag: d('modal-tag'), date: d('modal-date'), role: d('modal-role'), platform: d('modal-platform'),
        team: d('modal-team'), duration: d('modal-duration'), programs: d('modal-programs'), overview: d('modal-overview'),
        contributions: d('modal-contributions') ? d('modal-contributions').split('|') : [] },
      youtube: d('youtube'),
      buttons: ext ? [{ type: 'link', label: clean(d('ext-label')) || 'View Project', url: ext }] : [],
      detail: { enabled: false, blocks: [] },
    });
  });
});
const heading = clean($('.composition-header__role').first().text());
fs.writeFileSync('seed/content.json', JSON.stringify({ version: 1, heading, tabs, cards }, null, 2));
console.log(tabs.length + ' tabs, ' + cards.length + ' cards');
