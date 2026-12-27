import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateSync, gunzipSync } from 'node:zlib';

/** The page's scripts are classic browser scripts that also export themselves through module.exports. */
function load(name: string) {
  const module = { exports: {} as any };
  new Function('module', readFileSync(new URL(`../public/poe2/${name}.js`, import.meta.url), 'utf8'))(module);
  return module.exports;
}
const guides = load('build-parser'), trade = load('trade'), hero = load('pob');

test('guide text becomes clean stats with their minimum and section', () => {
  assert.equal(guides.stripMarkup('<rgb(1, 2, 3)>{<b>{<m>{Arc (Dex Base)}}}'), 'Arc (Dex Base)');
  const { stats } = guides.parseSlotText('<b>{Required:}\r\n1. Pseudo +#% total Resistance\r\n2. 2% to Cold Resistance\r\n<b>{Optional:}\r\n1. Allocates #');
  assert.deepEqual(stats.map((s: any) => [s.text, s.min, s.pseudo, s.section, s.anoint]), [
    ['+#% total Resistance', null, true, 'required', false],
    ['#% to Cold Resistance', 2, false, 'required', false],
    ['Allocates #', null, false, 'optional', true],
  ]);
  assert.throws(() => guides.parseBuild('{"a":1}'));
  assert.throws(() => guides.parseBuild('{"name":"x"}'));
});

test('a trade link carries its whole search query', async () => {
  const query = { query: { status: { option: 'available' }, type: 'Kamasan Tiara' }, sort: { price: 'asc' } };
  const url: string = await trade.buildUrl(query, 'Conquerors of Wraeclast');
  assert.match(url, /^https:\/\/www\.pathofexile\.com\/trade2\/search\/poe2\/Conquerors%20of%20Wraeclast\//);
  assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(url.split('/').pop()!, 'base64url')).toString()), query);
});

test('the total budget minus what is spent is shared between the items still to buy', () => {
  const slots = [{ key: 'a', weight: 3 }, { key: 'b', weight: 1 }, { key: 'c', weight: 2 }, { key: 'd', weight: 5 }];
  const prefs = { c: { paid: 20 }, d: { keep: true, paid: 50 } };
  assert.equal(guides.spentOf(slots, prefs), 20);
  assert.deepEqual(guides.splitBudget(slots, 100, prefs), { a: 60, b: 20, c: 0, d: 0 });
  assert.deepEqual(guides.splitBudget(slots, 10, prefs), { a: 0, b: 0, c: 0, d: 0 });
  assert.deepEqual([12.9, 9.99, 0.57, 0.3, 0.01].map(trade.maxPrice), [12, 9.9, 0.5, 0.3, 0.1]);
});

test('every search gets its maximum price, uniques included', () => {
  const base = { type: 'Helm', base: 'Kamasan Tiara', stats: [] };
  const opts = { level: 72, status: 'available', checked: [], exactBase: true };
  const price = (slot: object, more: object) => trade.buildQuery(slot, { ...opts, ...more }).query.filters.trade_filters?.filters.price;
  assert.deepEqual(price(base, { price: 12.9, currency: 'exalted' }), { max: 12 });
  assert.deepEqual(price({ ...base, unique: 'Headhunter' }, { price: 2, currency: 'divine' }), { max: 2, option: 'divine' });
  assert.deepEqual(price(base, { price: 40, currency: 'chaos' }), { max: 40, option: 'chaos' });
  assert.equal(price(base, { price: 0, currency: 'exalted' }), undefined);
});

test('looser searches keep the price and the top stat, and ask for one stat less each time', () => {
  const stats = ['# to maximum Life', '#% to Fire Resistance', '#% to Cold Resistance'].map(text => ({ text, min: null }));
  const slot = { type: 'Helm', base: 'Kamasan Tiara', stats };
  const opts = { level: 72, status: 'available', checked: [0, 1, 2], exactBase: true, mins: { 0: 85 }, price: 10, currency: 'exalted' };
  const steps = trade.looser(slot, opts);
  assert.deepEqual(steps.map((s: any) => s.label), ['All 3 stats, any base', '2 of 3 stats', 'Top stat only']);
  const queries = steps.map((s: any) => trade.buildQuery(s.slot, s.opts).query);
  for (const query of queries) {
    assert.equal(query.type, undefined);
    assert.deepEqual(query.filters.trade_filters.filters.price, { max: 10 });
    assert.equal(query.stats[0].filters[0].id, trade.statId(stats[0]));
    assert.equal(query.stats[0].filters[0].value, undefined);
  }
  assert.deepEqual(queries.map((q: any) => q.stats.map((g: any) => [g.type, g.filters.length, g.value?.min])), [
    [['and', 3, undefined]], [['and', 1, undefined], ['count', 2, 1]], [['and', 1, undefined]],
  ]);
  const [rare] = trade.looser({ ...slot, unique: 'Goldrim' }, opts);
  assert.equal(trade.buildQuery(rare.slot, rare.opts).query.name, undefined);
});

const encode = (xml: string) => deflateSync(Buffer.from(xml)).toString('base64url');
const xml = (root: string) => `<?xml version="1.0"?><${root}><Build level="72" className="Ranger" ascendClassName="Deadeye"></Build><Items activeItemSet="2">
<Item id="1">\nRarity: RARE\nTest &amp; Arc\nDualstring Bow\nImplicits: 1\n{enchant}{rune}30% increased Physical Damage\nAdds 10 to 20 Physical Damage\n{range:0.5}(40-60)% increased Physical Damage\n</Item>
<Item id="2">\nRarity: RARE\nCasque\nKamasan Tiara\nImplicits: 0\n+85 to maximum Life\n+30% to Fire Resistance\n+10% to all Elemental Resistances\n-5% to Chaos Resistance\n</Item>
<ItemSet id="1"><Slot name="Helmet" itemId="1"/></ItemSet><ItemSet id="2"><Slot name="Weapon 1" itemId="1"/><Slot itemId="2" name="Helmet"/></ItemSet></Items></${root}>`;

test('a Path of Building 2 code gives the level, class and equipped item values', async () => {
  const read = await hero.read(encode(xml('PathOfBuilding2')));
  assert.deepEqual([read.level, read.cls, Object.keys(read.items)], [72, 'Deadeye', ['Weapon 1', 'Helmet']]);
  const { 'Weapon 1': bow, Helmet: helmet } = read.items;
  assert.equal(bow.name, 'Test & Arc');
  assert.equal(hero.valueOf({ text: 'Adds # to # Physical Damage' }, bow), 15);
  assert.equal(hero.valueOf({ text: '#% increased Physical Damage' }, bow), 50); // the rune is not counted
  assert.equal(hero.valueOf({ text: '# to maximum Life' }, helmet), 85);
  assert.equal(hero.valueOf({ text: '+#% total Resistance', pseudo: true }, helmet), 55);
  assert.deepEqual(hero.extras([{ text: '# to maximum Life' }], helmet), ['+30% to Fire Resistance', '+10% to all Elemental Resistances', '-5% to Chaos Resistance']);
  await assert.rejects(hero.read(encode(xml('PathOfBuilding'))), /PoE1/);
  await assert.rejects(hero.read('https://pobb.in/x'), /not a link/);
  await assert.rejects(hero.read(encode(xml('PathOfBuilding2')).slice(0, 200)), /incomplete/);
});

test('a share is converted before it is rounded, and purchases keep the currency they were paid in', () => {
  assert.deepEqual(trade.capFor(0.032, 'divine', { divine: 1000 }), { price: 32, currency: 'exalted', every: true });
  assert.deepEqual(trade.capFor(2, 'divine', {}), { price: 2, currency: 'divine', every: false });
  const slots = [{ key: 'helmet' }, { key: 'ring' }];
  const prefs = { helmet: { paid: 20, paidIn: 'exalted' }, ring: { paid: 1, paidIn: 'divine' } };
  const known = guides.convertPaid(slots, prefs, 'divine', { divine: 100 });
  assert.equal(guides.spentOf(slots, known.prefs), 1.2);
  assert.deepEqual(known.unknown, []);
  const unknown = guides.convertPaid(slots, prefs, 'exalted', {});
  assert.equal(guides.spentOf(slots, unknown.prefs), 20);
  assert.deepEqual(unknown.unknown, [{ paid: 1, paidIn: 'divine' }]);
});
