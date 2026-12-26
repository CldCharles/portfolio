// Lecture des fichiers .build de PoE2 (JSON "Build Planner", version 1 expérimentale).
// Aucune dépendance au navigateur : testable avec Node.
(function (root) {
  const SLOTS = {
    Weapon: { label: 'Arme', order: 0, weight: 30 },
    Offhand: { label: 'Main gauche', order: 1, weight: 12 },
    Helm: { label: 'Casque', order: 2, weight: 9 },
    BodyArmour: { label: 'Armure', order: 3, weight: 12 },
    Gloves: { label: 'Gants', order: 4, weight: 9 },
    Boots: { label: 'Bottes', order: 5, weight: 9 },
    Belt: { label: 'Ceinture', order: 6, weight: 7 },
    Amulet: { label: 'Amulette', order: 7, weight: 12 },
    Ring: { label: 'Anneau', order: 8, weight: 8 },
    Flask: { label: 'Flacon', order: 9, weight: 1 },
    Trinket: { label: 'Charme', order: 10, weight: 1 },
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
      throw new Error("ce n'est pas un fichier .build de PoE2");
    }
    if (!Array.isArray(b.inventory_slots) || !b.inventory_slots.length) {
      throw new Error("ce guide ne contient pas d'équipement");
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
        label: known ? known.label : id || 'Autre',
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

  // Répartit le budget selon le poids de l'emplacement et la priorité choisie.
  function splitBudget(slots, total, prefs) {
    const w = (s) => (prefs[s.key]?.keep ? 0 : s.weight * (prefs[s.key]?.priority ?? 1));
    const sum = slots.reduce((n, s) => n + w(s), 0);
    return Object.fromEntries(slots.map((s) => [s.key, sum ? (total * w(s)) / sum : 0]));
  }

  // Stats cochées par défaut : les N premières, hors onctions (à appliquer soi-même).
  function defaultStats(slot, count) {
    return slot.stats.map((s, i) => ({ s, i })).filter(({ s }) => !s.anoint).slice(0, count).map(({ i }) => i);
  }

  const api = { stripMarkup, parseSlotText, parseBuild, pickVariant, slotsForLevel, splitBudget, defaultStats };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PoeBuild = api;
})(typeof window !== 'undefined' ? window : globalThis);
