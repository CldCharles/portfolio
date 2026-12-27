(function () {
  const P = window.PoeBuild;
  const T = window.PoeTrade;
  const H = window.PoeHero;
  const KEY = 'poe2-upgrade-v1';
  const $ = (id) => document.getElementById(id);
  const EXIGENCE = { 2: 'Affordable', 4: 'Balanced', 99: 'True to the guide' };

  // raw : fichiers d'origine ; prefs : réglages par guide/variante/emplacement
  const fresh = () => ({ raw: {}, guide: '', variant: '', level: 1, budget: 0, currency: 'exalted', count: 4, prefs: {},
    league: 'Conquerors of Wraeclast', exactBase: true, status: 'available', hero: null, margin: 1, side: 'guide', rates: {} });
  let state = fresh();
  try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* stockage indisponible */ }
  let builds = [];
  let selected = ''; // clé de l'emplacement affiché
  let current = null; // { slots, pk, prefs, shares, worn }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* la page marche sans */ }
  }
  function el(tag, props = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k in n) n[k] = v; else n.setAttribute(k, v);
    }
    n.append(...kids.filter((k) => k !== null && k !== undefined));
    return n;
  }
  function loadBuilds() {
    builds = [];
    for (const [k, raw] of Object.entries(state.raw)) {
      try { builds.push(P.parseBuild(raw)); } catch { delete state.raw[k]; }
    }
  }
  const fmt = (n) => n.toLocaleString('en-US', { maximumFractionDigits: n < 10 ? 1 : 0 });
  const artOf = (s) => window.PoeArt?.of(s) || '';
  const wornArt = (item) => window.PoeArt?.worn(item) || '';
  const unit = (c = state.currency) => ({ divine: 'div', chaos: 'chaos' })[c] || 'ex';
  const cap = (share) => T.capFor(share, state.currency, state.rates);
  const capText = (share) => { const c = cap(share); return `${fmt(c.price)} ${unit(c.currency)}`; };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || lo));

  async function importFiles(files) {
    const ok = [], bad = [];
    for (const f of files) {
      try {
        if (f.size > 2e6) throw new Error('file too big');
        const text = await f.text();
        let b;
        try { b = P.parseBuild(text); } catch (e) {
          throw new Error(e instanceof SyntaxError ? 'unreadable content' : e.message);
        }
        state.raw[`${b.guide}|${b.variant}`] = text;
        state.guide = b.guide;
        ok.push(b.variant);
      } catch (e) { bad.push(`${f.name}: ${e.message}`); }
    }
    if (ok.length) state.variant = '';
    const first = !builds.length;
    loadBuilds(); save();
    if (ok.length && first) { FX.wave($('altar')); FX.burst(...FX.center($('altar')), 120, '255,170,80', 1.7); }
    render();
    $('status').textContent = [
      ok.length ? `${ok.length} variant${ok.length > 1 ? 's' : ''} imported: ${ok.join(', ')}.` : '',
      ...bad.map((m) => `Not imported, ${m}.`),
    ].filter(Boolean).join(' ');
    $('status').classList.toggle('error', bad.length > 0);
    if (ok.length) ceremony();
  }

  // Les items tombent un par un dans l'inventaire, frappés par la foudre.
  let show = 0;
  function ceremony() {
    if (!FX.on) return;
    scrollTo({ top: 0 });
    const run = ++show;
    document.querySelectorAll('.cell').forEach((c, i) => {
      c.style.setProperty('--d', `${250 + i * 95}ms`);
      c.classList.add('land');
      setTimeout(() => {
        if (run !== show || !c.isConnected) return;
        if (i % 3 === 0) FX.strike(c); else FX.burst(...FX.center(c), 16, '255,180,90', 0.8);
      }, 470 + i * 95);
    });
  }

  function render() {
    const has = builds.length > 0;
    document.body.classList.toggle('playing', has);
    $('intro').hidden = has;
    $('config').hidden = $('result').hidden = $('sheetMain').hidden = $('more').hidden = !has;
    $('clear').hidden = !has && !state.hero;
    $('hero').textContent = state.hero ? `${state.hero.cls}, level ${state.hero.level}, ${Object.keys(state.hero.items).length} items read` : '';
    $('heroForm').classList.toggle('done', !!state.hero);
    if (!has) { current = null; return; }

    const guides = [...new Set(builds.map((b) => b.guide))];
    if (!guides.includes(state.guide)) state.guide = guides[0];
    const variants = builds.filter((b) => b.guide === state.guide).sort((a, b) => a.startLevel - b.startLevel);
    const auto = P.pickVariant(variants, state.level);
    const build = variants.find((b) => b.variant === state.variant) || auto;

    $('guide').replaceChildren(...guides.map((g) => el('option', { value: g, textContent: g, selected: g === state.guide })));
    $('guideField').hidden = guides.length < 2;
    $('variant').replaceChildren(
      el('option', { value: '', textContent: `Auto: ${auto.variant}`, selected: build === auto && !state.variant }),
      ...variants.map((b) => el('option', { value: b.variant, textContent: `${b.variant} (lvl ${b.startLevel}+)`, selected: b.variant === state.variant })));
    if (document.activeElement !== $('level')) $('level').value = state.level;
    if (document.activeElement !== $('budget')) $('budget').value = state.budget || '';
    $('currency').value = state.currency;
    $('rateField').hidden = state.currency === 'exalted';
    $('rateLabel').textContent = `1 ${state.currency === 'chaos' ? 'Chaos' : 'Divine'} in Exalted`;
    if (document.activeElement !== $('rate')) $('rate').value = state.rates[state.currency] || '';
    $('count').value = String(state.count);
    if (document.activeElement !== $('league')) $('league').value = state.league;
    $('base').value = state.exactBase ? 'guide' : 'type';
    $('sale').value = state.status;
    $('margin').value = String(state.margin);
    $('marginField').hidden = !state.hero;

    $('title').textContent = build.guide;
    $('meta').replaceChildren(`${build.variant}`, build.author ? ` · by ${build.author}` : '',
      ...(build.link ? [' · ', el('a', { href: build.link, target: '_blank', rel: 'noopener noreferrer', textContent: 'see the guide' })] : []));
    const early = build.startLevel > state.level;
    $('warn').hidden = !early;
    if (early) $('warn').textContent = `This variant starts at level ${build.startLevel}: some items cannot be used at level ${state.level}.`;

    const slots = P.slotsForLevel(build, state.level);
    const pk = `${build.guide}|${build.variant}`;
    const prefs = state.prefs[pk] || {};
    const bought = P.convertPaid(slots, prefs, state.currency, state.rates);
    current = { slots, pk, prefs, bought, shares: P.splitBudget(slots, state.budget, bought.prefs), worn: H.matchItems(slots, state.hero) };
    if (!slots.some((s) => s.key === selected)) selected = slots[0].key;
    renderPurse();
    renderPriority();
    renderDoll();
    renderItem();
  }

  const isKept = (s) => P.isDone(current.prefs[s.key]);
  const checkedOf = (s) => current.prefs[s.key]?.stats || P.defaultStats(s, state.count);
  function priceOf(s) {
    const p = current.prefs[s.key];
    if (p?.keep) return 'Kept';
    if (P.isDone(p)) return `Bought, ${fmt(p.paid)} ${unit(p.paidIn || 'exalted')}`;
    if (!(state.budget > 0)) return 'No limit';
    return current.shares[s.key] > 0 ? `≤ ${capText(current.shares[s.key])}` : 'No budget left';
  }
  function missing(s) {
    const checked = checkedOf(s), item = T.comparable(s, current.worn[s.key]) ? current.worn[s.key] : null;
    return { of: checked.length, miss: checked.filter((i) => !item || H.valueOf(s.stats[i], item) <= 0).length };
  }

  // Emplacements les plus en retard : stats cochées absentes, pondérées par l'importance de l'emplacement.
  function renderPriority() {
    const late = !state.hero ? [] : current.slots.filter((s) => s.stats.length && !s.unique && s.weight > 1 && !isKept(s))
      .map((s) => ({ s, ...missing(s) })).filter((x) => x.miss)
      .sort((a, b) => (b.miss / b.of) * b.s.weight - (a.miss / a.of) * a.s.weight).slice(0, 3);
    current.late = new Set(late.map((x) => x.s.key));
    $('priority').hidden = !late.length;
    $('priority').replaceChildren(el('span', { textContent: 'Upgrade first' }), ...late.map((x) => {
      const b = el('button', { type: 'button', textContent: `${x.s.label} · ${x.miss} of ${x.of} stats missing` });
      b.addEventListener('click', () => select(x.s.key));
      return b;
    }));
  }

  // Inventaire : mêmes proportions que les emplacements du jeu (largeur, hauteur en cases).
  const SHAPE = { Weapon: [2, 4], Offhand: [2, 4], Helm: [2, 2], BodyArmour: [2, 3], Gloves: [2, 2], Boots: [2, 2], Belt: [2, 1], Amulet: [1, 1], Ring: [1, 1], Flask: [1, 2], Trinket: [1, 1] };
  const DOLL = ['Weapon', 'Offhand', 'Helm', 'BodyArmour', 'Gloves', 'Boots', 'Belt', 'Amulet', 'Ring'];
  let dollKey = '';
  function renderDoll() {
    const { slots, pk } = current;
    const key = pk + slots.map((s) => s.key + s.base + s.unique).join();
    if (key !== dollKey) {
      dollKey = key;
      const seen = {}, main = [], low = [];
      for (const s of slots) {
        const n = seen[s.type] = (seen[s.type] || 0) + 1;
        const placed = DOLL.includes(s.type) && n <= (s.type === 'Ring' ? 2 : 1);
        const [w, h] = SHAPE[s.type] || [1, 1];
        const c = el('canvas', { width: w * 92, height: h * 92, 'aria-hidden': 'true' });
        const b = el('button', { type: 'button', className: `cell${placed ? ` at-${s.type}${n}` : ''}`, id: `cell-${s.key.replace(/:/g, '-')}` },
          c, el('span', { className: 'ph', textContent: s.label }), el('span', { className: 'tagline' }), el('img', { className: 'own', alt: '', draggable: false, referrerPolicy: 'no-referrer' }), el('span', { className: 'own-name' }), el('span', { className: 'mark' }));
        b.style.setProperty('--w', w); b.style.setProperty('--h', h);
        b.dataset.key = s.key;
        b.addEventListener('click', () => { select(s.key); FX.burst(...FX.center(b), 14, s.unique ? '255,150,70' : '140,205,255', 0.7); });
        (placed ? main : low).push(b);
        // Vraie image si on l'a, sinon modèle 3D.
        const src = artOf(s);
        if (src) {
          const im = el('img', { className: 'art', alt: '', draggable: false, referrerPolicy: 'no-referrer' });
          im.addEventListener('load', () => b.classList.add('forged', 'real'));
          im.addEventListener('error', () => { im.remove(); Forge.icon(c, s); });
          im.src = src;
          c.after(im);
        } else Forge.icon(c, s);
      }
      // Fioles de part et d'autre des charmes, comme en jeu.
      const fl = low.filter((b) => b.style.getPropertyValue('--h') === '2'), ch = low.filter((b) => !fl.includes(b));
      $('doll').replaceChildren(...main);
      $('quick').replaceChildren(...fl.slice(0, 1), ...ch, ...fl.slice(1));
    }
    const side = state.hero ? state.side : 'guide';
    $('side').hidden = !state.hero;
    $('inv').classList.toggle('mine', side === 'mine');
    for (const b of $('side').children) b.setAttribute('aria-pressed', String(b.dataset.side === side));
    for (const s of slots) {
      const worn = current.worn[s.key], own = worn ? wornArt(worn) : '';
      const b = $(`cell-${s.key.replace(/:/g, '-')}`), kept = isKept(s), m = missing(s);
      b.classList.toggle('sel', s.key === selected);
      b.classList.toggle('kept', kept);
      b.classList.toggle('uniq', !!s.unique);
      b.classList.toggle('late', current.late.has(s.key));
      b.setAttribute('aria-pressed', String(s.key === selected));
      b.setAttribute('aria-label', side === 'mine' ? `${s.label}: you wear ${worn?.name || 'nothing'}` : `${s.label}: ${s.unique || s.base}, ${priceOf(s)}`);
      b.title = `${s.label}: ${side === 'mine' ? worn?.name || 'empty' : s.unique || s.base}`;
      b.querySelector('.tagline').textContent = priceOf(s);
      const im = b.querySelector('.own');
      if (own) { if (im.getAttribute('src') !== own) im.src = own; } else im.removeAttribute('src');
      im.hidden = !own;
      b.querySelector('.own-name').textContent = own ? '' : worn ? worn.name : 'Empty';
      // Pastille : stats du guide déjà présentes sur l'item porté.
      const mark = b.querySelector('.mark'), has = s.unique ? worn?.name === s.unique : m.of > 0 && !m.miss;
      mark.textContent = !state.hero || kept || (!s.unique && !m.of) ? '' : has ? '✓' : s.unique ? '✗' : `${m.of - m.miss}/${m.of}`;
      mark.classList.toggle('full', has);
    }
  }

  function select(key) {
    if (key !== selected) { selected = key; spin.kick = 1; }
    renderDoll(); renderItem(true);
    if (innerWidth < 1000) $('item').scrollIntoView({ behavior: FX.on ? 'smooth' : 'auto', block: 'start' });
  }

  function setPref(key, patch) {
    const { pk } = current;
    state.prefs[pk] = state.prefs[pk] || {};
    state.prefs[pk][key] = { ...state.prefs[pk][key], ...patch };
    const focus = document.activeElement?.id;
    save(); render();
    if (focus) document.getElementById(focus)?.focus();
  }

  const STATUS = { look: 'Still looking', keep: 'I keep my item', paid: 'Bought' };
  function renderItem(animate) {
    const s = current.slots.find((x) => x.key === selected);
    const pref = current.prefs[s.key] || {}, item = current.worn[s.key], share = current.shares[s.key];
    const id = s.key.replace(/:/g, '-'), done = P.isDone(pref), duel = !!state.hero;
    const checked = checkedOf(s);
    const same = T.comparable(s, item);
    const mine = same ? s.stats.map((st) => H.valueOf(st, item)) : [];
    const mins = {};
    mine.forEach((v, i) => { if (v > 0 && state.margin > 0) mins[i] = Math.floor(v * state.margin * 10) / 10; });
    const owned = !!s.unique && item?.name === s.unique;

    // Ce que le guide veut, avec la case qui l'ajoute à la recherche.
    const wants = s.stats.map((st, i) => {
      const tags = [st.local && 'local', st.pseudo && 'total', st.section === 'optional' && 'optional', st.anoint && 'anoint, apply it yourself'].filter(Boolean);
      const text = el('span', {}, st.text, st.min !== null ? el('b', { textContent: ` min ${st.min}` }) : null,
        ...tags.map((t) => el('small', { textContent: t })));
      if (s.unique) return text;
      const box = el('input', { type: 'checkbox', id: `${id}-s${i}`, checked: checked.includes(i), disabled: done });
      box.addEventListener('change', () => setPref(s.key, {
        stats: box.checked ? [...checked, i].sort((a, b) => a - b) : checked.filter((n) => n !== i),
      }));
      return el('label', {}, box, text);
    });
    const verdict = (i) => {
      const st = s.stats[i], v = mine[i];
      if (st.anoint) return el('span', { textContent: '–' });
      if (!(v > 0)) return el('span', { className: 'no', textContent: '✗ Missing' });
      return st.min !== null && v < st.min ? el('span', { className: 'low', textContent: `▲ ${fmt(v)}, too low` })
        : el('span', { className: 'has', textContent: /#/.test(st.text) ? `✓ ${fmt(v)}` : '✓ Yes' });
    };
    let stats;
    if (!wants.length) stats = el('p', { className: 'note', textContent: 'The guide lists no stats for this item.' });
    else if (same) {
      stats = el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col', textContent: 'You have' }), el('th', { scope: 'col', textContent: 'Guide wants' }))),
        el('tbody', {}, ...wants.map((w, i) => el('tr', {}, el('td', {}, verdict(i)), el('td', {}, w)))));
    } else stats = el('ol', {}, ...wants.map((w) => el('li', {}, w)));

    const m = missing(s);
    const score = !duel ? 'Import your character to compare it with the guide.'
      : !item ? (s.type === 'Trinket' || s.type === 'Flask' ? '' : 'You wear nothing in this slot.')
        : s.unique ? (owned ? 'You already have this unique.' : 'The guide wants a unique here, and you wear something else.')
          : !same ? 'Not the same kind of item, so stats are not compared.'
            : m.of ? `You have ${m.of - m.miss} of the ${m.of} stats you search for.` : '';
    const only = item ? (same ? H.extras(s.stats, item) : item.mods.map((x) => x.text)) : [];
    const res = item && !owned ? H.resistances(item) : null;
    const resText = res ? [['fire', res.fire], ['cold', res.cold], ['lightning', res.lightning], ['chaos', res.chaos]]
      .filter(([, v]) => v > 0).map(([n, v]) => `${fmt(v)}% ${n}`).join(', ') : '';

    const wantName = el('div', {}, el('h3', { textContent: s.unique || s.base || 'Any base' }),
      el('p', { textContent: s.unique ? s.base : s.attributes ? `${s.attributes} base` : 'Rare or magic' }));
    const ownName = el('div', {}, el('h3', { textContent: item?.name || 'Empty slot' }), item && item.base !== item.name ? el('p', { textContent: item.base }) : null);

    const status = el('select', { id: `${id}-status`, 'aria-label': `Status, ${s.label}` },
      ...Object.entries(STATUS).map(([v, t]) => el('option', { value: v, textContent: t, selected: v === (pref.keep ? 'keep' : done ? 'paid' : 'look') })));
    status.addEventListener('change', () => setPref(s.key, { keep: status.value === 'keep', paid: status.value === 'paid' ? cap(share).price * (share > 0) : null, paidIn: cap(share).currency }));
    let extra;
    if (done && !pref.keep) {
      const paid = el('input', { id: `${id}-paid`, type: 'number', min: '0', step: 'any', value: String(pref.paid) });
      paid.addEventListener('change', () => setPref(s.key, { paid: Math.max(0, Number(paid.value) || 0) }));
      const paidIn = el('select', { id: `${id}-paidin`, 'aria-label': `Currency paid, ${s.label}` },
        ...['exalted', 'divine', 'chaos'].map((c) => el('option', { value: c, textContent: unit(c), selected: c === (pref.paidIn || 'exalted') })));
      paidIn.addEventListener('change', () => setPref(s.key, { paidIn: paidIn.value }));
      extra = el('div', { className: 'paid' }, el('label', {}, 'for ', paid), paidIn);
    } else {
      extra = el('select', { id: `${id}-prio`, disabled: done, 'aria-label': `Share of the budget, ${s.label}` },
        ...[[0.5, 'Small share of the budget'], [1, 'Normal share of the budget'], [2, 'Big share of the budget']].map(([v, t]) =>
          el('option', { value: String(v), textContent: t, selected: (pref.priority ?? 1) === v })));
      extra.addEventListener('change', () => setPref(s.key, { priority: Number(extra.value) }));
    }

    $('item').className = `frame tip${done ? ' kept' : ''}${s.unique ? ' uniq' : ''}${duel ? ' duel' : ''}`;
    $('stageLabel').textContent = s.label;
    const orb = !done && state.budget > 0 ? window.PoeArt?.orb(state.budget > 0 && share > 0 ? cap(share).currency : state.currency) : '';
    $('stagePrice').replaceChildren(priceOf(s), ...(orb ? [el('img', { src: orb, alt: '', referrerPolicy: 'no-referrer' })] : []));
    showArt(artOf(s));
    const own = item ? wornArt(item) : '';
    if (own) $('mineArt').src = own; else $('mineArt').removeAttribute('src');
    $('mineNone').textContent = own ? '' : item ? 'No picture for this item' : 'Nothing equipped';
    $('tip').replaceChildren(
      el('header', duel ? { className: 'names' } : {}, ...(duel ? [ownName, wantName] : [...wantName.childNodes])),
      score ? el('p', { className: duel ? 'score' : 'note', textContent: score }) : '',
      stats,
      only.length && !owned ? el('div', { className: 'only' }, el('b', { textContent: same ? 'Only on your item' : 'On your item' }),
        el('ul', {}, ...only.map((t) => el('li', { textContent: t })))) : '',
      resText && !done ? el('p', { className: 'worn', textContent: `If you replace it, you lose ${resText} resistance.` }) : '',
      ...tradeLink(s, done, checked, share, mins),
      el('footer', {}, status, extra));
    if (animate && FX.on) { $('tip').classList.remove('open'); void $('tip').offsetWidth; $('tip').classList.add('open'); }
    spin.slot = s;
    drawStage(spin.time);
  }

  function tradeLink(s, done, checked, share, mins) {
    if (done) return [];
    const limited = state.budget > 0, broke = limited && !(share > 0);
    const optsFor = (amount) => ({ level: state.level, ...(amount > 0 ? cap(amount) : { price: 0 }), exactBase: state.exactBase, status: state.status, checked, mins });
    const make = (a, name, opts, slot = s) => {
      const { query, missing: lost } = T.buildQuery(slot, opts);
      a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.setAttribute('aria-label', `${name}: ${s.label}`);
      T.buildUrl(query, state.league.trim() || 'Standard')
        .then((url) => { a.href = url; })
        .catch(() => { a.textContent = 'Link not available: update your browser'; });
      return lost;
    };
    const out = [];
    let lost = [];
    if (broke) out.push(el('p', { className: 'note no', textContent: 'Nothing left in your budget for this item.' }));
    else {
      const a = el('a', { className: 'trade' }, el('span', { textContent: limited ? `Search up to ${capText(share)}` : 'Search on trade' }));
      lost = make(a, a.textContent, optsFor(limited ? share : 0));
      a.addEventListener('click', () => { FX.strike(a); });
      out.push(a);
    }
    if (limited) {
      const b = el('a', { className: 'nolimit', textContent: 'See every price' });
      lost = make(b, 'See every price', optsFor(0));
      out.push(b);
    }
    if (limited && !broke) {
      if (!cap(share).every) out.push(el('p', { className: 'note', textContent: `Only finds items priced in ${state.currency === 'chaos' ? 'Chaos' : 'Divine'}. Enter its value in Exalted, in the settings, to search every currency.` }));
      const steps = T.looser(s, optsFor(share));
      if (steps.length) out.push(el('div', { className: 'looser' },
        el('p', {}, el('b', { textContent: 'No results? ' }), 'Same budget, looser search. Go from left to right: the first one with results has the best match.'),
        el('div', {}, ...steps.map((x) => { const a = el('a', { textContent: x.label }); make(a, x.label, x.opts, x.slot); return a; }))));
    }
    if (lost.length) out.push(el('p', { className: 'note', textContent: `Add by hand: ${lost.join('; ')}.` }));
    return out;
  }

  // Budget total, dépensé et restant.
  function renderPurse() {
    const { slots, prefs, bought } = current, spent = P.spentOf(slots, bought.prefs), left = state.budget - spent;
    const todo = slots.filter((s) => !P.isDone(prefs[s.key])).length;
    const part = (cls, n, t) => el('span', { className: cls }, el('b', { textContent: `${fmt(n)} ${unit()}` }), ` ${t}`);
    const items = `${todo} item${todo === 1 ? '' : 's'}`;
    $('purseText').replaceChildren(...(state.budget > 0 ? [part('', state.budget, 'total'), part('', spent, 'spent'),
      left < 0 ? part('over', -left, 'over budget') : part('left', left, todo ? `left for ${items}` : 'left'),
      ...bought.unknown.map((u) => el('span', { className: 'over', textContent: `Your ${fmt(u.paid)} ${unit(u.paidIn)} purchase is not counted: ${[u.paidIn, state.currency].filter((c) => c !== 'exalted' && !(state.rates[c] > 0)).map((c) => `select ${c === 'chaos' ? 'Chaos' : 'Divine'} as the currency and enter its value in Exalted`).join(', then ')}.` }))]
      : ['Enter your total budget in the blue globe: each search gets its own maximum price.']));
    const bar = $('coinSpent').parentNode;
    bar.hidden = !(state.budget > 0);
    $('coinSpent').style.width = `${Math.min(100, (spent / state.budget) * 100 || 0)}%`;
    $('coinLeft').style.width = `${Math.max(0, (left / state.budget) * 100 || 0)}%`;
  }

  // Vraie image dans la vue : flotte et s'incline vers la souris.
  let real = false;
  function showArt(src) {
    const im = $('stageArt');
    if (src && im.getAttribute('src') === src) return;
    real = !!src;
    $('view').classList.toggle('real', real);
    if (src) im.src = src; else im.removeAttribute('src');
  }
  $('stageArt').addEventListener('error', () => { real = false; $('view').classList.remove('real'); drawStage(spin.time); });
  $('view').addEventListener('pointermove', (e) => {
    if (!FX.on) return;
    const r = $('view').getBoundingClientRect();
    $('view').style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -34}deg`);
    $('view').style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 46}deg`);
  });
  $('view').addEventListener('pointerleave', () => { $('view').style.removeProperty('--rx'); $('view').style.removeProperty('--ry'); });

  // Item sélectionné en 3D : tourne seul, ou à la souris.
  const spin = { slot: null, time: 0, yaw: 0, pitch: 0, drag: null, kick: 0 };
  function drawStage(time) {
    const c = $('stage');
    if (real || !spin.slot || $('result').hidden) return;
    const m = Forge.model(spin.slot);
    if (!Forge.ready(m.shape)) { if (!FX.on) setTimeout(() => drawStage(time), 60); return; }
    const w = Math.round(c.clientWidth * Math.min(devicePixelRatio || 1, 1.25)), h = Math.round(c.clientHeight * Math.min(devicePixelRatio || 1, 1.25));
    if (!w || !h) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    Forge.draw(c, m.shape, { gem: m.gem, time, yaw: 0.35 + spin.yaw + Math.sin(time * 0.55) * 0.55 + spin.kick * 5, pitch: 0.1 + spin.pitch + Math.sin(time * 0.8) * 0.05 });
  }
  const globes = { life: 0, gold: 0 };
  function drawGlobes(time) {
    if ($('config').hidden || !Forge.ready('globe')) return;
    Forge.draw($('globeLife'), 'globe', { gem: [1.25, 0.05, 0.035], value: globes.life, time });
    Forge.draw($('globeGold'), 'globe', { gem: [0.07, 0.27, 1.3], value: globes.gold, time: time + 40 });
  }
  let odd = false, stageSeen = true;
  new IntersectionObserver(([e]) => { stageSeen = e.isIntersecting; }).observe($('stage'));
  FX.tick((time, dt) => {
    if (!current) return;
    // Le niveau remplit le globe de vie. Le budget remplit l'autre, sur une échelle douce.
    const life = state.level / 100, gold = state.budget > 0 ? Math.min(0.95, 0.3 + Math.log10(1 + state.budget) * 0.18) : 0;
    const k = dt ? 1 - Math.exp(-dt * 2.6) : 1;
    globes.life += (life - globes.life) * k; globes.gold += (gold - globes.gold) * k;
    spin.time = time; spin.kick *= Math.exp(-dt * 5);
    if (!spin.drag) { spin.yaw *= Math.exp(-dt * 0.8); spin.pitch *= Math.exp(-dt * 0.8); }
    odd = !odd;
    if (odd || !dt) drawGlobes(time);
    if ((!odd || !dt) && stageSeen) drawStage(time);
  });
  function still() { // animations coupées : on redessine à la demande
    if (FX.on || !current) return;
    globes.life = state.level / 100; globes.gold = state.budget > 0 ? Math.min(0.95, 0.3 + Math.log10(1 + state.budget) * 0.18) : 0;
    if (Forge.ready('globe')) drawGlobes(spin.time); else setTimeout(still, 60);
  }
  const st = $('stage');
  st.addEventListener('pointerdown', (e) => { spin.drag = [e.clientX, e.clientY]; st.setPointerCapture(e.pointerId); });
  st.addEventListener('pointermove', (e) => {
    if (!spin.drag) return;
    spin.yaw += (e.clientX - spin.drag[0]) * 0.012; spin.pitch = Math.max(-0.9, Math.min(0.9, spin.pitch + (e.clientY - spin.drag[1]) * 0.008));
    spin.drag = [e.clientX, e.clientY];
    if (!FX.on) drawStage(spin.time);
  });
  for (const t of ['pointerup', 'pointercancel']) st.addEventListener(t, () => { spin.drag = null; });

  $('files').addEventListener('change', (e) => { importFiles([...e.target.files]); e.target.value = ''; });
  $('more').addEventListener('click', () => $('files').click());
  // On peut lâcher les fichiers n'importe où sur la page.
  let depth = 0;
  addEventListener('dragenter', () => { depth++; document.body.classList.add('over'); });
  addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; document.body.classList.remove('over'); } });
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => { e.preventDefault(); depth = 0; document.body.classList.remove('over'); if (e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]); });

  const on = (id, evt, fn) => $(id).addEventListener(evt, (e) => { fn(e.target.value); save(); render(); still(); });
  on('level', 'input', (v) => { state.level = Math.round(clamp(v, 1, 100)); });
  on('budget', 'input', (v) => { state.budget = Math.max(0, Number(v) || 0); });
  on('currency', 'change', (v) => { state.currency = v; });
  on('rate', 'input', (v) => { state.rates = { ...state.rates, [state.currency]: Math.max(0, Number(v.replace(',', '.')) || 0) }; });
  on('guide', 'change', (v) => { state.guide = v; state.variant = ''; });
  on('variant', 'change', (v) => { state.variant = v; });
  on('league', 'input', (v) => { state.league = v; });
  on('base', 'change', (v) => { state.exactBase = v === 'guide'; });
  on('sale', 'change', (v) => { state.status = v; });
  on('count', 'change', (v) => {
    state.count = Number(v);
    for (const g of Object.values(state.prefs)) for (const p of Object.values(g)) delete p.stats;
  });
  on('margin', 'change', (v) => { state.margin = Number(v); });
  $('side').addEventListener('click', (e) => {
    const v = e.target.dataset.side;
    if (v) { state.side = v; save(); renderDoll(); }
  });
  $('heroForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const out = $('heroStatus');
    try {
      state.hero = await H.read($('pob').value);
      state.level = clamp(state.hero.level, 1, 100);
      $('pob').value = '';
      out.textContent = ''; out.classList.remove('error');
      save(); render(); still();
      FX.wave($('heroForm')); FX.strike($('doll'));
    } catch (err) {
      out.textContent = `Not imported: ${err.message}.`; out.classList.add('error');
    }
  });
  $('level').addEventListener('blur', render);
  $('clear').addEventListener('click', () => {
    show++; state = fresh(); dollKey = ''; loadBuilds(); save(); render();
    $('status').textContent = 'Guides and settings cleared from this browser.';
    $('status').classList.remove('error');
  });
  const anim = $('anim');
  const label = () => { anim.textContent = FX.on ? 'Turn animations off' : 'Turn animations on'; };
  anim.addEventListener('click', () => { FX.setOn(!FX.on); label(); still(); });
  label();
  $('count').replaceChildren(...Object.entries(EXIGENCE).map(([v, t]) =>
    el('option', { value: v, textContent: v === '99' ? `${t}` : `${t}: ${v} stats` })));

  loadBuilds(); render(); still();
})();
