/* ==========================================================================
   SHARED UI HELPERS — Theme, Grid Mode, Dialog, Cache, Autocomplete, Stores, PWA
   ========================================================================== */

const API_CACHE = new Map();
const MAX_SPECIES = 1025;
const SPECIES_INDEX_KEY = 'pokedex-species-index-v1';
const CAUGHT_STORAGE_KEY = 'pokedex-caught-v1';
const ARENA_TEAM_STORAGE_KEY = 'pokedex-arena-team-v1';

window.fetchCachedJSON = (url) => {
  if (API_CACHE.has(url)) {
    return Promise.resolve(API_CACHE.get(url));
  }
  return fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((data) => {
      API_CACHE.set(url, data);
      return data;
    });
};

// Localization maps for Spanish consistency
window.POKEDEX_TYPES_ES = {
  normal: { label: 'Normal', glyph: '●' },
  fire: { label: 'Fuego', glyph: '▲' },
  water: { label: 'Agua', glyph: '◆' },
  electric: { label: 'Eléctrico', glyph: '⚡' },
  grass: { label: 'Planta', glyph: '❖' },
  ice: { label: 'Hielo', glyph: '❄' },
  fighting: { label: 'Lucha', glyph: '■' },
  poison: { label: 'Veneno', glyph: '◈' },
  ground: { label: 'Tierra', glyph: '▼' },
  flying: { label: 'Volador', glyph: '△' },
  psychic: { label: 'Psíquico', glyph: '◎' },
  bug: { label: 'Bicho', glyph: '⬡' },
  rock: { label: 'Roca', glyph: '⬢' },
  ghost: { label: 'Fantasma', glyph: '◐' },
  dragon: { label: 'Dragón', glyph: '✦' },
  dark: { label: 'Siniestro', glyph: '☾' },
  steel: { label: 'Acero', glyph: '◫' },
  fairy: { label: 'Hada', glyph: '✧' }
};

// Complete 18x18 Pokémon attacking type effectiveness matrix
window.POKEDEX_TYPE_CHART = {
  normal:   { double: [], half: ['rock', 'steel'], zero: ['ghost'] },
  fire:     { double: ['grass', 'ice', 'bug', 'steel'], half: ['fire', 'water', 'rock', 'dragon'], zero: [] },
  water:    { double: ['fire', 'ground', 'rock'], half: ['water', 'grass', 'dragon'], zero: [] },
  electric: { double: ['water', 'flying'], half: ['electric', 'grass', 'dragon'], zero: ['ground'] },
  grass:    { double: ['water', 'ground', 'rock'], half: ['fire', 'grass', 'poison', 'flying', 'bug', 'dragon', 'steel'], zero: [] },
  ice:      { double: ['grass', 'ground', 'flying', 'dragon'], half: ['fire', 'water', 'ice', 'steel'], zero: [] },
  fighting: { double: ['normal', 'ice', 'rock', 'dark', 'steel'], half: ['poison', 'flying', 'psychic', 'bug', 'fairy'], zero: ['ghost'] },
  poison:   { double: ['grass', 'fairy'], half: ['poison', 'ground', 'rock', 'ghost'], zero: ['steel'] },
  ground:   { double: ['fire', 'electric', 'poison', 'rock', 'steel'], half: ['grass', 'bug'], zero: ['flying'] },
  flying:   { double: ['grass', 'fighting', 'bug'], half: ['electric', 'rock', 'steel'], zero: [] },
  psychic:  { double: ['fighting', 'poison'], half: ['psychic', 'steel'], zero: ['dark'] },
  bug:      { double: ['grass', 'psychic', 'dark'], half: ['fire', 'fighting', 'poison', 'flying', 'ghost', 'steel', 'fairy'], zero: [] },
  rock:     { double: ['fire', 'ice', 'flying', 'bug'], half: ['fighting', 'ground', 'steel'], zero: [] },
  ghost:    { double: ['psychic', 'ghost'], half: ['dark'], zero: ['normal'] },
  dragon:   { double: ['dragon'], half: ['steel'], zero: ['fairy'] },
  dark:     { double: ['psychic', 'ghost'], half: ['fighting', 'dark', 'fairy'], zero: [] },
  steel:    { double: ['ice', 'rock', 'fairy'], half: ['fire', 'water', 'electric', 'steel'], zero: [] },
  fairy:    { double: ['fighting', 'dragon', 'dark'], half: ['fire', 'poison', 'steel'], zero: [] }
};

window.getTypeMultiplier = (moveType, defenderTypes) => {
  const row = window.POKEDEX_TYPE_CHART[moveType];
  if (!row || !Array.isArray(defenderTypes)) return 1;
  let mult = 1;
  for (const defType of defenderTypes) {
    if (row.zero.includes(defType)) return 0;
    if (row.double.includes(defType)) mult *= 2;
    else if (row.half.includes(defType)) mult *= 0.5;
  }
  return mult;
};

window.POKEDEX_HABITATS_ES = {
  cave: 'Cueva',
  forest: 'Bosque',
  grassland: 'Pradera',
  mountain: 'Montaña',
  rare: 'Poco común',
  'rough-terrain': 'Terreno escarpado',
  sea: 'Mar',
  urban: 'Urbano',
  'waters-edge': 'Orilla de agua'
};

window.POKEDEX_METHODS_ES = {
  'level-up': 'Nivel',
  machine: 'MT / MO',
  egg: 'Huevo',
  tutor: 'Tutor',
  'stadium-surfing-pikachu': 'Especial',
  'light-ball-egg': 'Huevo especial',
  'colosseum-purification': 'Purificación',
  'xd-shadow': 'Oscuro',
  'xd-purification': 'Purificación',
  'form-change': 'Cambio de forma'
};

window.formatCatalogId = (id) => `#${String(id).padStart(3, '0')}`;

window.formatPokemonDisplayName = (raw) =>
  String(raw || '')
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

window.parsePokemonQuery = (raw) => {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (!cleaned) return '';
  // Accept formats from datalist like "#025 Pikachu" or "025 - pikachu" or "pikachu"
  const hashMatch = cleaned.match(/^#?0*(\d+)\b/);
  if (hashMatch) return hashMatch[1];
  const token = cleaned.split(/\s+/)[0].replace(/^#/, '');
  return token;
};

window.formatTypeBadgeHTML = (typeKey, multiplierText = '') => {
  const info = window.POKEDEX_TYPES_ES[typeKey] || { label: typeKey, glyph: '●' };
  const multPart = multiplierText
    ? `<span class="mult-label">${multiplierText}</span>`
    : '';
  return `<span class="type-badge ${typeKey}"><span aria-hidden="true">${info.glyph}</span>${info.label}${multPart}</span>`;
};

window.formatMultiplier = (mult) => {
  if (mult === 0.25) return '¼×';
  if (mult === 0.5) return '½×';
  return `${mult}×`;
};

// ==========================================================================
// CAUGHT POKÉMON STORE (localStorage)
// ==========================================================================

window.getCaughtIds = () => {
  try {
    const raw = localStorage.getItem(CAUGHT_STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.map(Number).filter((n) => n >= 1 && n <= MAX_SPECIES) : [];
  } catch {
    return [];
  }
};

window.isPokemonCaught = (id) => window.getCaughtIds().includes(Number(id));

window.togglePokemonCaught = (id) => {
  const numId = Number(id);
  const current = new Set(window.getCaughtIds());
  let caught;
  if (current.has(numId)) {
    current.delete(numId);
    caught = false;
  } else {
    current.add(numId);
    caught = true;
  }
  const sorted = Array.from(current).sort((a, b) => a - b);
  try {
    localStorage.setItem(CAUGHT_STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent('pokedex:caught-change', { detail: { id: numId, caught, count: sorted.length } }));
  syncHeaderCounters();
  return caught;
};

// ==========================================================================
// ARENA 3V3 TEAM BRIDGE STORE (localStorage)
// ==========================================================================

window.getSavedArenaTeam = () => {
  try {
    const raw = localStorage.getItem(ARENA_TEAM_STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(0, 3) : [];
  } catch {
    return [];
  }
};

window.saveArenaTeam = (teamList) => {
  const compact = teamList.slice(0, 3).map((p) => ({ id: Number(p.id), name: String(p.name) }));
  try {
    localStorage.setItem(ARENA_TEAM_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent('pokedex:arena-team-change', { detail: { list: compact } }));
  syncHeaderCounters();
  return compact;
};

window.isInSavedArenaTeam = (id) =>
  window.getSavedArenaTeam().some((p) => Number(p.id) === Number(id));

window.toggleSavedArenaMember = (pokemon) => {
  const list = window.getSavedArenaTeam();
  const idx = list.findIndex((p) => Number(p.id) === Number(pokemon.id));
  if (idx >= 0) {
    list.splice(idx, 1);
    window.saveArenaTeam(list);
    return { status: 'removed', list };
  }
  if (list.length >= 3) {
    return { status: 'full', list };
  }
  list.push({ id: Number(pokemon.id), name: String(pokemon.name) });
  window.saveArenaTeam(list);
  return { status: 'added', list };
};

const syncHeaderCounters = () => {
  const caughtEl = document.getElementById('brand-caught-summary');
  if (caughtEl) {
    const count = window.getCaughtIds().length;
    caughtEl.textContent =
      count > 0
        ? `Guía de campo (${count} / ${MAX_SPECIES} capturados)`
        : `Guía de campo (${MAX_SPECIES} especies)`;
  }

  const arenaLink = document.getElementById('nav-arena-link');
  if (arenaLink) {
    const teamCount = window.getSavedArenaTeam().length;
    arenaLink.textContent = teamCount > 0 ? `Arena 3v3 (${teamCount})` : 'Arena 3v3';
  }
};

// ==========================================================================
// NATIVE <datalist> AUTOCOMPLETE (1025 SPECIES CACHED IN SESSION)
// ==========================================================================

const renderDatalistOptions = (speciesList) => {
  const datalist = document.getElementById('pokemon-datalist');
  if (!datalist || !Array.isArray(speciesList)) return;
  const fragment = document.createDocumentFragment();
  speciesList.forEach((entry) => {
    const opt = document.createElement('option');
    opt.value = entry.name;
    opt.label = `${window.formatCatalogId(entry.id)} ${window.formatPokemonDisplayName(entry.name)}`;
    fragment.appendChild(opt);
  });
  datalist.innerHTML = '';
  datalist.appendChild(fragment);
};

const setupPokemonAutocomplete = () => {
  const datalist = document.getElementById('pokemon-datalist');
  if (!datalist) return;

  try {
    const cached = sessionStorage.getItem(SPECIES_INDEX_KEY);
    if (cached) {
      renderDatalistOptions(JSON.parse(cached));
      return;
    }
  } catch {
    // proceed to fetch
  }

  window
    .fetchCachedJSON(`https://pokeapi.co/api/v2/pokemon?limit=${MAX_SPECIES}&offset=0`)
    .then((data) => {
      const list = data.results.map((item, idx) => ({
        id: idx + 1,
        name: item.name
      }));
      try {
        sessionStorage.setItem(SPECIES_INDEX_KEY, JSON.stringify(list));
      } catch {
        // ignore quota errors
      }
      renderDatalistOptions(list);
    })
    .catch(() => {
      // Autocomplete is progressive enhancement; fail quietly offline
    });
};

// ==========================================================================
// SHARED LAZY WEB AUDIO SYNTHESIZER
// ==========================================================================

let sharedAudioCtx = null;

window.playSound = (type) => {
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!sharedAudioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }

    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);

    const now = sharedAudioCtx.currentTime;
    if (type === 'click') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.05);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (type === 'scan') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.12);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'error') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(130, now + 0.14);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === 'faint') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.linearRampToValueAtTime(90, now + 0.28);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (type === 'win') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.09);
      osc.frequency.setValueAtTime(783.99, now + 0.18);
      osc.frequency.setValueAtTime(1046.5, now + 0.27);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.start(now);
      osc.stop(now + 0.42);
    }
  } catch {
    // Ignore when autoplay policy blocks audio before user gesture
  }
};

// ==========================================================================
// MODERN DARK-MODE TOGGLE (SYSTEM DEFAULT + 2-STATE OPPOSITE OVERRIDE)
// ==========================================================================

const getSystemScheme = () =>
  window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

const getStoredScheme = () => {
  try {
    const val = localStorage.getItem('color-scheme');
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
};

const getEffectiveScheme = () => getStoredScheme() ?? getSystemScheme();

const SUN_SVG =
  '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>';
const MOON_SVG =
  '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>';

const syncThemeUI = () => {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const stored = getStoredScheme();
  if (meta) {
    meta.content = stored ?? 'light dark';
  }

  const effective = getEffectiveScheme();
  const btn = document.getElementById('theme-toggle');
  const icon = document.getElementById('theme-icon');
  if (btn && icon) {
    const nextLabel = effective === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
    btn.setAttribute('aria-label', nextLabel);
    btn.setAttribute('title', nextLabel);
    icon.innerHTML = effective === 'dark' ? SUN_SVG : MOON_SVG;
  }
};

const setupThemeToggle = () => {
  const btn = document.getElementById('theme-toggle');
  syncThemeUI();

  if (btn) {
    btn.addEventListener('click', () => {
      const current = getEffectiveScheme();
      const target = current === 'dark' ? 'light' : 'dark';
      const system = getSystemScheme();
      try {
        if (target === system) {
          localStorage.removeItem('color-scheme');
        } else {
          localStorage.setItem('color-scheme', target);
        }
      } catch {
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) meta.content = target;
      }
      syncThemeUI();
    });
  }

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeUI);
  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme') syncThemeUI();
    if (e.key === CAUGHT_STORAGE_KEY || e.key === ARENA_TEAM_STORAGE_KEY) syncHeaderCounters();
  });
};

// Technical field-guide grid toggle (non-flickering)
const setupHUDToggle = () => {
  const btn = document.getElementById('hud-toggle');
  if (!btn) return;

  const applyState = (active) => {
    document.body.classList.toggle('hud-active', active);
    btn.setAttribute('aria-pressed', String(active));
    const label = active ? 'Desactivar cuadrícula de campo' : 'Activar cuadrícula de campo';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
  };

  let stored = false;
  try {
    stored = localStorage.getItem('pokedex-grid') === 'active';
  } catch {
    stored = false;
  }
  applyState(stored);

  btn.addEventListener('click', () => {
    const next = !document.body.classList.contains('hud-active');
    applyState(next);
    try {
      localStorage.setItem('pokedex-grid', next ? 'active' : 'inactive');
    } catch {
      // ignore
    }
  });
};

// Offline status banner & Service Worker registration
const setupOfflineAndPWA = () => {
  const updateOnlineBanner = () => {
    let banner = document.getElementById('offline-banner');
    if (navigator.onLine) {
      if (banner) banner.hidden = true;
      return;
    }
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'offline-banner';
      banner.className = 'offline-banner';
      banner.setAttribute('role', 'status');
      banner.setAttribute('aria-live', 'polite');
      banner.textContent = 'Sin conexión a internet. Mostrando únicamente los Pokémon guardados en caché.';
      const shell = document.querySelector('.app-shell');
      if (shell) shell.prepend(banner);
    }
    banner.hidden = false;
  };

  window.addEventListener('online', updateOnlineBanner);
  window.addEventListener('offline', updateOnlineBanner);
  updateOnlineBanner();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore registration failure on unsupported local environments
    });
  }
};

// Native <dialog> modal helpers + Safari closedby="any" fallback
const setupDialogLightDismissFallback = () => {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  }
};

window.openAppDialog = (title, message) => {
  const dialog = document.getElementById('cyber-modal');
  const titleEl = document.getElementById('cyber-modal-title');
  const msgEl = document.getElementById('modal-message-cyber');
  if (!dialog || !msgEl) return;

  if (titleEl && title) titleEl.textContent = title;
  msgEl.textContent = message;

  if (!dialog.open) {
    dialog.showModal();
  }
};

window.closeCyberModal = () => {
  const dialog = document.getElementById('cyber-modal');
  if (dialog && dialog.open) {
    dialog.close();
  }
};

window.addEventListener('DOMContentLoaded', () => {
  setupThemeToggle();
  setupHUDToggle();
  setupDialogLightDismissFallback();
  setupPokemonAutocomplete();
  syncHeaderCounters();
  setupOfflineAndPWA();
});
