// Lecture des fichiers .build de PoE2 (JSON "Build Planner", version 1 expérimentale).
// Aucune dépendance au navigateur : testable avec Node.
(function (root) {
  const SLOTS = {
    Weapon: { label: 'Weapon', order: 0, weight: 30 },
    Offhand: { label: 'Off-hand', order: 1, weight: 12 },
    Helm: { label: 'Helmet', order: 2, weight: 9 },
    BodyArmour: { label: 'Body armour', order: 3, weight: 12 },
    Gloves: { label: 'Gloves', order: 4, weight: 9 },
    Boots: { label: 'Boots', order: 5, weight: 9 },
    Belt: { label: 'Belt', order: 6, weight: 7 },
    Amulet: { label: 'Amulet', order: 7, weight: 12 },
    Ring: { label: 'Ring', order: 8, weight: 8 },
    Flask: { label: 'Flask', order: 9, weight: 1 },
    Trinket: { label: 'Charm', order: 10, weight: 1 },
  };

  // Retire le balisage du jeu : <b>{texte}, <rgb(1, 2, 3)>{<m>{texte}}
  function stripMarkup(text) {
    let out = '';
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
      const tag = text[i] === '<' && /^<[a-z]+(?:\([^)]*\))?>\{/i.exec(text.slice(i, i + 60));
      if (tag) { depth++; i += tag[0].length - 1; continue; }
      if (text[i] === '}' && depth > 0) { depth--; continue; }
      out += text[i];
    }
    return out;
  }

  function parseStat(raw, section) {
    const local = /\s*\(local\)$/i.test(raw);
    let text = raw.replace(/\s*\(local\)$/i, '').trim();
    const pseudo = /^Pseudo\s+/i.test(text);
    text = text.replace(/^Pseudo\s+/i, '');
    let min = null;
    const fixed = /^\+?(\d+(?:\.\d+)?)(%?)\s+(?=to |increased )/.exec(text);
    if (fixed && !/ per \d/.test(text)) {
      min = Number(fixed[1]);
      text = '#' + fixed[2] + ' ' + text.slice(fixed[0].length);
    }
    return { text, min, local, pseudo, section, anoint: /^Allocates /i.test(text) };
  }

  function parseSlotText(text) {
    const lines = stripMarkup(text || '').split(/\r?\n/).map((l) => l.trim());
    const stats = [];
    let base = '';
    let attributes = '';
    let section = 'required';
    for (const line of lines) {
      if (!line || /^-+$/.test(line) || /^Stat Priority$/i.test(line)) continue;
      const head = /^(Required|Optional):$/i.exec(line);
      if (head) { section = head[1].toLowerCase(); continue; }
      const stat = /^\d+\.\s+(.+)$/.exec(line);
      if (stat) { stats.push(parseStat(stat[1], section)); continue; }
      if (!base && !stats.length) {
        const b = /^(.*?)\s*\(([^)]*) Base\)$/i.exec(line);
        base = b ? b[1] : line;
        attributes = b ? b[2] : '';
      }
    }
    return { base, attributes, stats };
  }

  function interval(v) {
    if (Array.isArray(v)) return [Number(v[0] ?? 1), Number(v[1] ?? 100)];
    if (typeof v === 'number') return [v, 100];
    return [1, 100];
  }

  function parseBuild(json) {
    const b = typeof json === 'string' ? JSON.parse(json.replace(/^\uFEFF/, '')) : json;
    if (!b || typeof b !== 'object' || typeof b.name !== 'string') {
      throw new Error('this is not a PoE2 .build file');
    }
    if (!Array.isArray(b.inventory_slots) || !b.inventory_slots.length) {
      throw new Error('this guide has no gear in it');
    }
    const parts = /^(.*\S)\s+-\s+(.+)$/.exec(b.name.trim());
    const slots = b.inventory_slots.map((s, i) => {
      const id = String(s.inventory_id || '');
      const type = id.replace(/\d+$/, '');
      const known = SLOTS[type];
      const x = Number(s.slot_x || 0);
      return {
        key: `${id}:${x}:${Number(s.slot_y || 0)}`,
        id, type, x,
        order: known ? known.order : 50 + i,
        weight: known ? known.weight : 1,
        label: known ? known.label : id || 'Other',
        levels: interval(s.level_interval),
        unique: s.unique_name || null,
        ...parseSlotText(s.additional_text),
      };
    }).sort((a, c) => a.order - c.order || a.id.localeCompare(c.id) || a.x - c.x);

    // Numérote les emplacements multiples : Anneau 1, Anneau 2...
    const keys = {};
    for (const s of slots) (keys[s.type] = keys[s.type] || new Set()).add(s.key);
    for (const s of slots) {
      const all = [...keys[s.type]];
      if (all.length > 1) s.label += ' ' + (all.indexOf(s.key) + 1);
    }
    return {
      guide: parts ? parts[1] : b.name.trim(),
      variant: parts ? parts[2] : 'Unique',
      author: b.author || '',
      link: /^https:\/\//.test(b.link || '') ? b.link : '',
      startLevel: Math.min(...slots.map((s) => s.levels[0])),
      slots,
    };
  }

  // La variante la plus avancée déjà accessible, sinon la première.
  function pickVariant(builds, level) {
    const sorted = [...builds].sort((a, b) => a.startLevel - b.startLevel);
    return sorted.filter((b) => b.startLevel <= level).pop() || sorted[0] || null;
  }

  // Si un emplacement change avec le niveau, garde l'entrée adaptée.
  function slotsForLevel(build, level) {
    const best = new Map();
    for (const s of build.slots) {
      const cur = best.get(s.key);
      const fits = s.levels[0] <= level && level <= s.levels[1];
      if (!cur || (fits && s.levels[0] >= cur.levels[0])) best.set(s.key, s);
    }
    return [...best.values()];
  }

  // Un emplacement est réglé s'il est gardé ou déjà acheté (paid : prix payé, 0 compris).
  const isDone = (pref) => !!pref?.keep || typeof pref?.paid === 'number';
  const spentOf = (slots, prefs) => slots.reduce((n, s) => n + (prefs[s.key]?.keep ? 0 : prefs[s.key]?.paid || 0), 0);

  // Ramène les achats dans la monnaie du budget. Sans taux connu, un achat n'est pas compté et il est signalé.
  function convertPaid(slots, prefs, currency, rates) {
    const rate = (c) => (c === 'exalted' ? 1 : Number(rates?.[c]) || 0);
    const out = { ...prefs }, unknown = [];
    for (const { key } of slots) {
      const p = prefs[key], from = p?.paidIn || 'exalted';
      if (!p || p.keep || !p.paid || from === currency) continue;
      const ok = rate(from) > 0 && rate(currency) > 0;
      if (!ok) unknown.push({ paid: p.paid, paidIn: from });
      out[key] = { ...p, paid: ok ? (p.paid * rate(from)) / rate(currency) : 0 };
    }
    return { prefs: out, unknown };
  }

  // Répartit ce qui reste du budget selon le poids de l'emplacement et la priorité choisie.
  function splitBudget(slots, total, prefs) {
    const left = Math.max(0, total - spentOf(slots, prefs));
    const w = (s) => (isDone(prefs[s.key]) ? 0 : s.weight * (prefs[s.key]?.priority ?? 1));
    const sum = slots.reduce((n, s) => n + w(s), 0);
    return Object.fromEntries(slots.map((s) => [s.key, sum ? (left * w(s)) / sum : 0]));
  }

  // Stats cochées par défaut : les N premières, hors onctions (à appliquer soi-même).
  function defaultStats(slot, count) {
    return slot.stats.map((s, i) => ({ s, i })).filter(({ s }) => !s.anoint).slice(0, count).map(({ i }) => i);
  }

  const api = { stripMarkup, parseSlotText, parseBuild, pickVariant, slotsForLevel, splitBudget, convertPaid, spentOf, isDone, defaultStats };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PoeBuild = api;
})(typeof window !== 'undefined' ? window : globalThis);
