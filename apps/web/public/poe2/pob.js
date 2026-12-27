// Lecture d'un code d'export Path of Building 2 : base64url( zlib( XML ) ).
(function (root) {
  const MAX = 8e6;
  const unescapeXml = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const attr = (tag, name) => {
    const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag || '');
    return m ? unescapeXml(m[1]) : '';
  };

  async function inflate(code) {
    const clean = code.trim().replace(/\s+/g, '');
    if (/^https?:/i.test(clean)) throw new Error('paste the code itself, not a link');
    if (!/^[\w\-+/]+=*$/.test(clean) || clean.length < 40) throw new Error('this is not a Path of Building code');
    try {
      const bin = atob(clean.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, ''));
      const reader = new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))]).stream()
        .pipeThrough(new DecompressionStream('deflate')).getReader();
      const dec = new TextDecoder();
      let out = '', size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return out + dec.decode();
        size += value.length;
        if (size > MAX) { reader.cancel(); throw new Error('too big'); }
        out += dec.decode(value, { stream: true });
      }
    } catch { throw new Error('the code is incomplete or unreadable, copy it again in full'); }
  }

  // "+(10-20) to X" avec {range:0.5} -> "+15 to X"
  function resolveLine(raw) {
    const range = Number(/\{range:([\d.]+)\}/.exec(raw)?.[1] ?? 0.5);
    return raw.replace(/\{[^}]*\}/g, '').replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, a, b) =>
      String(Math.floor(Number(a) + range * (Number(b) - Number(a)) + 1e-9))).trim();
  }

  function parseItem(text) {
    const lines = unescapeXml(text).replace(/<[^>]+>/g, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const r = lines.findIndex((l) => /^Rarity:/i.test(l));
    if (r < 0) return null;
    const rarity = lines[r].split(':')[1].trim().toUpperCase();
    const single = rarity === 'MAGIC' || rarity === 'NORMAL';
    const name = lines[r + 1] || '';
    const base = single ? name : lines[r + 2] || '';
    const rest = lines.slice(r + (single ? 2 : 3));
    const at = rest.findIndex((l) => /^Implicits:/i.test(l));
    const n = at < 0 ? 0 : Number(rest[at].split(':')[1]) || 0;
    const mods = (at < 0 ? rest : rest.slice(at + 1))
      .map((l, i) => ({ text: resolveLine(l), explicit: at < 0 || i >= n }))
      .filter((m) => m.text && !/^[A-Z][\w ]*: /.test(m.text) && !/^(Corrupted|Mirrored|Sanctified)$/i.test(m.text));
    return { rarity, name, base, mods };
  }

  function parseXml(xml) {
    if (/<PathOfBuilding[\s>]/.test(xml)) throw new Error('this is a PoE1 build, use a code from Path of Building 2');
    if (!/<PathOfBuilding2[\s>]/.test(xml)) throw new Error('this is not a Path of Building 2 build');
    const build = /<Build\s[^>]*>/.exec(xml)?.[0];
    const itemsTag = /<Items(?:\s[^>]*)?>/.exec(xml)?.[0];
    const byId = {};
    for (const m of xml.matchAll(/<Item\s([^>]*)>([\s\S]*?)<\/Item>/g)) byId[attr(' ' + m[1], 'id')] = m[2];
    const sets = [...xml.matchAll(/<ItemSet\s([^>]*)>([\s\S]*?)<\/ItemSet>/g)];
    const active = attr(itemsTag, 'activeItemSet');
    const set = sets.find((s) => attr(' ' + s[1], 'id') === active) || sets[0];
    const items = {};
    for (const m of (set ? set[2] : xml).matchAll(/<Slot\s[^>]*>/g)) {
      const id = attr(m[0], 'itemId');
      const item = byId[id] && parseItem(byId[id]);
      if (item) items[attr(m[0], 'name')] = item;
    }
    if (!Object.keys(items).length) throw new Error('this build has no equipped items');
    return {
      level: Number(attr(build, 'level')) || 1,
      cls: attr(build, 'ascendClassName').replace(/^None$/, '') || attr(build, 'className'),
      items,
    };
  }

  const NAMES = {
    Weapon: ['Weapon 1'], Offhand: ['Weapon 2'], Helm: ['Helmet'], BodyArmour: ['Body Armour'], Gloves: ['Gloves'],
    Boots: ['Boots'], Belt: ['Belt'], Amulet: ['Amulet'], Ring: ['Ring 1', 'Ring 2', 'Ring 3'],
    Flask: ['Flask 1', 'Flask 2'], Trinket: ['Charm 1', 'Charm 2', 'Charm 3'],
  };
  // Associe chaque emplacement du guide à l'item porté.
  function matchItems(slots, hero) {
    const seen = {}, out = {};
    for (const s of slots) {
      const i = seen[s.type] = (seen[s.type] ?? -1) + 1;
      out[s.key] = hero?.items[NAMES[s.type]?.[i]] || null;
    }
    return out;
  }

  const template = (t) => t.toLowerCase().replace(/\ban additional (arrow|projectile)\b/, '1 additional $1s')
    .replace(/[+-]?\d+(?:\.\d+)?/g, '#').replace(/^\+/, '').trim();
  const numbers = (t) => (t.toLowerCase().replace(/\ban additional (arrow|projectile)\b/, '1 additional $1s').match(/-?\d+(?:\.\d+)?/g) || []).map(Number);

  const RES = ['fire', 'cold', 'lightning', 'chaos'];
  function resistances(item) {
    const r = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
    for (const m of item?.mods || []) {
      const x = /^([+-]?\d+(?:\.\d+)?)% to (.+?) resistances?$/i.exec(m.text);
      if (!x) continue;
      const kind = x[2].toLowerCase();
      for (const k of RES) if (kind === 'all elemental' ? k !== 'chaos' : kind.split(/ and |, /).includes(k)) r[k] += Number(x[1]);
    }
    return r;
  }
  function attributes(item) {
    let sum = 0;
    for (const m of item.mods) {
      const x = /^([+-]?\d+) to ((?:strength|dexterity|intelligence|all attributes)(?: and \w+)?)$/i.exec(m.text);
      if (x) sum += Number(x[1]) * (/^all/i.test(x[2]) ? 3 : x[2].split(/ and /i).length);
    }
    return sum;
  }

  // Valeur de la stat du guide sur l'item porté ; 0 si absente.
  function valueOf(stat, item) {
    if (stat.pseudo) {
      const r = resistances(item);
      if (/total elemental resistance/i.test(stat.text)) return r.fire + r.cold + r.lightning;
      if (/total resistance/i.test(stat.text)) return r.fire + r.cold + r.lightning + r.chaos;
      if (/total attributes/i.test(stat.text)) return attributes(item);
      return 0;
    }
    const want = stat.text.toLowerCase().replace(/^\+/, '').trim();
    let total = 0;
    for (const m of item.mods) {
      if (!m.explicit || template(m.text) !== want) continue;
      const n = numbers(m.text);
      // Le site trade compare "Adds # to #" sur la moyenne ; sans nombre, la stat est juste présente.
      total += n.length ? n.reduce((a, b) => a + b, 0) / n.length : 1;
    }
    return total;
  }

  // Lignes de l'item porté que le guide ne demande pas.
  const extras = (stats, item) => item.mods.filter((m) => m.explicit && !stats.some((s) => valueOf(s, { mods: [m] }) !== 0)).map((m) => m.text);

  const api = { extras, inflate, parseXml, parseItem, matchItems, valueOf, resistances, read: async (c) => parseXml(await inflate(c)) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PoeHero = api;
})(typeof window !== 'undefined' ? window : globalThis);
