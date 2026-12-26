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
  await assert.rejects(hero.read(encode(xml('PathOfBuilding'))), /PoE1/);
  await assert.rejects(hero.read('https://pobb.in/x'), /pas un lien/);
  await assert.rejects(hero.read(encode(xml('PathOfBuilding2')).slice(0, 200)), /incomplet/);
});
