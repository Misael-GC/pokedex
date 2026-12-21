const BASE_API = 'https://pokeapi.co/api/v2/';
const pokemon_API = `${BASE_API}pokemon`;

// Teams State
let squadA = []; // Player
let squadB = []; // CPU

let battleState = {
  activeA: 0,
  activeB: 0,
  turn: '',
  isProcessing: false,
  finished: false
};
let isArena3DEnabled = true;

const fetchData = (url) => window.fetchCachedJSON(url);
const formatName = (raw) => window.formatPokemonDisplayName(raw);

const buildSquadMember = (data) => {
  const getStat = (key) => data.stats.find((s) => s.stat.name === key)?.base_stat ?? 50;
  const hpMax = getStat('hp') * 2;
  return {
    id: data.id,
    name: data.name,
    sprite:
      data.sprites.other['official-artwork'].front_default ||
      data.sprites.front_default ||
      './img/pokebola.png',
    types: data.types.map((t) => t.type.name),
    stats: data.stats,
    rawMoves: data.moves,
    moves: [],
    movesLoaded: false,
    hpMax,
    hpCur: hpMax,
    attack: getStat('attack'),
    defense: getStat('defense'),
    spAttack: getStat('special-attack'),
    spDefense: getStat('special-defense'),
    speed: getStat('speed')
  };
};

const setHealthBar = (el, ratio) => {
  if (!el) return;
  const clamped = Math.max(0, Math.min(1, ratio));
  el.style.transform = `scaleX(${clamped})`;
  el.classList.remove('hp-color', 'hp-warning', 'hp-danger');
  if (clamped <= 0.25) el.classList.add('hp-danger');
  else if (clamped <= 0.55) el.classList.add('hp-warning');
  else el.classList.add('hp-color');
};

const showCyberModal = (title, message) => {
  window.playSound('error');
  window.openAppDialog(title, message);
};

const syncPlayerTeamStorage = () => {
  window.saveArenaTeam(squadA);
};

// Add squad member
const addSquadMember = (e, team) => {
  if (e) e.preventDefault();
  const form = document.getElementById(`add-member-${team.toLowerCase()}`);
  const input = form.querySelector('input[name="pokemon"]');
  const submitBtn = form.querySelector('button[type="submit"]');
  const query = window.parsePokemonQuery(input.value);

  if (!query) {
    input.focus();
    return;
  }

  const squad = team === 'A' ? squadA : squadB;
  if (squad.length >= 3) {
    showCyberModal('Equipo completo', 'Cada equipo admite un máximo de 3 Pokémon. Quita uno antes de añadir otro.');
    return;
  }

  if (submitBtn) submitBtn.disabled = true;

  fetchData(`${pokemon_API}/${encodeURIComponent(query)}`)
    .then((data) => {
      window.playSound('click');
      squad.push(buildSquadMember(data));
      input.value = '';
      if (team === 'A') syncPlayerTeamStorage();
      renderSquadPreviews();
      checkStartButton();
    })
    .catch(() => {
      showCyberModal(
        'Pokémon no encontrado',
        `No encontramos «${query}» en PokéAPI. Intenta con una sugerencia del autocompletado o un número del 1 al 1025.`
      );
    })
    .finally(() => {
      if (submitBtn) submitBtn.disabled = false;
      input.focus();
    });
};

const generateRandomTeamFor = (team, buttonId, idleLabel) => {
  const btn = document.getElementById(buttonId);
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Generando…';
  }

  window.playSound('scan');
  const existing = team === 'A' ? squadA : squadB;
  // If user already chose 1 or 2 Pokémon, complete the remaining slots; if 0 or 3, roll a fresh team of 3
  const keepExisting = team === 'A' && existing.length > 0 && existing.length < 3;
  const kept = keepExisting ? existing.slice() : [];
  const needed = 3 - kept.length;

  if (!keepExisting) {
    if (team === 'A') squadA = [];
    else squadB = [];
    renderSquadPreviews();
    checkStartButton();
  }

  const usedIds = new Set(kept.map((p) => p.id));
  const ids = [];
  while (ids.length < needed) {
    const id = Math.floor(Math.random() * 898) + 1;
    if (!usedIds.has(id)) {
      usedIds.add(id);
      ids.push(id);
    }
  }

  Promise.all(ids.map((id) => fetchData(`${pokemon_API}/${id}`)))
    .then((results) => {
      const built = [...kept, ...results.map(buildSquadMember)];
      if (team === 'A') {
        squadA = built;
        syncPlayerTeamStorage();
      } else {
        squadB = built;
      }
      renderSquadPreviews();
      checkStartButton();
    })
    .catch(() => {
      showCyberModal('Error de conexión', 'No se pudo generar el equipo desde PokéAPI. Intenta de nuevo.');
    })
    .finally(() => {
      if (btn) {
        btn.disabled = false;
        btn.textContent = idleLabel;
      }
    });
};

const autoGeneratePlayerTeam = () =>
  generateRandomTeamFor('A', 'btn-auto-player', 'Equipo aleatorio');

const autoGenerateOpponents = () =>
  generateRandomTeamFor('B', 'btn-auto-opponents', 'Generar rival');

const removeSquadMember = (team, index) => {
  window.playSound('click');
  if (team === 'A') {
    squadA.splice(index, 1);
    syncPlayerTeamStorage();
  } else {
    squadB.splice(index, 1);
  }
  renderSquadPreviews();
  checkStartButton();
};

const renderSquadPreviews = () => {
  const listA = document.getElementById('squad-a-list');
  const listB = document.getElementById('squad-b-list');
  const countA = document.getElementById('squad-a-count');
  const countB = document.getElementById('squad-b-count');

  if (countA) countA.textContent = `${squadA.length} / 3`;
  if (countB) countB.textContent = `${squadB.length} / 3`;

  const render = (squad, container, team, teamLabel) => {
    if (!container) return;
    container.innerHTML = '';

    for (let idx = 0; idx < 3; idx++) {
      const poke = squad[idx];
      if (!poke) {
        const emptySlot = document.createElement('div');
        emptySlot.className = 'squad-slot squad-slot--empty';
        emptySlot.textContent = `Espacio ${idx + 1}`;
        container.appendChild(emptySlot);
        continue;
      }

      const displayName = formatName(poke.name);
      const card = document.createElement('div');
      card.className = 'squad-slot';

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'squad-remove-btn';
      removeBtn.setAttribute('aria-label', `Quitar a ${displayName} de ${teamLabel}`);
      removeBtn.innerHTML = `
        <svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12"></path>
        </svg>`;
      removeBtn.addEventListener('click', () => removeSquadMember(team, idx));

      const img = document.createElement('img');
      img.src = poke.sprite;
      img.width = 56;
      img.height = 56;
      img.alt = displayName;

      const idSpan = document.createElement('span');
      idSpan.className = 'catalog-id';
      idSpan.textContent = window.formatCatalogId(poke.id);

      const nameSpan = document.createElement('span');
      nameSpan.className = 'squad-slot-name';
      nameSpan.textContent = displayName;

      card.append(removeBtn, img, idSpan, nameSpan);
      container.appendChild(card);
    }
  };

  render(squadA, listA, 'A', 'tu equipo');
  render(squadB, listB, 'B', 'equipo rival');
};

const checkStartButton = () => {
  const startBtn = document.getElementById('start-arena-btn');
  const hint = document.getElementById('selection-hint');
  const ready = squadA.length === 3 && squadB.length === 3;
  if (startBtn) startBtn.disabled = !ready;
  if (hint) {
    hint.textContent = ready
      ? 'Equipos listos. Pulsa «Iniciar combate 3v3» para comenzar.'
      : `Faltan ${3 - squadA.length} en tu equipo y ${3 - squadB.length} en el rival.`;
  }
};

// Hydrate Team A from Pokédex bridge (localStorage)
const hydrateSavedPlayerTeam = () => {
  const saved = window.getSavedArenaTeam();
  if (!saved || saved.length === 0) {
    renderSquadPreviews();
    checkStartButton();
    return;
  }

  Promise.all(saved.map((item) => fetchData(`${pokemon_API}/${item.id}`).catch(() => null))).then(
    (results) => {
      squadA = results.filter(Boolean).map(buildSquadMember);
      renderSquadPreviews();
      checkStartButton();
    }
  );
};

// ==========================================================================
// ARENA COMBAT ENGINE (REAL 18x18 TYPES, PHYSICAL/SPECIAL, TACTICAL SWITCH)
// ==========================================================================

const getActiveFighter = (team) =>
  team === 'A' ? squadA[battleState.activeA] : squadB[battleState.activeB];

const ensureMovesLoaded = (member) => {
  if (!member || member.movesLoaded) return Promise.resolve(member);

  // Pick up to 4 moves preferring ones with real power so battles are lively
  const sample = member.rawMoves.slice(0, 10);
  return Promise.all(sample.map((m) => fetchData(m.move.url).catch(() => null))).then((details) => {
    const valid = details.filter(Boolean);
    const attacking = valid.filter((m) => m.power && m.power > 0);
    const chosen = (attacking.length >= 4 ? attacking : valid).slice(0, 4);

    member.moves = chosen.map((m) => ({
      name: m.names?.find((n) => n.language.name === 'es')?.name || m.name.replace(/-/g, ' '),
      type: m.type.name,
      power: m.power || 40,
      damageClass: m.damage_class?.name === 'special' ? 'special' : 'physical'
    }));

    if (member.moves.length === 0) {
      member.moves = [{ name: 'Placaje', type: 'normal', power: 40, damageClass: 'physical' }];
    }
    member.movesLoaded = true;
    return member;
  });
};

const initializeArenaFight = () => {
  if (squadA.length < 3 || squadB.length < 3) return;
  window.playSound('scan');

  // Reset full HP for fresh battle
  squadA.forEach((m) => { m.hpCur = m.hpMax; });
  squadB.forEach((m) => { m.hpCur = m.hpMax; });

  const selectionEl = document.getElementById('selection-phase');
  const battleEl = document.getElementById('battle-phase');
  if (selectionEl) selectionEl.hidden = true;
  if (battleEl) battleEl.hidden = false;

  battleState.activeA = 0;
  battleState.activeB = 0;
  battleState.isProcessing = true;
  battleState.finished = false;

  const log = document.getElementById('arena-log');
  if (log) log.innerHTML = '<p class="log-entry system-msg">Iniciando combate 3v3…</p>';

  renderReservePills();
  mountArenaStadiumIfEnabled();

  syncActiveFightersUI()
    .then(() => {
      battleState.isProcessing = false;
      const fighterA = getActiveFighter('A');
      const fighterB = getActiveFighter('B');
      battleState.turn = fighterA.speed >= fighterB.speed ? 'player' : 'cpu';

      if (battleState.turn === 'player') {
        appendArenaLog(`${formatName(fighterA.name)} es más rápido y toma el primer turno.`, true);
        renderPlayerAttackControls();
      } else {
        appendArenaLog(`${formatName(fighterB.name)} es más rápido y toma la iniciativa.`, true);
        triggerCPUTurn();
      }
    })
    .catch(() => {
      showCyberModal('Error al preparar el combate', 'No se pudieron cargar los movimientos desde PokéAPI.');
      resetArenaToSelection();
    });
};

const renderReservePills = () => {
  const reserveA = document.getElementById('reserve-a-pills');
  const reserveB = document.getElementById('reserve-b-pills');

  const renderChips = (squad, activeIdx, container) => {
    if (!container) return;
    container.innerHTML = '';

    squad.forEach((poke, idx) => {
      const chip = document.createElement('span');
      const displayName = formatName(poke.name);
      const isFainted = poke.hpCur <= 0;

      if (isFainted) {
        chip.className = 'reserve-chip reserve-chip--fainted';
        chip.setAttribute('aria-label', `${displayName}: debilitado`);
        chip.innerHTML = `<span aria-hidden="true">×</span>${displayName}`;
      } else if (idx === activeIdx) {
        chip.className = 'reserve-chip reserve-chip--active';
        chip.setAttribute('aria-label', `${displayName}: en combate (${poke.hpCur} de ${poke.hpMax} PS)`);
        chip.innerHTML = `<span aria-hidden="true">●</span>${displayName}`;
      } else {
        chip.className = 'reserve-chip';
        chip.setAttribute('aria-label', `${displayName}: en reserva (${poke.hpCur} de ${poke.hpMax} PS)`);
        chip.innerHTML = `<span aria-hidden="true">○</span>${displayName}`;
      }

      container.appendChild(chip);
    });
  };

  renderChips(squadA, battleState.activeA, reserveA);
  renderChips(squadB, battleState.activeB, reserveB);
};

const mountArenaStadiumIfEnabled = async () => {
  const board = document.getElementById('battle-phase');
  const panel = document.getElementById('arena-stadium-panel');
  const host = document.getElementById('arena-3d-host');
  const btn = document.getElementById('btn-arena-3d-toggle');
  const memberA = getActiveFighter('A');
  const memberB = getActiveFighter('B');

  if (!board || !panel || !host || !window.Pokedex3D || !memberA || !memberB) return;

  if (!isArena3DEnabled || !window.Pokedex3D.isWebGLAvailable()) {
    board.classList.remove('is-3d-active');
    host.hidden = true;
    window.Pokedex3D.hideArena();
    if (btn) {
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = 'Activar estadio 3D';
    }
    return;
  }

  host.hidden = false;
  try {
    const ok = await window.Pokedex3D.showArena(host, memberA.sprite, memberB.sprite);
    if (ok) {
      board.classList.add('is-3d-active');
      if (btn) {
        btn.setAttribute('aria-pressed', 'true');
        btn.textContent = 'Cambiar a vista 2D';
      }
    } else {
      board.classList.remove('is-3d-active');
      host.hidden = true;
    }
  } catch {
    board.classList.remove('is-3d-active');
    host.hidden = true;
  }
};

const toggleArena3DMode = () => {
  window.playSound('click');
  isArena3DEnabled = !isArena3DEnabled;
  mountArenaStadiumIfEnabled();
};

const syncActiveFightersUI = (skip3DSpriteSync = false) => {
  const memberA = getActiveFighter('A');
  const memberB = getActiveFighter('B');
  if (!memberA || !memberB) return Promise.resolve();

  const nameA = formatName(memberA.name);
  const nameB = formatName(memberB.name);

  const imgA = document.getElementById('fighter-a-img');
  imgA.src = memberA.sprite;
  imgA.alt = nameA;
  document.getElementById('fighter-a-name').textContent = `${window.formatCatalogId(memberA.id)} ${nameA}`;
  updateHPBar('A');

  const imgB = document.getElementById('fighter-b-img');
  imgB.src = memberB.sprite;
  imgB.alt = nameB;
  document.getElementById('fighter-b-name').textContent = `${window.formatCatalogId(memberB.id)} ${nameB}`;
  updateHPBar('B');

  renderReservePills();
  if (!skip3DSpriteSync && isArena3DEnabled && window.Pokedex3D) {
    window.Pokedex3D.updateArenaFighters(memberA.sprite, memberB.sprite);
  }
  return Promise.all([ensureMovesLoaded(memberA), ensureMovesLoaded(memberB)]);
};

const updateHPBar = (team) => {
  const poke = getActiveFighter(team);
  const hpBar = document.getElementById(`fighter-${team.toLowerCase()}-hp`);
  const hpText = document.getElementById(`fighter-${team.toLowerCase()}-hp-text`);

  if (poke && hpBar && hpText) {
    setHealthBar(hpBar, poke.hpCur / poke.hpMax);
    hpText.textContent = `${poke.hpCur} / ${poke.hpMax} PS`;
  }
};

const renderTacticalSwitchBar = (show) => {
  const bar = document.getElementById('arena-switch-bar');
  const container = document.getElementById('arena-switch-buttons');
  if (!bar || !container) return;

  if (!show || battleState.finished) {
    bar.hidden = true;
    container.innerHTML = '';
    return;
  }

  const aliveBench = squadA
    .map((member, idx) => ({ member, idx }))
    .filter(({ member, idx }) => idx !== battleState.activeA && member.hpCur > 0);

  if (aliveBench.length === 0) {
    bar.hidden = true;
    container.innerHTML = '';
    return;
  }

  bar.hidden = false;
  container.innerHTML = '';
  aliveBench.forEach(({ member, idx }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = `Cambiar a ${formatName(member.name)} (${member.hpCur}/${member.hpMax} PS)`;
    btn.addEventListener('click', () => switchPlayerPokemon(idx));
    container.appendChild(btn);
  });
};

const switchPlayerPokemon = (targetIdx) => {
  if (battleState.isProcessing || battleState.turn !== 'player' || battleState.finished) return;
  const target = squadA[targetIdx];
  if (!target || target.hpCur <= 0 || targetIdx === battleState.activeA) return;

  battleState.isProcessing = true;
  renderTacticalSwitchBar(false);
  window.playSound('scan');

  const prevName = formatName(getActiveFighter('A').name);
  battleState.activeA = targetIdx;
  appendArenaLog(`Retiras a ${prevName} y envías a ${formatName(target.name)}.`, true);

  if (isArena3DEnabled && window.Pokedex3D) {
    window.Pokedex3D.triggerArenaSwitch('A', target.sprite);
  }
  syncActiveFightersUI(true).then(() => {
    setTimeout(() => {
      battleState.isProcessing = false;
      battleState.turn = 'cpu';
      triggerCPUTurn();
    }, 650);
  });
};

const renderPlayerAttackControls = () => {
  const container = document.getElementById('arena-actions');
  const title = document.getElementById('action-panel-title');
  const fighterA = getActiveFighter('A');
  if (!container || !fighterA) return;

  if (title) title.textContent = `Turno de ${formatName(fighterA.name)}`;
  container.innerHTML = '';

  fighterA.moves.forEach((move) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'move-btn';
    const typeLabel = window.POKEDEX_TYPES_ES[move.type]?.label || move.type;
    const classLabel = move.damageClass === 'special' ? 'Esp.' : 'Fís.';
    btn.innerHTML = `
      <span class="move-btn-info">
        <span>${move.name}</span>
        <span class="move-btn-sub">${typeLabel} (${classLabel})</span>
      </span>
      <span class="move-btn-meta">${move.power}</span>
    `;
    btn.addEventListener('click', () => {
      if (battleState.isProcessing || battleState.turn !== 'player' || battleState.finished) return;
      executeAttack('player', move);
    });
    container.appendChild(btn);
  });

  renderTacticalSwitchBar(true);
};

const executeAttack = (attackerSide, move) => {
  battleState.isProcessing = true;
  renderTacticalSwitchBar(false);

  const isPlayerAttacking = attackerSide === 'player';
  const attacker = getActiveFighter(isPlayerAttacking ? 'A' : 'B');
  const defender = getActiveFighter(isPlayerAttacking ? 'B' : 'A');
  const defenderTeam = isPlayerAttacking ? 'B' : 'A';

  window.playSound('click');

  const mult = window.getTypeMultiplier(move.type, defender.types);
  if (isArena3DEnabled && window.Pokedex3D) {
    window.Pokedex3D.triggerArenaAttack(attackerSide, move.type, mult);
  }

  if (mult === 0) {
    appendArenaLog(
      `${formatName(attacker.name)} usó ${move.name}, pero no afecta a ${formatName(defender.name)} (inmune).`
    );
  } else {
    const atkStat = move.damageClass === 'special' ? attacker.spAttack : attacker.attack;
    const defStat = Math.max(25, move.damageClass === 'special' ? defender.spDefense : defender.defense);
    const stab = attacker.types.includes(move.type) ? 1.25 : 1.0;
    const isCritical = Math.random() > 0.88;
    const critMult = isCritical ? 1.5 : 1.0;

    const raw = ((move.power * (atkStat / defStat)) / 3.4 + 6) * stab * mult * critMult;
    const variance = 0.9 + Math.random() * 0.2;
    const damage = Math.max(1, Math.round(raw * variance));

    defender.hpCur = Math.max(0, defender.hpCur - damage);
    updateHPBar(defenderTeam);
    renderReservePills();

    const notes = [];
    if (mult >= 2) notes.push(`súper efectivo ${window.formatMultiplier(mult)}`);
    else if (mult < 1) notes.push(`poco eficaz ${window.formatMultiplier(mult)}`);
    if (isCritical) notes.push('crítico');
    const noteSuffix = notes.length > 0 ? ` (${notes.join(', ')})` : '';

    appendArenaLog(
      `${formatName(attacker.name)} usó ${move.name} e infligió ${damage} PS${noteSuffix}.`
    );
  }

  if (defender.hpCur <= 0) {
    window.playSound('faint');
    if (isArena3DEnabled && window.Pokedex3D) {
      window.Pokedex3D.triggerArenaFaint(defenderTeam);
    }
    appendArenaLog(`${formatName(defender.name)} se debilitó.`, true);
    setTimeout(() => handleSquadRelevo(defenderTeam), 850);
    return;
  }

  setTimeout(() => {
    battleState.isProcessing = false;
    if (isPlayerAttacking) {
      battleState.turn = 'cpu';
      triggerCPUTurn();
    } else {
      battleState.turn = 'player';
      renderPlayerAttackControls();
    }
  }, 750);
};

const triggerCPUTurn = () => {
  const container = document.getElementById('arena-actions');
  const title = document.getElementById('action-panel-title');
  renderTacticalSwitchBar(false);
  if (container) {
    container.innerHTML = '<p class="arena-turn-status">El rival está eligiendo movimiento…</p>';
  }
  if (title) title.textContent = 'Turno del rival';

  setTimeout(() => {
    const fighterA = getActiveFighter('A');
    const fighterB = getActiveFighter('B');
    if (
      battleState.finished ||
      battleState.isProcessing ||
      !fighterA ||
      !fighterB ||
      fighterA.hpCur <= 0 ||
      fighterB.hpCur <= 0
    ) {
      return;
    }

    const moves = fighterB.moves;
    if (!moves || moves.length === 0) return;
    // Slight CPU preference for moves that are not 0x immune
    const usable = moves.filter((m) => window.getTypeMultiplier(m.type, fighterA.types) > 0);
    const pool = usable.length > 0 ? usable : moves;
    const chosenMove = pool[Math.floor(Math.random() * pool.length)];
    executeAttack('cpu', chosenMove);
  }, 850);
};

const handleSquadRelevo = (team) => {
  const squad = team === 'A' ? squadA : squadB;
  const nextAliveIdx = squad.findIndex((m) => m.hpCur > 0);

  if (nextAliveIdx === -1) {
    renderReservePills();
    endBattleSimulation(team === 'B');
    return;
  }

  if (team === 'A') {
    battleState.activeA = nextAliveIdx;
    appendArenaLog(`Entra ${formatName(squadA[nextAliveIdx].name)} a tu lado del campo.`, true);
    if (isArena3DEnabled && window.Pokedex3D) {
      window.Pokedex3D.triggerArenaSwitch('A', squadA[nextAliveIdx].sprite);
    }
    syncActiveFightersUI(true).then(() => {
      battleState.isProcessing = false;
      battleState.turn = 'player';
      renderPlayerAttackControls();
    });
  } else {
    battleState.activeB = nextAliveIdx;
    appendArenaLog(`El rival envía a ${formatName(squadB[nextAliveIdx].name)}.`, true);
    if (isArena3DEnabled && window.Pokedex3D) {
      window.Pokedex3D.triggerArenaSwitch('B', squadB[nextAliveIdx].sprite);
    }
    syncActiveFightersUI(true).then(() => {
      battleState.isProcessing = false;
      battleState.turn = 'player';
      renderPlayerAttackControls();
    });
  }
};

const endBattleSimulation = (playerWon) => {
  battleState.isProcessing = true;
  battleState.finished = true;
  renderTacticalSwitchBar(false);

  if (playerWon) {
    window.playSound('win');
    window.openAppDialog('Victoria en la arena', 'Derrotaste a los 3 Pokémon del equipo rival.');
    appendArenaLog('Combate terminado: victoria de tu equipo.', true);
  } else {
    window.playSound('error');
    window.openAppDialog('Derrota en la arena', 'Tus 3 Pokémon se debilitaron. Puedes ajustar tu equipo e intentar de nuevo.');
    appendArenaLog('Combate terminado: victoria del rival.', true);
  }

  const container = document.getElementById('arena-actions');
  const title = document.getElementById('action-panel-title');
  if (title) title.textContent = 'Resultado final';
  if (container) {
    container.innerHTML = `
      <button type="button" class="btn btn-primary btn-full" onclick="resetArenaToSelection()">
        Armar un nuevo combate
      </button>`;
  }
};

const resetArenaToSelection = () => {
  window.playSound('click');
  battleState.finished = true;
  if (window.Pokedex3D) window.Pokedex3D.hideArena();
  renderTacticalSwitchBar(false);
  const selectionEl = document.getElementById('selection-phase');
  const battleEl = document.getElementById('battle-phase');
  if (battleEl) battleEl.hidden = true;
  if (selectionEl) selectionEl.hidden = false;

  // Keep player's team intact so they can tweak it easily, reset HP
  squadA.forEach((m) => { m.hpCur = m.hpMax; });
  squadB.forEach((m) => { m.hpCur = m.hpMax; });
  renderSquadPreviews();
  checkStartButton();
};

const appendArenaLog = (msg, isSystem = false) => {
  const log = document.getElementById('arena-log');
  if (!log) return;
  const entry = document.createElement('p');
  entry.className = isSystem ? 'log-entry system-msg' : 'log-entry';
  entry.textContent = msg;
  log.appendChild(entry);
  log.scrollTop = log.scrollHeight;
};

// Bootstrap with any team sent from Pokédex
hydrateSavedPlayerTeam();
