const pokeImg = document.querySelector('#poke-img');
const pokeDescription = document.querySelector('#desc');
const pokePS = document.querySelector('#ps');
const pokeDmg = document.querySelector('#dmg');
const pokeDef = document.querySelector('#dfs');
const pokeSpAtk = document.querySelector('#sp-atk');
const pokeSpDef = document.querySelector('#sp-def');
const pokeSpeed = document.querySelector('#speed');
const pokemonsList = document.querySelector('#pokemons');
const pokeName = document.querySelector('#name');

const BASE_API = 'https://pokeapi.co/api/v2/';
const pokemon_API = `${BASE_API}pokemon`;
const MAX_POKEMON_ID = 1025;
const MAX_BASE_STAT = 255;

let currentPokemon = null;
let comparedPokemon = null;
let normalSprites = [];
let shinySprites = [];
let isShinyMode = false;
let is3DMode = false;
let currentSprite = 0;
let activePokemonRequestId = 0;

// Pagination and Filtering State
let activeFilterType = 'all';
let activeFilterGen = 'all';
let filterCaughtOnly = false;
let currentOffset = 0;
const limit = 24;
let filteredPokemonList = [];

// Quick 1v1 Battle Simulator State
let simulatorState = {
  playerHP: 100,
  opponentHP: 100,
  opponentName: '',
  opponentImg: '',
  playerMoves: [],
  busy: false
};

const fetchData = (url) => window.fetchCachedJSON(url);
const formatPokemonName = (raw) => window.formatPokemonDisplayName(raw);

const setBarRatio = (el, ratio) => {
  if (!el) return;
  const clamped = Math.max(0, Math.min(1, ratio));
  el.style.transform = `scaleX(${clamped})`;
};

const setHealthBarState = (el, hpPercent) => {
  if (!el) return;
  setBarRatio(el, hpPercent / 100);
  el.classList.remove('hp-color', 'hp-warning', 'hp-danger');
  if (hpPercent <= 25) el.classList.add('hp-danger');
  else if (hpPercent <= 55) el.classList.add('hp-warning');
  else el.classList.add('hp-color');
};

const getActiveSprites = () => {
  if (isShinyMode && shinySprites.length > 0) return shinySprites;
  return normalSprites;
};

const renderActiveSprite = () => {
  const list = getActiveSprites();
  const counter = document.getElementById('sprite-counter');
  if (list.length === 0) {
    if (counter) counter.textContent = '1 / 1';
    return;
  }
  if (currentSprite >= list.length) currentSprite = 0;
  const activeUrl = list[currentSprite];
  pokeImg.src = activeUrl;
  if (counter) {
    counter.textContent = `${currentSprite + 1} / ${list.length}`;
  }
  if (is3DMode && window.Pokedex3D) {
    const primaryType = currentPokemon?.types?.[0]?.type?.name || 'normal';
    window.Pokedex3D.updateSpecimen(activeUrl, primaryType);
  }
};

const toggleSpecimen3D = async () => {
  const btn = document.getElementById('btn-3d-toggle');
  const host = document.getElementById('specimen-3d-host');
  const hint = document.getElementById('stage-3d-hint');
  if (!btn || !host || !window.Pokedex3D) return;

  window.playSound('click');

  if (is3DMode) {
    is3DMode = false;
    window.Pokedex3D.hideSpecimen();
    host.hidden = true;
    if (hint) hint.hidden = true;
    pokeImg.hidden = false;
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = 'Vista 3D';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Cargando 3D…';
  host.hidden = false;
  pokeImg.hidden = true;

  const list = getActiveSprites();
  const activeUrl = list[currentSprite] || pokeImg.src;
  const primaryType = currentPokemon?.types?.[0]?.type?.name || 'normal';

  try {
    const ok = await window.Pokedex3D.showSpecimen(host, activeUrl, primaryType);
    if (!ok) {
      host.hidden = true;
      pokeImg.hidden = false;
      window.openAppDialog('Visor 3D no disponible', 'Tu navegador no soporta WebGL en este momento. Seguimos mostrando la vista 2D.');
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = 'Vista 3D';
    } else {
      is3DMode = true;
      if (hint) hint.hidden = false;
      btn.setAttribute('aria-pressed', 'true');
      btn.textContent = 'Vista 2D';
    }
  } catch {
    host.hidden = true;
    pokeImg.hidden = false;
    window.openAppDialog('No se pudo cargar Three.js', 'Revisa tu conexión para descargar el visor 3D.');
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = 'Vista 3D';
  } finally {
    btn.disabled = false;
  }
};

const syncShinyButtonUI = () => {
  const btn = document.getElementById('shiny-toggle');
  const glyph = document.getElementById('shiny-glyph');
  if (!btn) return;
  const hasShiny = shinySprites.length > 0;
  btn.disabled = !hasShiny;
  btn.setAttribute('aria-pressed', String(isShinyMode && hasShiny));
  if (glyph) glyph.textContent = isShinyMode && hasShiny ? '◆' : '◇';
};

const toggleShinyView = () => {
  if (shinySprites.length === 0) return;
  window.playSound('click');
  isShinyMode = !isShinyMode;
  currentSprite = 0;
  syncShinyButtonUI();
  renderActiveSprite();
};

// Caught & Arena Team buttons on current Pokémon card
const syncSpecimenActionButtons = () => {
  if (!currentPokemon) return;

  const catchBtn = document.getElementById('btn-catch-toggle');
  const catchLabel = document.getElementById('catch-btn-label');
  const caught = window.isPokemonCaught(currentPokemon.id);
  if (catchBtn && catchLabel) {
    catchBtn.setAttribute('aria-pressed', String(caught));
    catchLabel.textContent = caught ? 'Capturado' : 'Marcar capturado';
  }

  const arenaBtn = document.getElementById('btn-send-arena');
  const arenaLabel = document.getElementById('arena-btn-label');
  const team = window.getSavedArenaTeam();
  const inTeam = window.isInSavedArenaTeam(currentPokemon.id);
  if (arenaBtn && arenaLabel) {
    arenaBtn.setAttribute('aria-pressed', String(inTeam));
    arenaLabel.textContent = inTeam
      ? `En Arena 3v3 (${team.length}/3)`
      : `Añadir a Arena 3v3 (${team.length}/3)`;
  }
};

const handleToggleCaught = () => {
  if (!currentPokemon) return;
  window.playSound('click');
  const caught = window.togglePokemonCaught(currentPokemon.id);
  if (caught && is3DMode && window.Pokedex3D) {
    window.Pokedex3D.pulsePokeball();
  }
  syncSpecimenActionButtons();
  if (filterCaughtOnly) {
    currentOffset = 0;
    loadPokemonList();
  } else {
    refreshCatalogCaughtMarks();
  }
};

const handleToggleArenaTeam = () => {
  if (!currentPokemon) return;
  const res = window.toggleSavedArenaMember({
    id: currentPokemon.id,
    name: currentPokemon.name
  });
  if (res.status === 'full') {
    window.playSound('error');
    window.openAppDialog(
      'Equipo Arena 3v3 completo',
      'Ya tienes 3 Pokémon guardados para la Arena 3v3. Entra a Arena 3v3 para quitar uno o combatir con tu equipo actual.'
    );
    return;
  }
  window.playSound('scan');
  syncSpecimenActionButtons();
};

const refreshCatalogCaughtMarks = () => {
  const caughtIds = new Set(window.getCaughtIds());
  document.querySelectorAll('.pokemon-card-btn').forEach((btn) => {
    const id = Number(btn.dataset.pokemonId);
    let mark = btn.querySelector('.card-caught-mark');
    if (caughtIds.has(id)) {
      if (!mark) {
        mark = document.createElement('span');
        mark.className = 'card-caught-mark';
        mark.setAttribute('title', 'Capturado');
        mark.setAttribute('aria-hidden', 'true');
        mark.innerHTML =
          '<svg class="icon-svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><line x1="3" y1="12" x2="21" y2="12"></line><circle cx="12" cy="12" r="2.5"></circle></svg>';
        btn.appendChild(mark);
      }
    } else if (mark) {
      mark.remove();
    }
  });
};

// Abilities (native non-exclusive <details> disclosures with Spanish descriptions)
const loadAbilities = (abilities, requestId) => {
  const container = document.getElementById('pokemon-abilities');
  if (!container) return;

  if (!abilities || abilities.length === 0) {
    container.innerHTML = '<p class="inline-status">Sin habilidades registradas.</p>';
    return;
  }

  container.innerHTML = '<p class="inline-status">Cargando habilidades…</p>';

  Promise.all(abilities.map((entry) => fetchData(entry.ability.url)))
    .then((results) => {
      if (requestId !== activePokemonRequestId) return;
      container.innerHTML = '';

      results.forEach((abData, idx) => {
        const isHidden = abilities[idx].is_hidden;
        const esName = abData.names?.find((n) => n.language.name === 'es')?.name;
        const displayName = esName || formatPokemonName(abData.name);

        const esFlavor = abData.flavor_text_entries?.find((f) => f.language.name === 'es')?.flavor_text;
        const enFlavor = abData.flavor_text_entries?.find((f) => f.language.name === 'en')?.flavor_text;
        const esEffect = abData.effect_entries?.find((e) => e.language.name === 'es')?.short_effect;
        const enEffect = abData.effect_entries?.find((e) => e.language.name === 'en')?.short_effect;
        const desc = (esFlavor || esEffect || enFlavor || enEffect || 'Sin descripción disponible.')
          .replace(/[\n\f\r]+/g, ' ');

        const details = document.createElement('details');
        details.className = 'ability-item';
        details.innerHTML = `
          <summary class="ability-summary">
            <span>${displayName}</span>
            ${isHidden ? '<span class="ability-tag">Oculta</span>' : ''}
          </summary>
          <p class="ability-desc">${desc}</p>
        `;
        container.appendChild(details);
      });
    })
    .catch(() => {
      if (requestId !== activePokemonRequestId) return;
      container.innerHTML = '<p class="inline-status">No se pudieron cargar las habilidades.</p>';
    });
};

// 1v1 Stats Comparator
const STAT_META_MAP = [
  { key: 'hp', barId: 'ps', valId: 'ps-val', cmpId: 'cmp-ps', deltaId: 'delta-ps' },
  { key: 'attack', barId: 'dmg', valId: 'dmg-val', cmpId: 'cmp-dmg', deltaId: 'delta-dmg' },
  { key: 'defense', barId: 'dfs', valId: 'dfs-val', cmpId: 'cmp-dfs', deltaId: 'delta-dfs' },
  { key: 'special-attack', barId: 'sp-atk', valId: 'sp-atk-val', cmpId: 'cmp-sp-atk', deltaId: 'delta-sp-atk' },
  { key: 'special-defense', barId: 'sp-def', valId: 'sp-def-val', cmpId: 'cmp-sp-def', deltaId: 'delta-sp-def' },
  { key: 'speed', barId: 'speed', valId: 'speed-val', cmpId: 'cmp-speed', deltaId: 'delta-speed' }
];

const getStatValue = (pokemonData, statKey) =>
  pokemonData?.stats?.find((s) => s.stat.name === statKey)?.base_stat ?? 0;

const renderStatsAndComparison = () => {
  if (!currentPokemon) return;

  const isComparing = Boolean(comparedPokemon);
  let totalCurrent = 0;
  let totalCompare = 0;

  STAT_META_MAP.forEach(({ key, barId, valId, cmpId, deltaId }) => {
    const val = getStatValue(currentPokemon, key);
    totalCurrent += val;
    const valEl = document.getElementById(valId);
    const barEl = document.getElementById(barId);
    if (valEl) valEl.textContent = String(val);
    setBarRatio(barEl, val / MAX_BASE_STAT);

    const row = document.querySelector(`.stat-row[data-stat="${key}"]`);
    const cmpTrack = row?.querySelector('[data-compare-track]');
    const cmpBar = document.getElementById(cmpId);
    const deltaEl = document.getElementById(deltaId);

    if (row) row.classList.toggle('is-comparing', isComparing);
    if (cmpTrack) cmpTrack.hidden = !isComparing;

    if (isComparing && deltaEl) {
      const cmpVal = getStatValue(comparedPokemon, key);
      totalCompare += cmpVal;
      setBarRatio(cmpBar, cmpVal / MAX_BASE_STAT);
      const diff = val - cmpVal;
      deltaEl.hidden = false;
      deltaEl.classList.remove('stat-delta--pos', 'stat-delta--neg');
      if (diff > 0) {
        deltaEl.textContent = `+${diff}`;
        deltaEl.classList.add('stat-delta--pos');
      } else if (diff < 0) {
        deltaEl.textContent = `${diff}`;
        deltaEl.classList.add('stat-delta--neg');
      } else {
        deltaEl.textContent = '0';
      }
      deltaEl.setAttribute('title', `${formatPokemonName(comparedPokemon.name)}: ${cmpVal}`);
    } else if (deltaEl) {
      deltaEl.hidden = true;
    }
  });

  const totalEl = document.getElementById('stat-total');
  const deltaTotalEl = document.getElementById('delta-total');
  if (totalEl) totalEl.textContent = String(totalCurrent);

  if (deltaTotalEl) {
    if (isComparing) {
      const diff = totalCurrent - totalCompare;
      deltaTotalEl.hidden = false;
      deltaTotalEl.classList.remove('stat-delta--pos', 'stat-delta--neg');
      if (diff > 0) {
        deltaTotalEl.textContent = ` (+${diff})`;
        deltaTotalEl.classList.add('stat-delta--pos');
      } else if (diff < 0) {
        deltaTotalEl.textContent = ` (${diff})`;
        deltaTotalEl.classList.add('stat-delta--neg');
      } else {
        deltaTotalEl.textContent = ' (0)';
      }
    } else {
      deltaTotalEl.hidden = true;
    }
  }

  const cmpHeader = document.getElementById('compare-active-header');
  if (cmpHeader) {
    if (isComparing) {
      const cmpName = formatPokemonName(comparedPokemon.name);
      const cmpSprite =
        comparedPokemon.sprites.other['official-artwork'].front_default ||
        comparedPokemon.sprites.front_default ||
        './img/pokebola.png';
      cmpHeader.hidden = false;
      cmpHeader.innerHTML = `
        <span class="compare-rival-pill">
          <img src="${cmpSprite}" width="32" height="32" alt="">
          vs ${window.formatCatalogId(comparedPokemon.id)} ${cmpName} (${totalCompare})
        </span>
        <button type="button" class="btn" onclick="clearComparePokemon()">Quitar</button>
      `;
    } else {
      cmpHeader.hidden = true;
      cmpHeader.innerHTML = '';
    }
  }
};

const toggleComparePanel = () => {
  const panel = document.getElementById('compare-panel');
  const btn = document.getElementById('btn-compare-toggle');
  if (!panel || !btn) return;
  const willOpen = panel.hidden;
  panel.hidden = !willOpen;
  btn.setAttribute('aria-expanded', String(willOpen));
  if (willOpen) {
    document.getElementById('compare-search')?.focus();
  }
};

const submitComparePokemon = (e) => {
  if (e) e.preventDefault();
  const input = document.getElementById('compare-search');
  const query = window.parsePokemonQuery(input?.value);
  if (!query) {
    input?.focus();
    return;
  }

  fetchData(`${BASE_API}pokemon/${encodeURIComponent(query)}`)
    .then((data) => {
      window.playSound('scan');
      comparedPokemon = data;
      if (input) input.value = '';
      renderStatsAndComparison();
    })
    .catch(() => {
      window.playSound('error');
      window.openAppDialog(
        'No se encontró el Pokémon a comparar',
        `No encontramos «${query}». Prueba eligiendo una sugerencia de la lista o un número del 1 al ${MAX_POKEMON_ID}.`
      );
    });
};

const clearComparePokemon = () => {
  window.playSound('click');
  comparedPokemon = null;
  renderStatsAndComparison();
};

// Sync selected Pokémon and filters with URL for shareability & working Back button
const syncUrlState = (pokemonId, pushHistory = false) => {
  try {
    const url = new URL(window.location.href);
    if (pokemonId) url.searchParams.set('pokemon', String(pokemonId));
    if (activeFilterType !== 'all') url.searchParams.set('type', activeFilterType);
    else url.searchParams.delete('type');
    if (activeFilterGen !== 'all') url.searchParams.set('gen', activeFilterGen);
    else url.searchParams.delete('gen');

    if (pushHistory) window.history.pushState({ pokemonId }, '', url);
    else window.history.replaceState({ pokemonId }, '', url);
  } catch {
    // Ignore on file://
  }
};

// Play current pokemon cry
const playCry = () => {
  if (!currentPokemon || !currentPokemon.cries) return;
  const cryUrl = currentPokemon.cries.latest || currentPokemon.cries.legacy;
  if (cryUrl) {
    const audio = new Audio(cryUrl);
    audio.volume = 0.35;
    audio.play().catch(() => {
      window.showCyberModal('No se pudo reproducir el grito de este Pokémon en tu navegador.');
    });
  }
};

// Render Type Effectiveness
const printTypeEffectiveness = (types) => {
  const container = document.querySelector('#effectiveness-container');
  if (!container) return;

  const defenderTypes = types.map((t) => t.type.name);
  const weaknesses = [];
  const resistances = [];
  const immunities = [];

  Object.keys(window.POKEDEX_TYPES_ES).forEach((atkType) => {
    const mult = window.getTypeMultiplier(atkType, defenderTypes);
    if (mult > 1) weaknesses.push({ type: atkType, mult });
    else if (mult > 0 && mult < 1) resistances.push({ type: atkType, mult });
    else if (mult === 0) immunities.push({ type: atkType, mult });
  });

  weaknesses.sort((a, b) => b.mult - a.mult);
  resistances.sort((a, b) => a.mult - b.mult);

  let html = '';
  if (weaknesses.length > 0) {
    html += `
      <div class="matchup-block">
        <span class="matchup-title">Débil contra</span>
        <div class="types-container">
          ${weaknesses.map((w) => window.formatTypeBadgeHTML(w.type, window.formatMultiplier(w.mult))).join('')}
        </div>
      </div>`;
  }
  if (resistances.length > 0) {
    html += `
      <div class="matchup-block">
        <span class="matchup-title">Resistente a</span>
        <div class="types-container">
          ${resistances.map((r) => window.formatTypeBadgeHTML(r.type, window.formatMultiplier(r.mult))).join('')}
        </div>
      </div>`;
  }
  if (immunities.length > 0) {
    html += `
      <div class="matchup-block">
        <span class="matchup-title">Inmune a</span>
        <div class="types-container">
          ${immunities.map((i) => window.formatTypeBadgeHTML(i.type, '0×')).join('')}
        </div>
      </div>`;
  }

  container.innerHTML = html || '<p class="inline-status">Sin debilidades ni resistencias especiales.</p>';
};

// Update Habitat (real PokéAPI data)
const updateHabitat = (speciesData) => {
  const habitatVal = document.getElementById('radar-habitat-val');
  if (!habitatVal) return;
  const raw = speciesData.habitat ? speciesData.habitat.name : '';
  habitatVal.textContent = window.POKEDEX_HABITATS_ES[raw] || 'No registrado';
};

// Traverse and print Evolution Chain using accessible <button> elements
const printEvolutionChain = (speciesUrl, requestId) => {
  const container = document.querySelector('#evolutions-list');
  if (!container) return;

  container.innerHTML = '<p class="inline-status">Cargando cadena evolutiva…</p>';

  fetchData(speciesUrl)
    .then((species) => {
      if (requestId !== activePokemonRequestId) return null;
      updateHabitat(species);
      return fetchData(species.evolution_chain.url);
    })
    .then((chainData) => {
      if (!chainData || requestId !== activePokemonRequestId) return;
      const steps = [];
      const traverse = (node) => {
        if (!node) return;
        steps.push({
          name: node.species.name,
          id: Number(node.species.url.split('/').filter(Boolean).pop())
        });
        if (node.evolves_to && node.evolves_to.length > 0) {
          node.evolves_to.forEach((next) => traverse(next));
        }
      };
      traverse(chainData.chain);

      return Promise.all(steps.map((step) => fetchData(`${pokemon_API}/${step.id}`))).then((pokes) => {
        if (requestId !== activePokemonRequestId) return;
        container.innerHTML = '';

        pokes.forEach((poke, idx) => {
          if (idx > 0) {
            const arrow = document.createElement('span');
            arrow.className = 'evolution-arrow';
            arrow.setAttribute('aria-hidden', 'true');
            arrow.textContent = '→';
            container.appendChild(arrow);
          }

          const isCurrent = currentPokemon && poke.id === currentPokemon.id;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'evolution-node';
          if (isCurrent) btn.setAttribute('aria-current', 'true');
          btn.setAttribute('aria-label', `Ver ficha de ${formatPokemonName(poke.name)}, número ${poke.id}`);
          btn.addEventListener('click', () => {
            if (isCurrent) return;
            window.playSound('click');
            printPokemon(poke.id, true);
          });

          const spriteUrl =
            poke.sprites.other['official-artwork'].front_default ||
            poke.sprites.front_default ||
            './img/pokebola.png';

          btn.innerHTML = `
            <img src="${spriteUrl}" width="56" height="56" alt="" loading="lazy">
            <span class="catalog-id">${window.formatCatalogId(poke.id)}</span>
            <span class="evo-name">${formatPokemonName(poke.name)}</span>
          `;
          container.appendChild(btn);
        });
      });
    })
    .catch(() => {
      if (requestId !== activePokemonRequestId) return;
      container.innerHTML = '<p class="inline-status">Cadena evolutiva no disponible en este momento.</p>';
    });
};

// High-contrast scannable QR code
const updateQRCode = (id) => {
  const qrImg = document.getElementById('specimen-qr');
  if (qrImg) {
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
      `https://www.pokemon.com/es/pokedex/${id}`
    )}&color=1a1816&bgcolor=ffffff`;
    qrImg.alt = `Código QR para abrir la ficha oficial del Pokémon número ${id} en pokemon.com`;
  }
};

// Load Moves Table
const loadMoveset = (moves, requestId) => {
  const container = document.getElementById('moves-table-body');
  if (!container) return;

  container.innerHTML = '<tr><td colspan="5">Cargando movimientos…</td></tr>';

  const topMoves = moves.slice(0, 6);
  if (topMoves.length === 0) {
    container.innerHTML = '<tr><td colspan="5">Sin movimientos registrados.</td></tr>';
    return;
  }

  Promise.all(topMoves.map((m) => fetchData(m.move.url)))
    .then((results) => {
      if (requestId !== activePokemonRequestId) return;
      container.innerHTML = '';

      results.forEach((moveData, i) => {
        const versionInfo = moves[i].version_group_details[0];
        const rawMethod = versionInfo ? versionInfo.move_learn_method.name : '';
        const level = versionInfo ? versionInfo.level_learned_at : 0;
        const learnText =
          level > 0 ? `Nivel ${level}` : window.POKEDEX_METHODS_ES[rawMethod] || rawMethod || '–';

        const esName = moveData.names?.find((n) => n.language.name === 'es')?.name;
        const displayName = esName || moveData.name.replace(/-/g, ' ');

        const row = document.createElement('tr');
        row.innerHTML = `
          <th scope="row">${displayName}</th>
          <td>${window.formatTypeBadgeHTML(moveData.type.name)}</td>
          <td class="num-cell">${moveData.power ?? '–'}</td>
          <td class="num-cell">${moveData.accuracy ? `${moveData.accuracy}%` : '–'}</td>
          <td>${learnText}</td>
        `;
        container.appendChild(row);
      });
    })
    .catch(() => {
      if (requestId !== activePokemonRequestId) return;
      container.innerHTML = '<tr><td colspan="5">No se pudieron cargar los movimientos.</td></tr>';
    });
};

// Quick 1v1 Battle Simulation Engine
const startBattleSimulation = (fromUserAction = false) => {
  if (!currentPokemon) return;
  if (fromUserAction) window.playSound('scan');

  const battleLog = document.getElementById('battle-log');
  const btnContainer = document.getElementById('battle-moves-container');
  const playerNameEl = document.getElementById('player-sim-name');

  if (playerNameEl) playerNameEl.textContent = formatPokemonName(currentPokemon.name);
  if (battleLog) {
    battleLog.innerHTML = '<p class="log-entry system-msg">Preparando rival de práctica…</p>';
  }
  if (btnContainer) btnContainer.innerHTML = '';

  const opponents = [4, 7, 9, 25, 133, 143, 150, 94, 131];
  const candidates = opponents.filter((id) => id !== currentPokemon.id);
  const opponentId = candidates[Math.floor(Math.random() * candidates.length)];

  fetchData(`${pokemon_API}/${opponentId}`)
    .then((opp) => {
      simulatorState.playerHP = 100;
      simulatorState.opponentHP = 100;
      simulatorState.opponentName = formatPokemonName(opp.name);
      simulatorState.opponentImg =
        opp.sprites.other['official-artwork'].front_default || opp.sprites.front_default;
      simulatorState.busy = false;

      const playerMovesRaw = currentPokemon.moves.slice(0, 4);
      return Promise.all(playerMovesRaw.map((m) => fetchData(m.move.url))).then((moves) => {
        simulatorState.playerMoves = moves.map((m) => ({
          name: m.names?.find((n) => n.language.name === 'es')?.name || m.name.replace(/-/g, ' '),
          type: m.type.name,
          power: m.power || 45
        }));

        document.getElementById('opp-name').textContent = simulatorState.opponentName;
        const oppImg = document.getElementById('opp-img');
        oppImg.src = simulatorState.opponentImg;
        oppImg.alt = `Rival ${simulatorState.opponentName}`;

        setHealthBarState(document.getElementById('player-hp-bar'), 100);
        setHealthBarState(document.getElementById('opp-hp-bar'), 100);
        const oppHpText = document.getElementById('opp-hp-text');
        const playerHpText = document.getElementById('player-hp-text');
        if (oppHpText) oppHpText.textContent = '100 / 100 PS';
        if (playerHpText) playerHpText.textContent = '100 / 100 PS';

        btnContainer.innerHTML = '';
        simulatorState.playerMoves.forEach((move) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'move-btn';
          btn.innerHTML = `
            <span>${move.name}</span>
            <span class="move-btn-meta">${move.power}</span>
          `;
          btn.addEventListener('click', () => executePlayerTurn(move));
          btnContainer.appendChild(btn);
        });

        battleLog.innerHTML = '';
        appendBattleLog(`Rival listo: ${simulatorState.opponentName}. Elige tu primer movimiento.`, true);
      });
    })
    .catch(() => {
      if (battleLog) {
        battleLog.innerHTML =
          '<p class="log-entry">No se pudo iniciar el combate de práctica. Intenta con «Nuevo rival».</p>';
      }
    });
};

const setSimButtonsDisabled = (disabled) => {
  document.querySelectorAll('#battle-moves-container button').forEach((b) => {
    b.disabled = disabled;
  });
};

const executePlayerTurn = (move) => {
  if (simulatorState.busy || simulatorState.opponentHP <= 0 || simulatorState.playerHP <= 0) return;
  simulatorState.busy = true;
  setSimButtonsDisabled(true);
  window.playSound('click');

  let dmg = Math.floor(move.power / 7 + Math.random() * 5);
  const isCritical = Math.random() > 0.85;
  if (isCritical) dmg = Math.floor(dmg * 1.5);

  simulatorState.opponentHP = Math.max(0, simulatorState.opponentHP - dmg);
  setHealthBarState(document.getElementById('opp-hp-bar'), simulatorState.opponentHP);
  const oppHpText = document.getElementById('opp-hp-text');
  if (oppHpText) oppHpText.textContent = `${simulatorState.opponentHP} / 100 PS`;

  const playerDisplay = formatPokemonName(currentPokemon.name);
  appendBattleLog(`${playerDisplay} usó ${move.name} (-${dmg} PS${isCritical ? ', crítico' : ''}).`);

  if (simulatorState.opponentHP <= 0) {
    window.playSound('win');
    appendBattleLog(`Victoria de ${playerDisplay}. Pulsa «Nuevo rival» para otra ronda.`, true);
    simulatorState.busy = false;
    return;
  }

  setTimeout(() => {
    if (simulatorState.playerHP <= 0) return;
    const oppDmg = Math.floor(8 + Math.random() * 7);
    simulatorState.playerHP = Math.max(0, simulatorState.playerHP - oppDmg);
    setHealthBarState(document.getElementById('player-hp-bar'), simulatorState.playerHP);
    const playerHpText = document.getElementById('player-hp-text');
    if (playerHpText) playerHpText.textContent = `${simulatorState.playerHP} / 100 PS`;

    window.playSound('error');
    appendBattleLog(`${simulatorState.opponentName} contraatacó (-${oppDmg} PS).`);

    if (simulatorState.playerHP <= 0) {
      appendBattleLog(`${playerDisplay} se debilitó. Pulsa «Nuevo rival» para reintentar.`, true);
      simulatorState.busy = false;
      return;
    }

    simulatorState.busy = false;
    setSimButtonsDisabled(false);
  }, 650);
};

const appendBattleLog = (msg, isSystem = false) => {
  const log = document.getElementById('battle-log');
  if (!log) return;
  const entry = document.createElement('p');
  entry.className = isSystem ? 'log-entry system-msg' : 'log-entry';
  entry.textContent = msg;
  log.appendChild(entry);
  log.scrollTop = log.scrollHeight;
};

const writeDescription = (speciesUrl, node, requestId) => {
  fetchData(speciesUrl)
    .then((specie) => {
      if (requestId !== activePokemonRequestId) return;
      const entry =
        specie.flavor_text_entries.find((e) => e.language.name === 'es') ||
        specie.flavor_text_entries.find((e) => e.language.name === 'en') ||
        specie.flavor_text_entries[0];
      if (entry && node) {
        node.textContent = entry.flavor_text.replace(/[\n\f\r]+/g, ' ');
      }
    })
    .catch(() => {
      if (requestId !== activePokemonRequestId) return;
      if (node) node.textContent = 'Descripción no disponible en este momento.';
    });
};

const highlightActiveCatalogCard = (id) => {
  document.querySelectorAll('.pokemon-card-btn').forEach((btn) => {
    if (Number(btn.dataset.pokemonId) === id) btn.setAttribute('aria-current', 'true');
    else btn.removeAttribute('aria-current');
  });
};

const printPokemon = (pokemon, pushHistory = false) => {
  const requestId = ++activePokemonRequestId;

  fetchData(`${pokemon_API}/${pokemon}`)
    .then((data) => {
      if (requestId !== activePokemonRequestId) return;
      currentPokemon = data;
      normalSprites = [];
      shinySprites = [];
      currentSprite = 0;

      const displayName = formatPokemonName(data.name);
      const paddedId = window.formatCatalogId(data.id);

      const stage = document.getElementById('specimen-stage');
      if (stage && data.types[0]) {
        stage.dataset.primaryType = data.types[0].type.name;
      }

      const catalogBadge = document.getElementById('specimen-catalog-badge');
      if (catalogBadge) catalogBadge.textContent = paddedId;

      const navPos = document.getElementById('nav-position');
      if (navPos) navPos.textContent = `${paddedId} / ${MAX_POKEMON_ID}`;

      // Separate normal and shiny sprites cleanly
      const pushUnique = (arr, url) => {
        if (url && typeof url === 'string' && !arr.includes(url)) arr.push(url);
      };
      pushUnique(normalSprites, data.sprites.other['official-artwork'].front_default);
      pushUnique(normalSprites, data.sprites.front_default);
      pushUnique(normalSprites, data.sprites.back_default);

      pushUnique(shinySprites, data.sprites.other['official-artwork'].front_shiny);
      pushUnique(shinySprites, data.sprites.front_shiny);
      pushUnique(shinySprites, data.sprites.back_shiny);

      if (shinySprites.length === 0) isShinyMode = false;
      pokeImg.alt = `Ilustración oficial de ${displayName}`;
      syncShinyButtonUI();
      renderActiveSprite();

      // Title, physical measures & types
      pokeName.textContent = displayName;
      document.title = `${displayName} (${paddedId}) | Pokédex`;

      const physicalMeta = document.getElementById('physical-meta');
      if (physicalMeta) {
        const heightM = (data.height / 10).toFixed(1);
        const weightKg = (data.weight / 10).toFixed(1);
        physicalMeta.innerHTML = `<span>${heightM} m</span><span>${weightKg} kg</span>`;
      }

      const typesContainer = document.getElementById('pokemon-types');
      if (typesContainer) {
        typesContainer.innerHTML = data.types
          .map((t) => window.formatTypeBadgeHTML(t.type.name))
          .join('');
      }

      syncSpecimenActionButtons();
      renderStatsAndComparison();
      loadAbilities(data.abilities, requestId);

      // Secondary panels
      writeDescription(data.species.url, pokeDescription, requestId);
      printTypeEffectiveness(data.types);
      printEvolutionChain(data.species.url, requestId);
      updateQRCode(data.id);
      loadMoveset(data.moves, requestId);
      startBattleSimulation(false);
      highlightActiveCatalogCard(data.id);
      syncUrlState(data.id, pushHistory);
    })
    .catch(() => {
      if (requestId !== activePokemonRequestId) return;
      pokeName.textContent = 'No se pudo cargar el Pokémon';
      pokeDescription.textContent =
        'Ocurrió un error al consultar PokéAPI. Revisa tu conexión e intenta de nuevo.';
    });
};

// Generation ID boundary mapping
const getGenBoundaries = (gen) => {
  switch (gen) {
    case '1': return { min: 1, max: 151 };
    case '2': return { min: 152, max: 251 };
    case '3': return { min: 252, max: 386 };
    case '4': return { min: 387, max: 493 };
    case '5': return { min: 494, max: 649 };
    case '6': return { min: 650, max: 721 };
    case '7': return { min: 722, max: 809 };
    case '8': return { min: 810, max: 898 };
    case '9': return { min: 899, max: 1025 };
    default: return null;
  }
};

const updatePaginationUI = (totalCount) => {
  const infoEl = document.getElementById('catalog-page-info');
  const prevBtn = document.getElementById('btn-prev-page');
  const nextBtn = document.getElementById('btn-next-page');

  const start = totalCount === 0 ? 0 : currentOffset + 1;
  const end = Math.min(currentOffset + limit, totalCount);

  if (infoEl) {
    infoEl.textContent =
      totalCount === 0 ? 'Sin resultados' : `Mostrando ${start}–${end} de ${totalCount}`;
  }
  if (prevBtn) prevBtn.disabled = currentOffset <= 0;
  if (nextBtn) nextBtn.disabled = currentOffset + limit >= totalCount;
};

const renderCatalogSkeletons = () => {
  pokemonsList.innerHTML = Array.from(
    { length: 8 },
    () => '<li class="skeleton-card" aria-hidden="true"></li>'
  ).join('');
};

const renderCatalogError = (message) => {
  pokemonsList.innerHTML = `
    <li class="state-banner state-banner--error">
      <p>${message}</p>
      <button type="button" class="btn" onclick="loadPokemonList()">Reintentar</button>
    </li>`;
};

const resetFilters = () => {
  activeFilterType = 'all';
  activeFilterGen = 'all';
  filterCaughtOnly = false;
  currentOffset = 0;
  const ft = document.getElementById('filter-type');
  const fg = document.getElementById('filter-gen');
  const fc = document.getElementById('filter-caught');
  if (ft) ft.value = 'all';
  if (fg) fg.value = 'all';
  if (fc) fc.checked = false;
  syncUrlState(currentPokemon?.id, false);
  loadPokemonList();
};

const loadPokemonList = () => {
  renderCatalogSkeletons();

  if (activeFilterType === 'all' && activeFilterGen === 'all' && !filterCaughtOnly) {
    fetchData(`${pokemon_API}?limit=${limit}&offset=${currentOffset}`)
      .then((data) => {
        updatePaginationUI(Math.min(data.count || MAX_POKEMON_ID, MAX_POKEMON_ID));
        renderListItems(data.results);
      })
      .catch(() => {
        renderCatalogError('No se pudo cargar el catálogo desde PokéAPI. Verifica tu conexión.');
      });
    return;
  }

  const proceedWithFiltering = (allCandidates) => {
    const caughtSet = filterCaughtOnly ? new Set(window.getCaughtIds()) : null;

    let filtered = allCandidates.filter((p) => {
      const id = parseInt(p.url.split('/').filter(Boolean).pop(), 10);
      if (id > MAX_POKEMON_ID) return false;
      if (caughtSet && !caughtSet.has(id)) return false;
      return true;
    });

    const bounds = getGenBoundaries(activeFilterGen);
    if (bounds) {
      filtered = filtered.filter((p) => {
        const id = parseInt(p.url.split('/').filter(Boolean).pop(), 10);
        return id >= bounds.min && id <= bounds.max;
      });
    }

    filteredPokemonList = filtered;
    updatePaginationUI(filteredPokemonList.length);

    const slice = filteredPokemonList.slice(currentOffset, currentOffset + limit);
    if (slice.length === 0) {
      const msg = filterCaughtOnly
        ? 'Aún no tienes Pokémon capturados que coincidan con estos filtros.'
        : 'No hay Pokémon que coincidan con el tipo y la generación seleccionados.';
      pokemonsList.innerHTML = `
        <li class="state-banner">
          <p>${msg}</p>
          <button type="button" class="btn" onclick="resetFilters()">Limpiar filtros</button>
        </li>`;
    } else {
      renderListItems(slice);
    }
  };

  if (activeFilterType !== 'all') {
    fetchData(`${BASE_API}type/${activeFilterType}`)
      .then((data) => proceedWithFiltering(data.pokemon.map((p) => p.pokemon)))
      .catch(() => renderCatalogError('No se pudo filtrar por tipo. Intenta nuevamente.'));
  } else if (filterCaughtOnly && activeFilterGen === 'all') {
    const caughtIds = window.getCaughtIds();
    const candidates = caughtIds.map((id) => ({ url: `${pokemon_API}/${id}/` }));
    proceedWithFiltering(candidates);
  } else {
    fetchData(`${pokemon_API}?limit=${MAX_POKEMON_ID}&offset=0`)
      .then((data) => proceedWithFiltering(data.results))
      .catch(() => renderCatalogError('No se pudo filtrar por generación. Intenta nuevamente.'));
  }
};

const renderListItems = (list) => {
  Promise.all(list.map((p) => fetchData(p.url).catch(() => null))).then((detailsList) => {
    pokemonsList.innerHTML = '';
    const valid = detailsList.filter(Boolean);
    const caughtSet = new Set(window.getCaughtIds());

    if (valid.length === 0) {
      renderCatalogError('No se pudieron cargar las tarjetas de esta página.');
      return;
    }

    const fragment = document.createDocumentFragment();
    valid.forEach((details) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pokemon-card-btn';
      btn.dataset.pokemonId = String(details.id);
      if (currentPokemon && currentPokemon.id === details.id) {
        btn.setAttribute('aria-current', 'true');
      }

      const displayName = formatPokemonName(details.name);
      const spriteUrl =
        details.sprites.other['official-artwork'].front_default ||
        details.sprites.front_default ||
        './img/pokebola.png';
      const isCaught = caughtSet.has(details.id);

      btn.setAttribute(
        'aria-label',
        `Ver ficha de ${displayName}, número ${details.id}${isCaught ? ', capturado' : ''}`
      );
      btn.addEventListener('click', () => {
        window.playSound('click');
        printPokemon(details.id, true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });

      btn.innerHTML = `
        ${
          isCaught
            ? '<span class="card-caught-mark" title="Capturado" aria-hidden="true"><svg class="icon-svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><line x1="3" y1="12" x2="21" y2="12"></line><circle cx="12" cy="12" r="2.5"></circle></svg></span>'
            : ''
        }
        <div class="card-img-wrapper">
          <img src="${spriteUrl}" width="80" height="80" alt="" loading="lazy">
        </div>
        <span class="catalog-id">${window.formatCatalogId(details.id)}</span>
        <span class="card-title">${displayName}</span>
        <div class="types-container">
          ${details.types.map((t) => window.formatTypeBadgeHTML(t.type.name)).join('')}
        </div>
      `;

      li.appendChild(btn);
      fragment.appendChild(li);
    });

    pokemonsList.appendChild(fragment);
  });
};

const prevImg = () => {
  const list = getActiveSprites();
  if (list.length === 0) return;
  window.playSound('click');
  currentSprite = currentSprite === 0 ? list.length - 1 : currentSprite - 1;
  renderActiveSprite();
};

const nextImg = () => {
  const list = getActiveSprites();
  if (list.length === 0) return;
  window.playSound('click');
  currentSprite = currentSprite === list.length - 1 ? 0 : currentSprite + 1;
  renderActiveSprite();
};

const prevPokemon = () => {
  if (!currentPokemon) return;
  window.playSound('click');
  const prevId = currentPokemon.id <= 1 ? MAX_POKEMON_ID : currentPokemon.id - 1;
  printPokemon(prevId, true);
};

const nextPokemon = () => {
  if (!currentPokemon) return;
  window.playSound('click');
  const nextId = currentPokemon.id >= MAX_POKEMON_ID ? 1 : currentPokemon.id + 1;
  printPokemon(nextId, true);
};

const nextPokemons = () => {
  window.playSound('click');
  if (activeFilterType === 'all' && activeFilterGen === 'all' && !filterCaughtOnly) {
    if (currentOffset + limit < MAX_POKEMON_ID) {
      currentOffset += limit;
      loadPokemonList();
    }
  } else if (currentOffset + limit < filteredPokemonList.length) {
    currentOffset += limit;
    loadPokemonList();
  }
};

const prevPokemons = () => {
  window.playSound('click');
  if (currentOffset - limit >= 0) {
    currentOffset -= limit;
    loadPokemonList();
  }
};

const searchPokemon = (e) => {
  if (e) e.preventDefault();
  const searchForm = document.querySelector('#search-form');
  const input = searchForm.querySelector('input[name="search"]');
  const query = window.parsePokemonQuery(input.value);

  if (!query) {
    input.focus();
    return;
  }

  fetchData(`${BASE_API}pokemon/${encodeURIComponent(query)}`)
    .then((data) => {
      window.playSound('scan');
      printPokemon(data.id, true);
      input.value = '';
    })
    .catch(() => {
      window.playSound('error');
      window.showCyberModal(
        `No se encontró ningún Pokémon con «${query}». Prueba con una sugerencia del autocompletado o un número del 1 al ${MAX_POKEMON_ID}.`
      );
    });
};

const setupFilters = () => {
  const filterType = document.getElementById('filter-type');
  const filterGen = document.getElementById('filter-gen');
  const filterCaught = document.getElementById('filter-caught');

  if (filterType) {
    filterType.value = activeFilterType;
    filterType.addEventListener('change', (e) => {
      window.playSound('click');
      activeFilterType = e.target.value;
      currentOffset = 0;
      syncUrlState(currentPokemon?.id, false);
      loadPokemonList();
    });
  }

  if (filterGen) {
    filterGen.value = activeFilterGen;
    filterGen.addEventListener('change', (e) => {
      window.playSound('click');
      activeFilterGen = e.target.value;
      currentOffset = 0;
      syncUrlState(currentPokemon?.id, false);
      loadPokemonList();
    });
  }

  if (filterCaught) {
    filterCaught.checked = filterCaughtOnly;
    filterCaught.addEventListener('change', (e) => {
      window.playSound('click');
      filterCaughtOnly = e.target.checked;
      currentOffset = 0;
      loadPokemonList();
    });
  }
};

// Keyboard navigation (ArrowLeft / ArrowRight when not typing)
window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  const dialog = document.getElementById('cyber-modal');
  if (dialog && dialog.open) return;

  if (e.key === 'ArrowLeft') prevPokemon();
  if (e.key === 'ArrowRight') nextPokemon();
});

// Browser back/forward button support
window.addEventListener('popstate', () => {
  const params = new URLSearchParams(window.location.search);
  const pokeParam = params.get('pokemon') || '1';
  printPokemon(pokeParam, false);
});

window.addEventListener('pokedex:arena-team-change', syncSpecimenActionButtons);
window.addEventListener('pokedex:caught-change', syncSpecimenActionButtons);

window.showCyberModal = (message) => {
  window.openAppDialog('Búsqueda sin resultados', message);
};

const initPokedex = () => {
  const params = new URLSearchParams(window.location.search);
  const initialPokemon = params.get('pokemon') || '1';
  activeFilterType = params.get('type') || 'all';
  activeFilterGen = params.get('gen') || 'all';

  setupFilters();
  printPokemon(initialPokemon, false);
  loadPokemonList();
};

initPokedex();
