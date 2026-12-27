// Construit des liens vers le site trade officiel de PoE2. Aucune requête n'est envoyée :
// c'est l'utilisateur qui ouvre le lien.
// Identifiants et format du lien : d'après Path of Building PoE2 (TradeSiteStats.lua, TradeHelpers.lua).
(function (root) {
  const X = (n) => 'explicit.stat_' + n;
  // Clé : texte du guide en minuscules ; "|local" si la stat agit sur l'item lui-même.
  const STATS = {
    '# to maximum life': X(3299347043),
    '# to maximum mana': X(1050105434),
    '# to maximum energy shield': X(3489782002),
    '# to maximum energy shield|local': X(4052037485),
    '#% increased maximum energy shield': X(2482852589),
    '#% increased energy shield|local': X(4015621042),
    '# to evasion rating': X(2144192055),
    '# to evasion rating|local': X(53045048),
    '#% increased evasion rating': X(2106365538),
    '#% increased evasion rating|local': X(124859000),
    '#% increased evasion and energy shield|local': X(1999113824),
    '#% increased armour and evasion|local': X(2451402625),
    '#% increased armour and energy shield|local': X(3321629045),
    '#% increased armour, evasion and energy shield|local': X(3523867985),
    '# to strength': X(4080418644),
    '# to dexterity': X(3261801346),
    '# to intelligence': X(328541901),
    '# to spirit': X(3981240776),
    '# to level of all projectile skills': X(1202301673),
    '#% to fire resistance': X(3372524247),
    '#% to cold resistance': X(4220027924),
    '#% to lightning resistance': X(1671376347),
    '#% to chaos resistance': X(2923486259),
    '#% to all elemental resistances': X(2901986750),
    '#% increased attack speed': X(681332047),
    '#% increased attack speed|local': X(210067635),
    '#% increased movement speed': X(2250533757),
    '#% increased projectile speed': X(3759663284),
    '#% increased rarity of items found': X(3917489142),
    '#% increased physical damage|local': X(1509134228),
    'adds # to # physical damage|local': X(1940865751),
    'adds # to # physical damage to attacks': X(3032590688),
    'adds # to # lightning damage|local': X(3336890334),
    'adds # to # lightning damage to attacks': X(1754445556),
    'bow attacks fire # additional arrows': X(3885405204),
    'bow attacks have #% surpassing chance to fire an additional projectile': X(2463230181),
    'leech #% of physical attack damage as mana': X(707457662),
    '#% increased amount recovered|local': X(700317374),
    '#% increased mana recovered|local': X(1811130680),
    '#% increased recovery rate|local': X(173226756),
    '#% increased charges per use|local': X(388617051),
    '#% increased maximum charges|local': X(1366840608),
    'excess life recovery added as guard for # seconds|local': X(636464211),
    'instant recovery|local': X(1526933524),
    'removes #% of mana recovered from life when used|local': X(959641748),
    'pseudo #% total resistance': 'pseudo.pseudo_total_resistance',
    'pseudo #% total elemental resistance': 'pseudo.pseudo_total_elemental_resistance',
    'pseudo # total attributes': 'pseudo.pseudo_total_attributes',
  };

  const CATEGORY = {
    Helm: 'armour.helmet', BodyArmour: 'armour.chest', Gloves: 'armour.gloves', Boots: 'armour.boots',
    Belt: 'accessory.belt', Amulet: 'accessory.amulet', Ring: 'accessory.ring',
  };

  function statId(st) {
    const key = (st.pseudo ? 'pseudo ' : '') + st.text.replace(/^\+/, '').toLowerCase() + (st.local ? '|local' : '');
    return STATS[key] || null;
  }

  function category(slot) {
    if (CATEGORY[slot.type]) return CATEGORY[slot.type];
    if (/\bQuiver$/i.test(slot.base)) return 'armour.quiver';
    if (/\bCrossbow$/i.test(slot.base)) return 'weapon.crossbow';
    if (/\bBow$/i.test(slot.base)) return 'weapon.bow';
    if (/\bLife Flask$/i.test(slot.base)) return 'flask.life';
    if (/\bMana Flask$/i.test(slot.base)) return 'flask.mana';
    return null; // type inconnu : on cherche la base exacte du guide
  }

  // Arrondi vers le bas, pour que la somme des prix max ne dépasse pas le budget.
  const maxPrice = (n) => Math.max(0.1, n >= 10 ? Math.floor(n + 1e-9) : Math.floor(n * 10 + 1e-9) / 10);

  // Avec un taux, convertit avant d'arrondir et cherche en équivalent exalted : le site compare alors toutes les monnaies.
  function capFor(amount, currency, rates) {
    const rate = currency === 'exalted' ? 1 : Number(rates?.[currency]) || 0;
    return rate > 0 ? { price: maxPrice(amount * rate), currency: 'exalted', every: true } : { price: maxPrice(amount), currency, every: false };
  }

  // opts : { level, price, currency, exactBase, status, checked: [indices], mins: { indice: valeur } }
  function buildQuery(slot, opts) {
    const missing = [];
    const query = { status: { option: opts.status }, stats: [{ type: 'and', filters: [] }], filters: {} };
    query.filters.req_filters = { disabled: false, filters: { lvl: { max: opts.level } } };
    if (opts.price > 0) {
      const price = { max: maxPrice(opts.price) };
      // Sans monnaie précisée, le site compare en équivalent exalted.
      if (opts.currency !== 'exalted') price.option = opts.currency;
      query.filters.trade_filters = { filters: { price } };
    }
    if (slot.unique) {
      query.name = slot.unique;
      if (slot.base) query.type = slot.base;
      return { query, missing };
    }
    const cat = category(slot);
    const types = { rarity: { option: 'nonunique' } };
    if (slot.base && (opts.exactBase || !cat)) query.type = slot.base;
    else if (cat) types.category = { option: cat };
    query.filters.type_filters = { filters: types };
    for (const i of opts.checked) {
      const st = slot.stats[i];
      if (!st) continue;
      const id = statId(st);
      if (!id) { missing.push(st.text); continue; }
      const f = { id, disabled: false };
      const min = Math.max(st.min ?? 0, opts.mins?.[i] ?? 0);
      if (min > 0) f.value = { min };
      query.stats[0].filters.push(f);
    }
    // atLeast : la première stat (la plus importante du guide) et assez d'autres pour atteindre ce nombre.
    const all = query.stats[0].filters;
    if (opts.atLeast < all.length) {
      query.stats = [{ type: 'and', filters: all.slice(0, 1) }];
      if (opts.atLeast > 1) query.stats.push({ type: 'count', filters: all.slice(1), value: { min: opts.atLeast - 1 } });
    }
    return { query, missing };
  }

  // Recherches de plus en plus souples, au même prix : toutes les stats sur une base libre, puis une de moins à chaque fois.
  function looser(slot, opts) {
    if (slot.unique) {
      const rare = { ...slot, unique: null };
      return category(slot) ? [{ label: 'A rare item instead', slot: rare, opts: { ...opts, exactBase: false, mins: {}, checked: slot.stats.map((_, i) => i).filter((i) => !slot.stats[i].anoint), atLeast: 1 } }] : [];
    }
    const free = { ...opts, exactBase: false, mins: {} };
    const n = opts.checked.filter((i) => slot.stats[i] && statId(slot.stats[i])).length;
    const out = [];
    if ((opts.exactBase && slot.base && category(slot)) || Object.keys(opts.mins || {}).length) out.push({ label: n ? `All ${n} stats, any base` : 'Any base', slot, opts: free });
    for (let k = n - 1; k > 0; k--) out.push({ label: k === 1 ? 'Top stat only' : `${k} of ${n} stats`, slot, opts: { ...free, atLeast: k } });
    return out;
  }

  async function gzipBase64Url(text) {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_');
  }

  async function buildUrl(query, league) {
    const start = 'https://www.pathofexile.com/trade2/search/poe2/' + encodeURIComponent(league);
    return start + '/' + await gzipBase64Url(JSON.stringify(query));
  }

  // Les valeurs de l'item porté n'ont de sens que pour un item du même type.
  function comparable(slot, item) {
    if (!item || slot.unique) return false;
    const cat = category(slot);
    if (slot.type !== 'Weapon' && slot.type !== 'Offhand') return true;
    return !!cat && category({ type: slot.type, base: item.base }) === cat;
  }

  const api = { capFor, looser, maxPrice, comparable, STATS, statId, category, buildQuery, buildUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PoeTrade = api;
})(typeof window !== 'undefined' ? window : globalThis);
