/*
 * B-Chess V2 · Perfil e historial (estilo Instagram, 100 % local)
 * Guarda partidas en localStorage['bchess-v2-games'] y datos de perfil en
 * localStorage['bchess-v2-profile']. El futuro mensaje PROFILE P2P usará este modelo.
 */
window.BCHESS_PROFILE = (function () {
  'use strict';

  var GAMES_KEY = 'bchess-v2-games';
  var PROFILE_KEY = 'bchess-v2-profile';
  var MAX_GAMES = 50;

  // Alfiler de favoritos de las tarjetas de partidas (SVG, sin emojis)
  var FAV_STAR_SVG = '<svg viewBox="0 0 24 24" class="fav-star" aria-hidden="true"><path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95z" fill="currentColor" stroke="none"/></svg>';

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // El identificador público es el nombre de usuario (sin @).
  // Permite letras, números, espacios, y símbolos: _ - . ( ) !
  function cleanHandle(raw) {
    var h = String(raw == null ? '' : raw).trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_.()! -]/g, '');
    return h.slice(0, 24);
  }

  function nameFromHandle(handle) {
    var h = cleanHandle(handle);
    return h || 'Jugador';
  }

  // ================= Perfil =================
  function defaultProfile() {
    var name = 'Jugador';
    try {
      var raw = localStorage.getItem('bchess-v2-settings');
      if (raw) {
        var savedName = (JSON.parse(raw).name || 'Jugador');
        // Semilla antigua del desarrollador: no es un nombre elegido por el usuario.
        if (String(savedName).toLowerCase() !== 'elal_chico') name = savedName;
      }
    } catch (e) {}
    var handle = cleanHandle(name) || 'jugador';
    var profile = {
      name: nameFromHandle(handle),
      handle: handle || 'jugador',
      bio: '',
      avatar: null
    };
    // Generar avatar profesional en primera ejecución si no hay avatar
    if (!profile.avatar) {
      try {
        profile.avatar = generateProfessionalAvatar(profile.name, 256);
      } catch (e) {}
    }
    return profile;
  }

  function getProfile() {
    var base = defaultProfile();
    try {
      var raw = localStorage.getItem(PROFILE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        var handle = cleanHandle(p.handle || '');
        if (!handle && p.name) handle = cleanHandle(p.name);
        // Si el único nombre guardado es la semilla antigua, se descarta.
        if (handle && handle.toLowerCase() === 'elal_chico' && !p.bio && !p.avatar) handle = '';
        if (handle) base.handle = handle;
        base.name = nameFromHandle(handle || base.handle);
        base.bio = p.bio || '';
        base.avatar = typeof p.avatar === 'string' ? p.avatar : null;
        base.userId = typeof p.userId === 'string' && p.userId ? p.userId : null;
      }
    } catch (e) {}
    base.name = nameFromHandle(base.handle);
    return base;
  }

  function saveProfile(profile) {
    var handle = cleanHandle(profile.handle || '');
    if (!handle) handle = cleanHandle(profile.name) || 'jugador';
    var stored = {
      handle: handle || 'jugador',
      name: nameFromHandle(handle),
      bio: profile.bio || '',
      avatar: typeof profile.avatar === 'string' ? profile.avatar : null,
      // El ID propio (UUID, mismo formato que el móvil) nunca se pierde al guardar
      userId: profile.userId || (function () { try { var cur = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}'); return cur.userId || null; } catch (e) { return null; } })()
    };
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(stored)); } catch (e) {}
    syncNameToSettings(stored.name);
    return stored;
  }

  function syncNameToSettings(name) {
    // Avisa a la app principal para que actualice su estado en memoria y persista.
    try { window.dispatchEvent(new CustomEvent('bchess:profile-saved', { detail: { name: name } })); } catch (e) {}
  }

  // ================= Registro de usuarios conocidos (IDs propios) =================
  // Cada persona tiene un ID UUID estable (mismo formato que la app móvil:
  // ProfileEntity.id). El nombre es solo para mostrar: dos "Fabian R"
  // distintos conviven porque lo que manda es el ID.
  var USERS_KEY = 'bchess-v2-users';

  function newUserId() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }
  function userKey(name) { return String(name || '').trim().toLowerCase().replace(/\s+/g, ' '); }

  function loadUsers() {
    try {
      var raw = localStorage.getItem(USERS_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.filter(function (u) { return u && u.id; }) : [];
    } catch (e) { return []; }
  }
  function saveUsers(list) {
    try { localStorage.setItem(USERS_KEY, JSON.stringify(list.slice(0, 500))); } catch (e) {}
  }

  // ID propio: se genera una vez y queda en el perfil (y en la copia de seguridad)
  function ensureSelfUserId() {
    var p = getProfile();
    if (p.userId) return p.userId;
    var id = newUserId();
    p.userId = id;
    saveProfile(p);
    registerUser({ id: id, name: p.name, handle: p.handle, source: 'self' });
    return id;
  }

  // Registra/actualiza un usuario. Con id: manda el id. Sin id y mergeByName:
  // reutiliza el registro de ese nombre (para historial). Devuelve el registro.
  function registerUser(entry) {
    if (!entry) return null;
    var list = loadUsers();
    var found = null;
    if (entry.id) {
      for (var i = 0; i < list.length; i++) if (list[i].id === entry.id) { found = list[i]; break; }
    }
    if (!found && entry.mergeByName && entry.name) {
      var k = userKey(entry.name);
      for (var j = 0; j < list.length; j++) if (userKey(list[j].name) === k) { found = list[j]; break; }
    }
    var now = Date.now();
    if (!found) {
      found = {
        id: entry.id || newUserId(),
        name: String(entry.name || 'Jugador').trim() || 'Jugador',
        handle: entry.handle || '',
        games: parseInt(entry.games, 10) || 0,
        source: entry.source || 'local',
        createdAt: now,
        lastSeen: now
      };
      list.push(found);
    } else {
      if (entry.name) found.name = String(entry.name).trim() || found.name;
      if (entry.handle) found.handle = entry.handle;
      if (entry.games) found.games = Math.max(found.games || 0, parseInt(entry.games, 10) || 0);
      found.lastSeen = now;
    }
    saveUsers(list);
    return found;
  }

  function listUsers() {
    var list = loadUsers();
    list.sort(function (a, b) { return (b.lastSeen || 0) - (a.lastSeen || 0); });
    return list;
  }
  function getUserById(id) {
    var list = loadUsers();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function findUserByName(name) {
    var k = userKey(name);
    var list = listUsers();
    for (var i = 0; i < list.length; i++) if (userKey(list[i].name) === k) return list[i];
    return null;
  }
  function shortUserId(id) { return id ? '#' + String(id).replace(/-/g, '').slice(0, 6) : ''; }

  // Siembra el registro con el yo mismo y los rivales del historial guardado
  function seedUsersFromHistory() {
    try {
      var self = ensureSelfUserId();
      var p = getProfile();
      registerUser({ id: self, name: p.name, handle: p.handle, source: 'self' });
    } catch (e) {}
    try {
      var counts = {};
      getGames().forEach(function (g) {
        [g.white, g.black].forEach(function (n) {
          var name = String(n || '').trim();
          if (!name || /stockfish/i.test(name)) return;
          counts[name] = (counts[name] || 0) + 1;
        });
      });
      Object.keys(counts).forEach(function (name) {
        registerUser({ name: name, games: counts[name], source: 'history', mergeByName: true });
      });
    } catch (e) {}
  }

  function exportUsers() { return loadUsers(); }
  // Fusiona usuarios de una copia de seguridad (manda el ID; conserva los locales)
  function importUsers(incoming) {
    if (!Array.isArray(incoming)) return 0;
    var list = loadUsers();
    var added = 0;
    incoming.forEach(function (u) {
      if (!u || !u.id) return;
      var found = null;
      for (var i = 0; i < list.length; i++) if (list[i].id === u.id) { found = list[i]; break; }
      if (!found) { list.push(u); added++; }
      else {
        if (u.name) found.name = u.name;
        found.lastSeen = Math.max(found.lastSeen || 0, u.lastSeen || 0);
        found.games = Math.max(found.games || 0, u.games || 0);
      }
    });
    saveUsers(list);
    return added;
  }

  // Reemplaza el historial guardado (al importar una copia de seguridad)
  function importGames(games) {
    if (!Array.isArray(games)) return false;
    try { localStorage.setItem(GAMES_KEY, JSON.stringify(games.slice(0, MAX_GAMES))); return true; }
    catch (e) { return false; }
  }

  // Generador de avatares profesionales (geométricos, sin emojis)
  var AVATAR_PALETTES = [
    { bg: '#1e3a5f', fg: '#8fd3f4', accent: '#ffd600' }, // azul oceano
    { bg: '#2d1b4e', fg: '#d8a8ff', accent: '#ff6b9d' }, // púrpura real
    { bg: '#1a3c2e', fg: '#7effb5', accent: '#ffcc00' }, // esmeralda
    { bg: '#4a1a2e', fg: '#ff8fa3', accent: '#ffe066' }, // granate
    { bg: '#2c3e1a', fg: '#b8e57a', accent: '#ff9944' }, // oliva
    { bg: '#3d2a0e', fg: '#ffcc80', accent: '#80d8ff' }, // ámbar
    { bg: '#0d1b2a', fg: '#90caf9', accent: '#ffab91' }, // medianoche
    { bg: '#311b92', fg: '#b39ddb', accent: '#ff8a65' }, // índigo
  ];

  function generateProfessionalAvatar(name, size) {
    size = size || 128;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    var palette = AVATAR_PALETTES[Math.floor(Math.random() * AVATAR_PALETTES.length)];
    var initial = avatarInitial(name);

    // Fondo con gradiente radial sutil
    var grad = ctx.createRadialGradient(size/2, size/2, 0, size/2, size/2, size);
    grad.addColorStop(0, palette.bg);
    grad.addColorStop(1, shadeColor(palette.bg, -20));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Patrones geométricos sutiles
    ctx.strokeStyle = hexToRgba(palette.fg, 0.08);
    ctx.lineWidth = 1;
    var step = size / 8;
    for (var i = 0; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * step);
      ctx.lineTo(size, i * step);
      ctx.stroke();
    }

    // Círculos decorativos
    ctx.fillStyle = hexToRgba(palette.accent, 0.15);
    for (var c = 0; c < 3; c++) {
      var x = Math.random() * size * 0.8 + size * 0.1;
      var y = Math.random() * size * 0.8 + size * 0.1;
      var r = Math.random() * (size * 0.15) + size * 0.05;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Inicial centrada con estilo profesional
    ctx.font = 'bold ' + Math.floor(size * 0.45) + 'px "Inter", "Segoe UI", system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Sombra sutil
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = size * 0.04;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = size * 0.02;
    ctx.fillStyle = palette.fg;
    ctx.fillText(initial, size/2, size/2);
    ctx.shadowColor = 'transparent';

    // Anillo exterior sutil
    ctx.strokeStyle = hexToRgba(palette.accent, 0.4);
    ctx.lineWidth = size * 0.015;
    ctx.beginPath();
    ctx.arc(size/2, size/2, size/2 - size*0.01, 0, Math.PI * 2);
    ctx.stroke();

    return canvas.toDataURL('image/png');
  }

  function shadeColor(color, percent) {
    var num = parseInt(color.replace('#', ''), 16);
    var amt = Math.round(2.55 * percent);
    var R = (num >> 16) + amt;
    var G = (num >> 8 & 0x00FF) + amt;
    var B = (num & 0x0000FF) + amt;
    return '#' + (0x1000000 + (R < 255 ? (R < 1 ? 0 : R) : 255) * 0x10000 + (G < 255 ? (G < 1 ? 0 : G) : 255) * 0x100 + (B < 255 ? (B < 1 ? 0 : B) : 255)).toString(16).slice(1);
  }

  function hexToRgba(hex, alpha) {
    var r = parseInt(hex.slice(1, 3), 16);
    var g = parseInt(hex.slice(3, 5), 16);
    var b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function avatarInitial(name) {
    return (name || 'J').trim().charAt(0).toUpperCase() || 'J';
  }

  function renderAvatar(el, profile) {
    if (!el) {
      console.warn('[profile] renderAvatar: element not found');
      return;
    }
    if (profile.avatar) {
      el.textContent = '';
      el.style.backgroundImage = 'url("' + profile.avatar + '")';
      el.style.backgroundSize = 'cover';
      el.style.backgroundPosition = 'center';
      el.classList.add('has-photo');
      // Avatar preset B-Chess: SIN marco de foto. Foto subida por el usuario: SÍ marco redondo.
      var isPreset = String(profile.avatar).indexOf('assets/img/avatars/') === 0;
      el.classList.toggle('avatar-preset', isPreset);
      // Marco verde SOLO para fotos subidas por el usuario (NO preset)
      el.classList.toggle('custom-upload', !isPreset);
    } else {
      el.textContent = avatarInitial(profile.name);
      el.style.backgroundImage = '';
      el.classList.remove('has-photo');
      el.classList.remove('avatar-preset');
      el.classList.remove('custom-upload');
    }
  }

  // ================= Partidas =================
  function getGames() {
    try {
      var raw = localStorage.getItem(GAMES_KEY);
      var games = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(games)) return [];
      return games.map(normalizeRecord);
    } catch (e) { return []; }
  }

  function getFavoriteGames() {
    return getGames().filter(function (g) { return g.favorite === true; });
  }

  function normalizeRecord(g) {
    g = g || {};
    if (!g.myResult) {
      if (g.result === '1/2-1/2') g.myResult = 'draw';
      else if (g.result === '1-0') g.myResult = (g.localColor === 'w') ? 'win' : (g.localColor === 'b' ? 'loss' : 'win');
      else if (g.result === '0-1') g.myResult = (g.localColor === 'b') ? 'win' : 'loss';
      else g.myResult = 'win';
    }
    if (!g.mode) g.mode = 'ai';
    if (!g.movesSan && g.pgn) g.movesSan = extractSansFromPgn(g.pgn);
    // Notas por jugada: si el registro no las trae (copia vieja u otro software),
    // se recuperan de los comentarios {…} del propio PGN → viajan en la copia.
    if ((!g.moveNotes || !Object.keys(g.moveNotes).length) && g.pgn) {
      var parsedNotes = extractMoveNotesFromPgn(g.pgn);
      if (Object.keys(parsedNotes).length) g.moveNotes = parsedNotes;
    }
    if (!g.moveNotes || typeof g.moveNotes !== 'object') g.moveNotes = {};
    return g;
  }

  function extractMoveNotesFromPgn(pgn) {
    var out = {};
    try {
      var body = String(pgn || '').replace(/\[[^\]]*\]/g, ' ');
      var tokens = body.match(/\{[^}]*\}|\S+/g) || [];
      var ply = 0;
      function clean(v) { return String(v || '').replace(/[{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600); }
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        if (t.charAt(0) === '{') {
          var txt = clean(t.slice(1, -1));
          if (txt) out[String(ply)] = out[String(ply)] ? (out[String(ply)] + ' ' + txt) : txt;
          continue;
        }
        if (/^\d+\.(\.\.)?$/.test(t) || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(t) || /^\$\d+$/.test(t)) continue;
        ply++;
      }
    } catch (e) {}
    return out;
  }

  function extractSansFromPgn(pgn) {
    try {
      var text = String(pgn);
      var body = text.replace(/\[[^\]]*\]/g, ' ').replace(/\{[^}]*\}/g, ' ');
      var tokens = body.split(/\s+/);
      var sans = [];
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        if (!t || /^\d+\.(\.\.)?$/.test(t) || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(t) || /^\$\d+$/.test(t)) continue;
        sans.push(t);
      }
      return sans;
    } catch (e) { return []; }
  }

  function myResultFrom(winner, localColor) {
    if (winner === null || winner === undefined) return 'draw';
    return winner === localColor ? 'win' : 'loss';
  }

  function saveGames(games) {
    try { localStorage.setItem(GAMES_KEY, JSON.stringify(games.slice(0, MAX_GAMES))); } catch (e) {}
  }

  function saveGame(record) {
    try {
      var games = getGames();
      games.unshift(record);
      saveGames(games);
      // El rival de esta partida queda en el registro de usuarios conocidos
      try {
        var me = (getProfile().name || '').toLowerCase();
        [record.white, record.black].forEach(function (n) {
          var nm = String(n || '').trim();
          if (nm && nm.toLowerCase() !== me && !/stockfish/i.test(nm)) {
            registerUser({ id: record.opponentUserId || null, name: nm, source: 'history', mergeByName: !record.opponentUserId, games: 1 });
          }
        });
      } catch (e) {}
      return true;
    } catch (e) {
      try { console.warn('[profile] saveGame falló:', e); } catch (e2) {}
      return false;
    }
  }

  // Actualiza una partida ya guardada (por ejemplo, para añadirle el comentario
  // después de haberla guardado automáticamente al terminar).
  function updateGame(gameId, changes) {
    if (!gameId || !changes) return false;
    try {
      var games = getGames();
      var changed = false;
      games = games.map(function (g) {
        if (!g || g.id !== gameId) return g;
        changed = true;
        var merged = {};
        Object.keys(g).forEach(function (k) { merged[k] = g[k]; });
        Object.keys(changes).forEach(function (k) { merged[k] = changes[k]; });
        return merged;
      });
      if (!changed) return false;
      saveGames(games);
      return true;
    } catch (e) {
      try { console.warn('[profile] updateGame falló:', e); } catch (e2) {}
      return false;
    }
  }

  // Quita una partida del historial (usado cuando el jugador decide "No guardar"
  // después de que se guardara automáticamente).
  function removeGame(gameId) {
    if (!gameId) return false;
    try {
      var games = getGames();
      var rest = games.filter(function (g) { return g && g.id !== gameId; });
      if (rest.length === games.length) return false;
      saveGames(rest);
      return true;
    } catch (e) {
      try { console.warn('[profile] removeGame falló:', e); } catch (e2) {}
      return false;
    }
  }

  function applyFavorite(gameId, favorite, note) {
    var games = getGames();
    var game = games.find(function (g) { return g.id === gameId; });
    if (!game) return;
    game.favorite = !!favorite;
    game.favoriteNote = favorite ? (note || '') : '';
    saveGames(games);
    var favBtn = document.getElementById('profile-tab-favorites');
    if (favBtn && favBtn.classList.contains('active')) renderFavoritesGrid();
    renderGrid(document.getElementById('profile-games-grid'), document.getElementById('profile-empty'), filters.profile);
    var historyGrid = document.getElementById('history-grid');
    if (historyGrid) renderGrid(historyGrid, document.getElementById('history-empty'), 'all');
    if (window.showToast) window.showToast(favorite ? 'Añadido a favoritos' : 'Eliminado de favoritos');
  }

  function toggleFavorite(gameId) {
    var games = getGames();
    var game = games.find(function (g) { return g.id === gameId; });
    if (!game) return;
    if (game.favorite) { applyFavorite(gameId, false, ''); return; }

    var modal = document.getElementById('fav-note-modal');
    var input = document.getElementById('fav-note-input');
    if (!modal || !input) { applyFavorite(gameId, true, ''); return; }
    input.value = game.favoriteNote || '';
    modal.dataset.gameId = gameId;
    modal.classList.add('show');
    try { input.focus(); } catch (e) {}

    if (!modal.dataset.bound) {
      modal.dataset.bound = '1';
      var cancel = document.getElementById('fav-note-cancel');
      var save = document.getElementById('fav-note-save');
      if (cancel) cancel.addEventListener('click', function () { modal.classList.remove('show'); });
      if (save) save.addEventListener('click', function () {
        applyFavorite(modal.dataset.gameId, true, input.value.trim());
        modal.classList.remove('show');
      });
      modal.addEventListener('click', function (e) {
        if (e.target === modal) modal.classList.remove('show');
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); if (save) save.click(); }
        if (e.key === 'Escape') modal.classList.remove('show');
      });
    }
  }

  function renderFavoritesGrid() {
    var favGrid = document.getElementById('profile-favorites-grid');
    var favEmpty = document.getElementById('favorites-empty');
    if (!favGrid || !favEmpty) return;
    var favs = getFavoriteGames();
    if (favs.length === 0) {
      favGrid.innerHTML = '';
      favEmpty.classList.remove('hidden');
      favGrid.classList.add('hidden');
      return;
    }
    favEmpty.classList.add('hidden');
    favGrid.classList.remove('hidden');
    renderGrid(favGrid, favEmpty, function (g) { return g.favorite === true; });
  }

  function getCurrentSavedGame() { return currentSavedGame; }
  function setCurrentSavedGame(rec) { currentSavedGame = rec || null; }

  function computeStats(games) {
    var stats = {
      total: games.length, wins: 0, draws: 0, losses: 0,
      ai: { total: 0, wins: 0, draws: 0, losses: 0 },
      online: { total: 0, wins: 0, draws: 0, losses: 0 },
      winRate: 0, bestStreak: 0, currentStreak: 0, totalMoves: 0
    };
    var streak = 0, best = 0;
    games.slice().reverse().forEach(function (g) {
      var r = g.myResult;
      if (r === 'win') { streak = streak > 0 ? streak + 1 : 1; }
      else if (r === 'loss') { streak = streak < 0 ? streak - 1 : -1; }
      else { streak = 0; }
      best = Math.max(best, streak);
      stats.totalMoves += (g.moves | 0);
    });
    stats.currentStreak = streak;
    stats.bestStreak = best;

    games.forEach(function (g) {
      var r = g.myResult;
      if (r === 'win') stats.wins++;
      else if (r === 'loss') stats.losses++;
      else stats.draws++;
      var bucket = g.mode === 'online' ? stats.online : stats.ai;
      bucket.total++;
      if (r === 'win') bucket.wins++;
      else if (r === 'loss') bucket.losses++;
      else bucket.draws++;
    });
    stats.winRate = stats.total ? Math.round((stats.wins / stats.total) * 100) : 0;
    return stats;
  }

  // ================= Miniatura del tablero final =================
  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  function buildThumb(fen, resultTag) {
    var wrap = document.createElement('div');
    wrap.className = 'game-thumb';
    var set = 'cburnett';
    try {
      var raw = localStorage.getItem('bchess-v2-settings');
      if (raw) set = JSON.parse(raw).pieceSet || set;
    } catch (e) {}
    var parts = String(fen || START_FEN).split(' ');
    var rows = parts[0].split('/');
    var map = { r: 'r', n: 'n', b: 'b', q: 'q', k: 'k', p: 'p' };
    for (var row = 0; row < 8; row++) {
      var col = 0;
      for (var i = 0; i < rows[row].length; i++) {
        var ch = rows[row].charAt(i);
        if (/[1-8]/.test(ch)) {
          var n = parseInt(ch, 10);
          for (var e = 0; e < n; e++) { wrap.appendChild(thumbSquare(row, col, null)); col++; }
        } else {
          var color = ch === ch.toLowerCase() ? 'b' : 'w';
          wrap.appendChild(thumbSquare(row, col, { color: color, type: map[ch.toLowerCase()] }));
          col++;
        }
      }
    }
    function thumbSquare(row, col, piece) {
      var sq = document.createElement('div');
      sq.className = 'thumb-sq ' + (((row + col) % 2 === 0) ? 'light' : 'dark');
      if (piece) {
        var img = document.createElement('img');
        img.src = (window.BCHESS_PIECES && BCHESS_PIECES.pieceUrl)
          ? BCHESS_PIECES.pieceUrl(set, piece.color, piece.type)
          : ('assets/pieces/lichess/' + set + '/' + piece.color + piece.type + '.svg');
        img.alt = '';
        sq.appendChild(img);
      }
      return sq;
    }
    if (resultTag === '1-0' || resultTag === '0-1') {
      var badge = document.createElement('div');
      badge.className = 'thumb-result ' + (resultTag === '1-0' ? 'white-won' : 'black-won');
      badge.textContent = resultTag;
      wrap.appendChild(badge);
    }
    return wrap;
  }

  // ================= Tarjetas / cuadrícula =================
  function formatDate(iso) {
    try {
      var d = new Date(iso);
      return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (e) { return ''; }
  }

  function resultLabel(record) {
    if (record.myResult === 'win') return 'Victoria';
    if (record.myResult === 'loss') return 'Derrota';
    return 'Tablas';
  }

  function opponentName(record, profile) {
    // El rival es quien no soy yo (por nombre, con fallback al color jugado).
    var me = String(profile && (profile.handle || profile.name) || 'jugador').toLowerCase();
    var w = record.white || 'Blancas';
    var b = record.black || 'Negras';
    if (String(w).toLowerCase() === me) return b;
    if (String(b).toLowerCase() === me) return w;
    return myColorOf(record) === 'w' ? b : w;
  }

  function myColorOf(record) {
    if (record.localColor === 'w' || record.localColor === 'b') return record.localColor;
    if (record.result === '1/2-1/2' || !record.result) return 'w';
    var winner = record.result === '1-0' ? 'w' : 'b';
    if (record.myResult === 'win') return winner;
    return winner === 'w' ? 'b' : 'w';
  }

  function buildGameCard(record, viewMode) {
    var profile = getProfile();
    var card = document.createElement('div');
    card.className = 'game-card ' + record.myResult + (viewMode === 'list' ? ' list-row' : '') + ' view-' + viewMode;
    card.setAttribute('role', 'button');
    card.tabIndex = 0;

    var badge = document.createElement('div');
    badge.className = 'game-card-badge ' + record.myResult;
    badge.textContent = resultLabel(record);

    var fav = document.createElement('button');
    fav.type = 'button';
    fav.className = 'game-card-fav' + (record.favorite === true ? ' active' : '');
    fav.title = record.favorite ? 'Quitar de favoritos' : 'Guardar en favoritos';
    fav.setAttribute('aria-pressed', record.favorite === true ? 'true' : 'false');
    fav.innerHTML = FAV_STAR_SVG;
    fav.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleFavorite(record.id);
      renderGrid(document.getElementById('profile-games-grid'), document.getElementById('profile-empty'), filters.profile);
      if (document.getElementById('history-grid')) renderGrid(document.getElementById('history-grid'), document.getElementById('history-empty'), 'all');
      var favBtn = document.getElementById('profile-tab-favorites');
      if (favBtn && favBtn.classList.contains('active')) renderFavoritesGrid();
    });

    if (viewMode === 'list') {
      // Fila compacta tipo lista del explorador: una línea con resultado, lado,
      // jugadores (ganador verde / perdedor rojo), modo y fecha.
      var myColor = myColorOf(record);
      var winnerColor = record.result === '1-0' ? 'w' : (record.result === '0-1' ? 'b' : null);
      var nameSpan = function (name, color) {
        var cls = 'lrow-name';
        if (winnerColor) cls += (color === winnerColor) ? ' lrow-winner' : ' lrow-loser';
        return '<span class="' + cls + '">' + escapeHtml(name) + '</span>';
      };
      var row = document.createElement('span');
      row.className = 'lrow-main';
      row.innerHTML =
        '<span class="lrow-side" title="' + (myColor === 'w' ? 'Jugaste con blancas' : 'Jugaste con negras') + '">' + (myColor === 'w' ? 'B' : 'N') + '</span>' +
        '<span class="lrow-line">' +
          nameSpan(record.white || 'Blancas', 'w') +
          '<span class="lrow-vs">vs</span>' +
          nameSpan(record.black || 'Negras', 'b') +
        '</span>' +
        '<span class="lrow-mode">' + (record.mode === 'online' ? 'En línea' : 'vs IA') + '</span>' +
        '<span class="game-card-date">' + escapeHtml(formatDate(record.date)) + '</span>';
      row.appendChild(fav);

      card.appendChild(badge);
      card.appendChild(row);
    } else {
      var thumb = buildThumb(record.finalFen, record.result);

      var footer = document.createElement('div');
      footer.className = 'game-card-footer';
      var modeLabel = record.mode === 'online' ? 'En línea' : 'vs IA';
      
      // Mostrar quién jugó con quién y el color del ganador/perdedor
      var myColor = myColorOf(record);
      var whiteName = escapeHtml(record.white || 'Blancas');
      var blackName = escapeHtml(record.black || 'Negras');
      
      // Aplicar colores según el resultado
      // Ganador verde, perdedor rojo
      var winnerColor = record.result === '1-0' ? 'w' : (record.result === '0-1' ? 'b' : null);
      
      footer.innerHTML =
        '<span class="game-card-mode">' + modeLabel + '</span>' +
        (winnerColor ?
          '<span class="game-card-opp game-card-opp-winner">' + (winnerColor === 'w' ? '<span class="winner-name">' + whiteName + '</span>' : whiteName) + ' <span class="game-card-vs">vs</span> <span class="game-card-opp-loser">' + (winnerColor === 'b' ? '<span class="loser-name">' + blackName + '</span>' : blackName) + '</span>' :
          '<span class="game-card-opp">vs ' + escapeHtml(opponentName(record, profile)) + '</span>'
        ) +
        (record.annotation ? '<span class="game-card-annotation" title="' + escapeHtml(record.annotation) + '">Nota</span>' : '') +
        '<span class="game-card-date">' + escapeHtml(formatDate(record.date)) + '</span>';
      footer.appendChild(fav);

      card.appendChild(badge);
      card.appendChild(thumb);
      card.appendChild(footer);
    }

    card.addEventListener('click', function () { openSavedGame(record); });
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSavedGame(record); }
    });
    return card;
  }

  function renderGrid(container, emptyEl, filter) {
    if (!container || !emptyEl) return;
    var games = getGames();
    var filtered = games.filter(function (g) {
      if (filter && typeof filter === 'function') return filter(g);
      if (filter === 'ai') return g.mode !== 'online';
      if (filter === 'online') return g.mode === 'online';
      if (filter === 'favorites') return g.favorite === true;
      return true;
    });
    container.innerHTML = '';
    container.className = 'games-grid view-' + (viewMode || 'grid');
    filtered.forEach(function (g) { container.appendChild(buildGameCard(g, viewMode)); });
    emptyEl.classList.toggle('hidden', filtered.length > 0);
  }

  var filters = { profile: 'all', history: 'all' };
  // Vista por defecto: COMPACTA (antes "grid"). Si el usuario ya eligió otra
  // vista antes, esa se respeta: solo cambia el punto de partida.
  var viewMode = 'compact'; // 'grid' | 'compact' | 'list'

  // Migración única: la primera vez que se abre la app tras el cambio se
  // impone "compact"; a partir de ahí manda siempre lo que el usuario elija.
  try {
    if (localStorage.getItem('bchess-history-view-v2') !== '1') {
      localStorage.setItem('bchess-history-view-v2', '1');
      localStorage.setItem('bchess-history-view', 'compact');
    }
  } catch (e) {}

  try { viewMode = localStorage.getItem('bchess-history-view') || 'compact'; } catch (e) {}

  function bindViewToggle() {
    var containers = document.querySelectorAll('.history-view-toggle');
    if (!containers.length) return;
    // Restaurar estado activo guardado en todos los selectores de vista
    Array.prototype.forEach.call(containers, function (container) {
      Array.prototype.forEach.call(container.querySelectorAll('button[data-view]'), function (b) {
        b.classList.toggle('selected', b.getAttribute('data-view') === viewMode);
      });
      container.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-view]');
        if (!btn) return;
        viewMode = btn.getAttribute('data-view') || 'grid';
        try { localStorage.setItem('bchess-history-view', viewMode); } catch (e2) {}
        // Sincronizar todos los toggles visibles (historial y perfil)
        Array.prototype.forEach.call(containers, function (c2) {
          Array.prototype.forEach.call(c2.querySelectorAll('button[data-view]'), function (b2) {
            b2.classList.toggle('selected', b2.getAttribute('data-view') === viewMode);
          });
        });
        // Aplicar la vista de inmediato en ambos grids (layout depende del contenedor)
        ['profile-games-grid', 'history-grid'].forEach(function (id) {
          var g = document.getElementById(id);
          if (g) g.className = 'games-grid view-' + viewMode;
        });
        // Re-renderizar las tarjetas: la fila de lista se construye distinto (buildGameCard)
        renderGrid(document.getElementById('profile-games-grid'), document.getElementById('profile-empty'), filters.profile);
        if (document.getElementById('history-grid')) renderGrid(document.getElementById('history-grid'), document.getElementById('history-empty'), 'all');
        var favTab = document.getElementById('profile-tab-favorites');
        if (favTab && favTab.classList.contains('active')) renderFavoritesGrid();
      });
    });
  }

  function bindFilterGroup(id, key, onChange) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', function (e) {
      var btn = e.target.closest('button'); if (!btn) return;
      filters[key] = btn.getAttribute('data-f') || 'all';
      Array.prototype.forEach.call(el.querySelectorAll('button'), function (b) {
        b.classList.toggle('selected', b === btn);
      });
      onChange && onChange();
    });
  }

  function renderProfileStats(stats) {
    var el = document.getElementById('profile-stats');
    if (el) {
      el.innerHTML =
        statBlock(stats.total, 'Partidas', 'total') +
        statBlock(stats.wins, 'Victorias', 'win') +
        statBlock(stats.draws, 'Tablas', 'draw') +
        statBlock(stats.losses, 'Derrotas', 'loss');
    }
    function statBlock(n, label, cls) {
      return '<div class="stat ' + cls + '"><b>' + n + '</b><span>' + label + '</span></div>';
    }
  }

  // ================= Trofeos =================
// Sistema de trofeos REAL basado en estadísticas reales del jugador.
// Catálogo EDITABLE: icon (svg key), color (hex del acento), tier (rareza).
// Los trofeos se otorgan automáticamente al cumplir su condición al finalizar cada partida.
var TROPHIES_KEY = 'bchess-v2-trophies';
// Catálogo EDITABLE: icon (svg key), color (hex del acento), tier (rareza)
// Emblemas inspirados en la lámina de escudos clásicos del usuario:
// solo se usan los que tienen sentido para cada mérito (el resto conserva
// su icono de línea). 'faithful' YA NO es un trofeo: es el reconocimiento
// de Miembro fiel al completar TODOS los trofeos (ver isFaithfulMember).
var TROPHY_CATALOG = [
  { id: 'first_game', name: 'Primera partida', desc: 'Juega tu primera partida', icon: 'pawn', color: '#c9b458', tier: 'Común', emblem: 'bp', emblemCls: 'emb-pawn-checker' },
  { id: 'first_win', name: 'Primera victoria', desc: 'Gana una partida', icon: 'medal', color: '#b08d57', tier: 'Común', emblem: 'wn', emblemCls: 'emb-knight-green' },
  { id: 'winner10', name: 'Racha de 10', desc: 'Gana 10 partidas', icon: 'flame', color: '#c96a3f', tier: 'Raro', emblem: 'bn', emblemCls: 'emb-knight-shield' },
  { id: 'winner50', name: 'Veteran@x50', desc: 'Gana 50 partidas', icon: 'trophy', color: '#e6cf9a', tier: 'Épico', emblemCls: 'emb-cup' },
  { id: 'checkmate1', name: 'Mate', desc: 'Gana por jaque mate', icon: 'crown', color: '#d4af37', tier: 'Raro', emblem: 'bk', emblemCls: 'emb-king-black' },
  { id: 'checkmate10', name: 'Señor del mate', desc: 'Gana 10 por jaque mate', icon: 'crown', color: '#e6cf9a', tier: 'Legendario', emblem: 'wk', emblemCls: 'emb-king-sun' },
  { id: 'speed_blitz', name: 'Relámpago', desc: 'Gana una blitz (5+0 o menos)', icon: 'bolt', color: '#7ec8ff', tier: 'Raro', emblem: 'bk', emblemCls: 'emb-king-blue' },
  { id: 'classical_win', name: 'Paciencia', desc: 'Gana una clásica (30+0)', icon: 'hourglass', color: '#e89a5a', tier: 'Raro', emblem: 'wq', emblemCls: 'emb-queen-autumn' },
  { id: 'online_first', name: 'En línea', desc: 'Juega tu primera partida online', icon: 'globe', color: '#8ab4a8', tier: 'Común', emblem: 'bk+wk', emblemCls: 'emb-dual-kings' },
  { id: 'online_win10', name: 'Conquistador online', desc: 'Gana 10 partidas en línea', icon: 'swords', color: '#ff9a8a', tier: 'Épico', emblem: 'bn+wn', emblemCls: 'emb-dual-knights' },
  { id: 'tourney_create', name: 'Anfitrión', desc: 'Crea tu primer torneo', icon: 'trophy', color: '#ff8a7a', tier: 'Raro', emblem: 'br', emblemCls: 'emb-rook-red' },
  { id: 'tourney_win', name: 'Campeón de torneo', desc: 'Gana un torneo', icon: 'trophy', color: '#e6cf9a', tier: 'Legendario', emblem: 'wq', emblemCls: 'emb-queen-purple' },
  { id: 'perfect_game', name: 'Sin errores', desc: 'Gana sin perder material', icon: 'target', color: '#b39ddb', tier: 'Épico' },
  { id: 'marathon', name: 'Maratonista', desc: 'Juega 100 partidas', icon: 'medal', color: '#c9b458', tier: 'Épico' },
  { id: 'cinema', name: 'Director', desc: 'Reproduce un PGN completo', icon: 'film', color: '#d98a80', tier: 'Común' }
];

  function trophyIcon(kind) {
    var paths = {
      pawn: '<path d="M12 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM9 21h6l-.7-6H9.7L9 21zM12 9v3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
      medal: '<circle cx="12" cy="14" r="5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M9 10l-2-6h4l1 3 1-3h4l-2 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
      flame: '<path d="M12 3c1 3-2 4.5-2 7a2 2 0 0 0 4 0c0-1-.5-1.8-2-7zM12 21a5 5 0 0 1-5-5c0-3 2-4.5 3-7 1 1.5 2 2 2 4 1-.5 1.6-1.3 2-3 1.7 1.8 3 3.8 3 6a5 5 0 0 1-5 5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
      shield: '<path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6l7-3z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
      crown: '<path d="M4 18h16M5 8l4 4 3-6 3 6 4-4v9H5V8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
      bolt: '<path d="M13 2L5 13h5l-1 9 8-11h-5l1-9z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
      hourglass: '<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
      globe: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M4 12h16M12 4c3 3.5 3 12.5 0 16M12 4c-3 3.5-3 12.5 0 16" fill="none" stroke="currentColor" stroke-width="1.5"/>',
      swords: '<path d="M5 5l9 9M14 5l-9 9M15 3l6 6-2 2-6-6zM9 3l6 6-2 2-6-6zM4 20l3-3M20 20l-3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
      trophy: '<path d="M7 4h10v4a5 5 0 0 1-10 0V4zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 0 3 3M9 20h6M10 16v2m4-2v2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
      target: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>',
      star: '<path d="M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8L12 3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
      film: '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M7 5v14M17 5v14M3 10h4M3 14h4M17 10h4M17 14h4" stroke="currentColor" stroke-width="1.5"/>'
    };
    return '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">' + (paths[kind] || paths.star) + '</svg>';
  }

  // Escudo de trofeo: la pieza REAL de la app (cburnett, como en el tablero)
  // sobre fondo con motivo (damero, sol, otoño, púrpura...), inspirado en
  // la lámina del usuario. t.emblem = código de pieza ('bk','wq'...) o
  // dos códigos con '+' para emblemas dobles.
  function trophyEmblemHtml(t) {
    if (!t.emblemCls) return '<div class="trophy-icon">' + trophyIcon(t.icon) + '</div>';
    var inner;
    if (t.id === 'first_game') {
      // Diseño claro: copa dorada (trofeo) + peón blanco de tu primera partida
      inner = '<span class="emb-first-cup">' + trophyIcon('trophy') + '</span>' +
        '<img class="emb-piece-img emb-first-pawn" src="assets/pieces/lichess/cburnett/wp.svg" alt="" loading="lazy">';
    } else if (t.emblemCls === 'emb-cup') {
      inner = trophyIcon('trophy');
    } else {
      var codes = String(t.emblem || '').split('+').filter(Boolean);
      inner = codes.map(function (code) {
        return '<img class="emb-piece-img" src="assets/pieces/lichess/cburnett/' + escapeHtml(code) + '.svg" alt="" loading="lazy">';
      }).join('');
    }
    return '<div class="trophy-emblem ' + escapeHtml(t.emblemCls) + '" aria-hidden="true">' + inner + '</div>';
  }

  // Miembro fiel de B-Chess: RECONOCIMIENTO (no trofeo). Se gana al
  // completar TODOS los trofeos del catálogo vigente. Se muestra ultra
  // pequeño junto a la foto/nombre en partida y en verde en la biografía
  // del perfil. La antigua regla 100 partidas/60 días queda como historial.
  function isFaithfulMember() {
    var earned = getEarnedTrophyIds();
    return TROPHY_CATALOG.length > 0 && TROPHY_CATALOG.every(function (t) { return !!earned[t.id]; });
  }
  function faithfulSeenKey() { return 'bchess-v2-faithful-seen'; }
  function maybeNotifyFaithful() {
    try {
      if (!isFaithfulMember()) return;
      if (localStorage.getItem(faithfulSeenKey()) === '1') return;
      localStorage.setItem(faithfulSeenKey(), '1');
      if (window.showToast) window.showToast('Distintivo desbloqueado: Miembro fiel de B-Chess');
      // Refrescar el distintivo ultra-pequeño en las barras de partida.
      try { window.dispatchEvent(new CustomEvent('bchess:faithful-unlocked')); } catch (e) {}
    } catch (e) {}
  }

  // ================= Sistema de trofeos REAL =================
  // Insignia B-CHESS real: 100+ partidas + 60+ dias distintos jugando.
  function isBchessMember(games) {
    if (!games || games.length < 100) return false;
    var days = new Set();
    games.forEach(function (g) {
      var d = g && g.date ? String(g.date).slice(0, 10) : '';
      if (d) days.add(d);
    });
    return days.size >= 60;
  }

  // Verifica y otorga trofeos basándose en estadísticas reales del jugador
  function checkTrophies() {
    try {
      var profile = getProfile();
      var games = getGames();
      var stats = computeStats(games);
      var earned = getEarnedTrophyIds();
      var newlyEarned = [];
      var now = Date.now();

      TROPHY_CATALOG.forEach(function (t) {
        if (earned[t.id]) return; // Ya ganado
        var earnedNow = false;

        switch (t.id) {
          case 'first_game':
            earnedNow = stats.total >= 1;
            break;
          case 'first_win':
            earnedNow = stats.wins >= 1;
            break;
          case 'winner10':
            earnedNow = stats.wins >= 10;
            break;
          case 'winner50':
            earnedNow = stats.wins >= 50;
            break;
          case 'checkmate1':
            // Verificar si alguna partida ganada fue por mate
            earnedNow = games.some(function (g) {
              return g.result === '1-0' && g.termination === 'checkmate';
            });
            break;
          case 'checkmate10':
            earnedNow = games.filter(function (g) {
              return g.result === '1-0' && g.termination === 'checkmate';
            }).length >= 10;
            break;
          case 'speed_blitz':
            earnedNow = games.some(function (g) {
              return g.result === '1-0' && g.timeControl && parseInt(g.timeControl.split('+')[0]) <= 300;
            });
            break;
          case 'classical_win':
            earnedNow = games.some(function (g) {
              return g.result === '1-0' && g.timeControl && parseInt(g.timeControl.split('+')[0]) >= 1800;
            });
            break;
          case 'online_first':
            earnedNow = games.some(function (g) { return g.mode === 'online'; });
            break;
          case 'online_win10':
            earnedNow = games.filter(function (g) { return g.mode === 'online' && g.result === '1-0'; }).length >= 10;
            break;
          case 'tourney_create':
            earnedNow = games.some(function (g) { return g.tournament === true; });
            break;
          case 'tourney_win':
            earnedNow = games.some(function (g) { return g.tournament === true && g.result === '1-0'; });
            break;
          case 'perfect_game':
            // Gana sin perder material - simplificado: victoria sin capturas propias perdidas
            earnedNow = games.some(function (g) {
              return g.result === '1-0' && !g.lostMaterial;
            });
            break;
          case 'marathon':
            earnedNow = stats.total >= 100;
            break;
          case 'faithful':
            // 60 días distintos jugando
            var days = new Set();
            games.forEach(function (g) {
              if (g.date) days.add(g.date.split('T')[0]);
            });
            earnedNow = days.size >= 60;
            break;
          case 'cinema':
            earnedNow = games.some(function (g) { return g.replayed === true; });
            break;
        }

        if (earnedNow && !earned[t.id]) {
          newlyEarned.push(t.id);
        }
      });

      if (newlyEarned.length > 0) {
        // Guardar trofeos recién ganados
        var stored = [];
        try {
          var raw = localStorage.getItem(TROPHIES_KEY);
          stored = raw ? JSON.parse(raw) : [];
        } catch (e) {}
        newlyEarned.forEach(function (id) {
          if (!stored.includes(id)) stored.push(id);
        });
        try {
          localStorage.setItem(TROPHIES_KEY, JSON.stringify(stored));
        } catch (e) {}
        // Notificar UI si está abierta
        if (window.BCHESS_PROFILE && window.BCHESS_PROFILE.renderTrophies) {
          window.BCHESS_PROFILE.renderTrophies();
        }
        if (window.showToast) {
          newlyEarned.forEach(function (id) {
            var t = TROPHY_CATALOG.find(function (t) { return t.id === id; });
            if (t) window.showToast('¡Trofeo desbloqueado: ' + t.name + '!');
          });
        }
      }
    } catch (e) {}
  }

  // Obtiene IDs de trofeos ya ganados (desde localStorage)
  function getEarnedTrophyIds() {
    try {
      var raw = localStorage.getItem(TROPHIES_KEY);
      var list = raw ? JSON.parse(raw) : [];
      var out = {};
      (Array.isArray(list) ? list : []).forEach(function (id) { out[id] = true; });
      return out;
    } catch (e) { return {}; }
  }

  function renderTrophies() {
    var grid = document.getElementById('trophy-grid');
    if (!grid) return;
    var earned = getEarnedTrophyIds();
    var earnedCount = 0;
    grid.innerHTML = TROPHY_CATALOG.map(function (t) {
      var got = !!earned[t.id];
      if (got) earnedCount++;
      return '<div class="trophy-card' + (got ? ' earned' : ' locked') + '" style="--trophy-color:' + escapeHtml(t.color || '#c9b458') + '" title="' + escapeHtml(t.desc) + '">' +
        trophyEmblemHtml(t) +
        '<div class="trophy-name">' + escapeHtml(t.name) + '</div>' +
        '<div class="trophy-desc">' + escapeHtml(t.desc) + '</div>' +
        '<div class="trophy-tier">' + escapeHtml(t.tier || '') + '</div>' +
        (got ? '' : '<div class="trophy-lock" aria-label="Bloqueado"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h1zm2 0h6V8a3 3 0 0 0-6 0v3z" fill="currentColor"/></svg></div>') +
        '</div>';
    }).join('');
    var countEl = document.getElementById('trophies-count');
    if (countEl) countEl.textContent = earnedCount + ' de ' + TROPHY_CATALOG.length + ' ganados';
    renderBchessMemberBadge(getGames());
    maybeNotifyFaithful();
  }

  function renderBchessMemberBadge(games) {
    var badge = document.getElementById('profile-bchess-badge');
    if (!badge) return;
    // Reconocimiento Miembro fiel: al completar TODOS los trofeos.
    var activeMember = isFaithfulMember();
    badge.classList.toggle('hidden', !activeMember);
    badge.setAttribute('aria-hidden', activeMember ? 'false' : 'true');
    badge.setAttribute('aria-label', activeMember ? 'Distintivo B-CHESS: Miembro fiel' : 'Distintivo B-CHESS bloqueado');
    badge.setAttribute('title', activeMember
      ? 'Miembro fiel de B-Chess: todos los trofeos completados'
      : 'Completa todos los trofeos para ganar el distintivo de Miembro fiel');
    badge.setAttribute('data-member', activeMember ? 'true' : 'false');
  }

  function renderStatsPanel(stats) {
    var container = document.getElementById('stats-summary-container');
    if (!container) return;
    var table = document.getElementById('stats-summary-table');
    if (!table) {
      table = document.createElement('div');
      table.id = 'stats-summary-table';
      container.appendChild(table);
    }
    // Indicadores con clases propias: estilo sobrio, sin colores inline
    var wrCls = stats.winRate >= 60 ? 'good' : (stats.winRate >= 40 ? 'mid' : 'bad');
    var series = function (s) {
      return '<span class="stat-series">' +
        '<span class="stat-pill win">' + s.wins + 'V</span>' +
        '<span class="stat-pill draw">' + s.draws + 'T</span>' +
        '<span class="stat-pill loss">' + s.losses + 'D</span>' +
        '<span class="stat-total">' + s.total + '</span></span>';
    };
    var streak = function (n) {
      if (n > 0) return '<span class="stat-indicator good">+' + n + '</span>';
      if (n < 0) return '<span class="stat-indicator bad">' + n + '</span>';
      return '<span class="stat-indicator">0</span>';
    };
    var rows = [
      ['% Victorias', '<span class="stat-indicator ' + wrCls + '">' + stats.winRate + '%</span>'],
      ['vs IA', series(stats.ai)],
      ['En línea', series(stats.online)],
      ['Mejor racha', streak(stats.bestStreak)],
      ['Racha actual', streak(stats.currentStreak)],
      ['Movimientos totales', '<span class="stat-indicator">' + stats.totalMoves + '</span>'],
      ['Media por partida', '<span class="stat-indicator">' + (stats.total ? Math.round(stats.totalMoves / stats.total) : 0) + '</span>']
    ];
    // Resumen compacto: todo cabe en un cuadrito pequeño (no una tabla ancha)
    table.className = 'stats-summary-box';
    table.innerHTML = rows.map(function (r) {
      return '<div class="stats-summary-row">' +
        '<span class="stats-summary-label">' + escapeHtml(r[0]) + '</span>' +
        '<span class="stats-summary-value">' + r[1] + '</span></div>';
    }).join('');
  }

  function setProfileTab(which) {
    var gamesBtn = document.getElementById('profile-tab-games');
    var favBtn = document.getElementById('profile-tab-favorites');
    var statsBtn = document.getElementById('profile-tab-stats');
    var trophiesBtn = document.getElementById('profile-tab-trophies');
    var filtersEl = document.getElementById('profile-filters');
    var grid = document.getElementById('profile-games-grid');
    var empty = document.getElementById('profile-empty');
    var favGrid = document.getElementById('profile-favorites-grid');
    var favEmpty = document.getElementById('favorites-empty');
    var statsPanel = document.getElementById('profile-stats-panel');
    var profileScreen = document.getElementById('screen-profile');
    if (profileScreen) profileScreen.classList.toggle('stats-only', which === 'stats');
    if (profileScreen) profileScreen.classList.toggle('trophies-only', which === 'trophies');
    if (gamesBtn) gamesBtn.classList.toggle('active', which === 'games');
    if (favBtn) favBtn.classList.toggle('active', which === 'favorites');
    if (statsBtn) statsBtn.classList.toggle('active', which === 'stats');
    if (trophiesBtn) trophiesBtn.classList.toggle('active', which === 'trophies');
    if (filtersEl) filtersEl.classList.toggle('hidden', which !== 'games');
    if (grid) grid.classList.toggle('hidden', which !== 'games');
    if (favGrid) favGrid.classList.toggle('hidden', which !== 'favorites');
    if (empty) empty.classList.toggle('hidden', !(which === 'games' && getGames().length === 0));
    var favEmptyEl = document.getElementById('favorites-empty');
    if (favEmptyEl) favEmptyEl.classList.toggle('hidden', !(which === 'favorites' && getFavoriteGames().length === 0));
    
    // Dispose charts when hiding stats panel to prevent bleed
    if (which !== 'stats' && statsPanel && window.BCHESS_STATS && window.BCHESS_STATS.disposeAll) {
      window.BCHESS_STATS.disposeAll();
    }
    
    if (statsPanel) statsPanel.classList.toggle('hidden', which !== 'stats');
    if (which === 'stats' && window.BCHESS_STATS) {
      window.BCHESS_STATS.render(getGames(), getProfile());
    }
    if (which === 'favorites') {
      renderFavoritesGrid();
    }
    if (which === 'trophies') {
      try { renderTrophies(); } catch (e) {}
    }
    // El rail de navegación refleja la pestaña visible (Perfil vs Estadísticas)
    try { if (window.__updateRailActive) window.__updateRailActive(); } catch (e) {}
  }

  function refreshProfile() {
    // Siempre mostrar la pestaña "Partidas" al abrir el perfil
    setProfileTab('games');
    try { renderTrophies(); } catch (e) {}
    var profile = getProfile();
    var games = getGames();
    renderBchessMemberBadge(games);
    var stats = computeStats(games);

    var avatar = document.getElementById('profile-avatar');
    if (!avatar) {
      console.warn('[profile] refreshProfile: profile-avatar element not found');
    }
    renderAvatar(avatar, profile);

    var handle = document.getElementById('profile-handle');
    if (handle) handle.textContent = profile.handle;
    var bio = document.getElementById('profile-bio');
    if (bio) bio.textContent = profile.bio || 'Sin bio todavía. Pulsa «Editar perfil» para añadir una.';

    renderProfileStats(stats);
    renderStatsPanel(stats);
    renderGrid(document.getElementById('profile-games-grid'), document.getElementById('profile-empty'), filters.profile);

    // Mostrar rating Glicko-2
    renderProfileRating(profile.handle);

    // Avatar y usuario de la barra superior
    var topAvatar = document.getElementById('top-avatar');
    renderAvatar(topAvatar, profile);
    var topHandle = document.getElementById('top-profile-handle');
    if (topHandle) topHandle.textContent = profile.name || profile.handle || 'Jugador';
  }

  // ================= ELO de B-Chess (Glicko-2 local) =================
  // Identificador estable: no depende del @handle, así el ELO se conserva
  // aunque el usuario cambie su nombre.
  var LOCAL_PLAYER_ID = 'local_player';

  function getLocalPlayerId() {
    return LOCAL_PLAYER_ID;
  }

  // Id antiguo ('local_<handle>') para migrar el ELO ya guardado.
  function legacyLocalPlayerId() {
    var handle = '';
    try { handle = (getProfile() || {}).handle || ''; } catch (e) {}
    return handle ? 'local_' + handle : '';
  }

  // Garantiza que exista el jugador local (crea o migra el ELO guardado).
  function ensureLocalRatingPlayer() {
    var R = window.BCHESS_RATING;
    if (!R) return null;
    var id = LOCAL_PLAYER_ID;
    if (R.hasPlayer(id)) return id;
    var legacy = legacyLocalPlayerId();
    if (legacy && legacy !== id && R.hasPlayer(legacy)) {
      try {
        var old = R.getPlayerInfo(legacy);
        if (old && R.setPlayerRating) {
          R.setPlayerRating(id, old.rating, old.rd, old.vol);
          return id;
        }
      } catch (e) {}
    }
    try { R.createPlayer(id, 'intermediate'); } catch (e) { return null; }
    return id;
  }

  // ELO del jugador local (real, no conservador) o null si no hay motor de rating.
  function getLocalRatingInfo() {
    var R = window.BCHESS_RATING;
    if (!R) return null;
    ensureLocalRatingPlayer();
    try { return R.getPlayerInfo(LOCAL_PLAYER_ID); } catch (e) { return null; }
  }

  function renderProfileRating(handle) {
    var ratingEl = document.getElementById('profile-rating-value');
    var rdEl = document.getElementById('profile-rating-rd');
    var gamesEl = document.getElementById('profile-rating-games');
    var badgeEl = document.getElementById('profile-elo-badge');
    if (!ratingEl || !rdEl || !gamesEl) return;

    var R = window.BCHESS_RATING;
    var info = null;
    if (R) {
      // NO se crea el jugador aquí: si aún no hay partidas, el ELO debe verse "—".
      info = R.getPlayerInfo(getLocalPlayerId());
    }

    // Sin umbral artificial de partidas: el número se muestra siempre junto a su
    // margen real (±RD). "Calibrado" no es un número de partidas, es un margen.
    if (info) {
      var margin = info.margin || info.rd || 0;
      ratingEl.textContent = info.rating;
      var label = (R.ratingLabel ? R.ratingLabel(margin) : 'provisional');
      rdEl.textContent = '±' + margin + ' · ' + label;
      rdEl.style.color = margin > 120 ? 'var(--warn)' : (margin > 70 ? 'var(--text)' : 'var(--ok-strong)');
      gamesEl.textContent = (info.games || 0) + (info.games === 1 ? ' partida contada' : ' partidas contadas');
      if (badgeEl) {
        badgeEl.textContent = 'ELO ' + info.rating;
        badgeEl.classList.remove('is-empty');
        badgeEl.title = 'Tu ELO de B-Chess: ' + info.rating + ' ±' + margin +
          ' (' + label + ', ' + (info.games || 0) + ' partidas). Cuantas más partidas, menor el margen.';
        badgeEl.setAttribute('aria-label', 'ELO de B-Chess: ' + info.rating + ' más menos ' + margin);
      }
      maybeShowCalibrationNotice(info);
    } else {
      ratingEl.textContent = '—';
      rdEl.textContent = '(sin rating)';
      rdEl.style.color = 'var(--muted)';
      gamesEl.textContent = '';
      if (badgeEl) {
        badgeEl.textContent = 'ELO —';
        badgeEl.classList.add('is-empty');
        badgeEl.title = 'Tu ELO de B-Chess todavía no está disponible';
      }
    }
  }

  // Aviso flotante: UNA sola vez, cuando el margen baja a "razonable" (≤120).
  // Antes saltaba a las 10 partidas diciendo "calibración completada", que era
  // falso: con 10 partidas el margen todavía es enorme.
  function maybeShowCalibrationNotice(info) {
    try {
      if (!info || !isFinite(info.margin) || info.margin > 120) return;
      var KEY = 'bchess-rating-notice-v2';
      if (localStorage.getItem(KEY)) return;
      var el = document.createElement('div');
      el.className = 'calibration-toast';
      el.setAttribute('role', 'status');
      el.innerHTML =
        '<div class="calibration-toast-inner">' +
          '<div class="calibration-toast-icon" aria-hidden="true">ELO</div>' +
          '<div class="calibration-toast-body">' +
            '<strong>Tu ELO ya tiene un margen útil</strong>' +
            '<span>Con <b>' + (info.games || 0) + ' partidas</b> tu ELO es <strong>' + info.rating +
            '</strong> con un margen de <strong>±' + info.margin + '</strong>.</span>' +
            '<small>El margen se estrecha con más partidas: no es un número fijo todavía. Se actualiza solo en tu perfil.</small>' +
            '<button class="calibration-toast-close" aria-label="Entendido">Entendido</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(el);
      function close() {
        el.classList.add('calibration-toast-hide');
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 400);
      }
      el.querySelector('.calibration-toast-close').addEventListener('click', close);
      setTimeout(close, 12000);
      localStorage.setItem(KEY, '1');
    } catch (e) { /* no bloquear si falla localStorage */ }
  }

  function refreshHistory() {
    var games = getGames();
    var count = document.getElementById('history-count');
    if (count) count.textContent = games.length + (games.length === 1 ? ' partida' : ' partidas');
    renderGrid(document.getElementById('history-grid'), document.getElementById('history-empty'), filters.history);
  }

  // ================= Modal de partida guardada =================
  var currentSavedGame = null;

  function fmtClockMs(ms) {
    if (!isFinite(ms) || ms < 0) return '';
    var total = Math.round(ms / 1000);
    var m = Math.floor(total / 60), sec = total % 60;
    return m + ':' + (sec < 10 ? '0' : '') + sec;
  }

  function moveRowsHtml(movesSan, myColor, moveTimes) {
    var html = '';
    var times = {};
    if (Array.isArray(moveTimes)) moveTimes.forEach(function (t) { if (t && t.ply) times[t.ply] = t; });
    // Las columnas se ordenan segun TU color: tu jugada primero cuando juegas con negras
    var blackFirst = myColor === 'b';
    for (var i = 0; i < movesSan.length; i += 2) {
      var num = Math.floor(i / 2) + 1;
      var w = escapeHtml(movesSan[i] || '');
      var b = escapeHtml(movesSan[i + 1] || '');
      var tW = times[i + 1], tB = times[i + 2];
      var wCell = '<span class="mv-cell ' + (blackFirst ? 'opp' : 'own') + '">' + w +
        (tW && tW.whiteMs != null ? ' <small class="mv-time">' + fmtClockMs(tW.whiteMs) + '</small>' : '') + '</span>';
      var bCell = '<span class="mv-cell ' + (blackFirst ? 'own' : 'opp') + '">' + b +
        (tB && tB.blackMs != null ? ' <small class="mv-time">' + fmtClockMs(tB.blackMs) + '</small>' : '') + '</span>';
      html += '<div class="mv-row"><span class="mv-num">' + num + '.</span>' +
        (blackFirst ? (bCell + wCell) : (wCell + bCell)) + '</div>';
    }
    return html || '<span class="muted">Sin jugadas.</span>';
  }

  function openSavedGame(record) {
    currentSavedGame = record;
    var profile = getProfile();
    var resultEl = document.getElementById('sg-result');
    if (resultEl) {
      var label = resultLabel(record);
      resultEl.textContent = label + ' · ' + record.result;
      resultEl.className = 'sg-result ' + record.myResult;
    }
    var sub = document.getElementById('sg-sub');
    if (sub) {
      var modeLabel = record.mode === 'online' ? 'En línea' : 'vs IA';
      sub.textContent = modeLabel + ' · ' + opponentName(record, profile) + ' · ' + formatDate(record.date) + (record.reason ? ' · ' + record.reason : '');
    }
    var moves = document.getElementById('sg-moves');
    if (moves) moves.innerHTML = moveRowsHtml(record.movesSan || extractSansFromPgn(record.pgn), myColorOf(record), record.moveTimes);
    var note = document.getElementById('sg-note');
    if (note) {
      var ann = record.annotation || '';
      if (!ann && record.pgn) {
        var mm = String(record.pgn).match(/\{([^%}][^}]*)\}\s*$/);
        if (mm) ann = mm[1].trim();
      }
      note.textContent = ann ? 'Comentario: ' + ann : '';
      note.classList.toggle('hidden', !ann);
    }
    var modal = document.getElementById('saved-game-modal');
    if (modal) modal.classList.add('show');
  }

  function closeSavedGame() {
    var modal = document.getElementById('saved-game-modal');
    if (modal) modal.classList.remove('show');
    currentSavedGame = null;
  }

  function downloadPgn(record, filename) {
    var blob = new Blob([record.pgn || ''], { type: 'application/x-chess-pgn' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || ('bchess-' + String(record.date).slice(0, 10) + '.pgn');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // ================= Recorte de avatar =================
  var cropImg = null, cropZoom = 1, cropOffset = { x: 0, y: 0 };
  var CROP_STAGE = 320;

  function cropClamp() {
    if (!cropImg) return;
    var base = Math.max(CROP_STAGE / cropImg.width, CROP_STAGE / cropImg.height) * cropZoom;
    var w = cropImg.width * base, h = cropImg.height * base;
    var maxX = Math.max(0, (w - CROP_STAGE) / 2);
    var maxY = Math.max(0, (h - CROP_STAGE) / 2);
    cropOffset.x = Math.max(-maxX, Math.min(maxX, cropOffset.x));
    cropOffset.y = Math.max(-maxY, Math.min(maxY, cropOffset.y));
  }

  function cropDraw() {
    var canvas = document.getElementById('cropper-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, CROP_STAGE, CROP_STAGE);
    if (!cropImg) return;
    var base = Math.max(CROP_STAGE / cropImg.width, CROP_STAGE / cropImg.height) * cropZoom;
    var w = cropImg.width * base, h = cropImg.height * base;
    ctx.drawImage(cropImg, (CROP_STAGE - w) / 2 + cropOffset.x, (CROP_STAGE - h) / 2 + cropOffset.y, w, h);
  }

  function cropResult() {
    var out = 256;
    var ratio = out / CROP_STAGE;
    var canvas = document.createElement('canvas');
    canvas.width = out; canvas.height = out;
    var ctx = canvas.getContext('2d');
    if (!cropImg) return null;
    var base = Math.max(out / cropImg.width, out / cropImg.height) * cropZoom;
    var w = cropImg.width * base, h = cropImg.height * base;
    ctx.drawImage(cropImg, (out - w) / 2 + cropOffset.x * ratio, (out - h) / 2 + cropOffset.y * ratio, w, h);
    return canvas.toDataURL('image/jpeg', 0.88);
  }

  function openCropper(file, onDone) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      var img = new Image();
      img.onload = function () {
        cropImg = img;
        cropZoom = 1;
        cropOffset = { x: 0, y: 0 };
        var slider = document.getElementById('cropper-zoom');
        if (slider) slider.value = '100';
        cropDraw();
        var modal = document.getElementById('avatar-cropper-modal');
        if (modal) {
          modal._onDone = onDone;
          modal.classList.add('show');
        }
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function closeCropper() {
    var modal = document.getElementById('avatar-cropper-modal');
    if (modal) modal.classList.remove('show');
    var input = document.getElementById('edit-avatar-input');
    if (input) input.value = '';
  }

  // ================= Perfil de oponente (modal pequeño + detallado) =================

  function isStockfishName(str) {
    var s = String(str == null ? '' : str).trim().toLowerCase();
    return s === 'stockfish';
  }

  function computeWinLossDraw(games) {
    var wins = 0, draws = 0, losses = 0;
    (games || []).forEach(function (g) {
      if (!g) return;
      var r = g.myResult;
      if (!r && g.res) {
        if (g.res === '1/2-1/2') r = 'draw';
        else if (g.res === '1-0') r = 'win';
        else if (g.res === '0-1') r = 'loss';
      }
      if (r === 'win') wins++;
      else if (r === 'draw') draws++;
      else losses++;
    });
    var total = (games || []).length;
    var winRate = total ? Math.round((wins / total) * 100) : 0;
    return { total: total, wins: wins, draws: draws, losses: losses, winRate: winRate };
  }

  function statBlock(n, label, cls) {
    return '<div class="stat ' + cls + '"><b>' + n + '</b><span>' + label + '</span></div>';
  }

  function renderStatsHtml(s) {
    return (
      statBlock(s.total, 'Partidas', 'total') +
      statBlock(s.wins, 'Victorias', 'win') +
      statBlock(s.draws, 'Tablas', 'draw') +
      statBlock(s.losses, 'Derrotas', 'loss')
    );
  }

  function renderDetailStatsHtml(s) {
    return (
      '<div class="opp-detail-stat win"><b>' + s.wins + '</b><span>Victorias</span></div>' +
      '<div class="opp-detail-stat draw"><b>' + s.draws + '</b><span>Tablas</span></div>' +
      '<div class="opp-detail-stat loss"><b>' + s.losses + '</b><span>Derrotas</span></div>' +
      '<div class="opp-detail-stat"><b>' + s.winRate + '%</b><span>Win Rate</span></div>'
    );
  }

  function renderDetailSummaryHtml(s, display) {
    var fmt = function (label, val) {
      return '<div class="opp-detail-row"><span>' + escapeHtml(label) + '</span><b>' + escapeHtml(String(val)) + '</b></div>';
    };
    return (
      '<div class="opp-detail-summary">' +
        fmt('Oponente', display) +
        fmt('Partidas', s.total) +
        fmt('Resultados', s.wins + 'V / ' + s.draws + 'T / ' + s.losses + 'D') +
        fmt('Win Rate', s.winRate + '%') +
      '</div>'
    );
  }

  function sortGamesByDateDesc(games) {
    return (games || []).slice().sort(function (a, b) {
      var da = a && a.d ? new Date(a.d).getTime() : 0;
      var db = b && b.d ? new Date(b.d).getTime() : 0;
      return db - da;
    });
  }

  function renderGamesListHtml(games) {
    var recent = sortGamesByDateDesc(games).slice(0, 50);
    if (!recent.length) {
      return '<div class="opp-games-empty">Sin partidas registradas</div>';
    }
    return recent.map(function (g) {
      var lw = g.lw === undefined ? null : (g.lw ? 'win' : 'loss');
      if (g.res === '1/2-1/2') lw = 'draw';
      var label = lw === 'win' ? 'V' : (lw === 'draw' ? 'T' : 'D');
      var cls = lw === 'win' ? 'win' : (lw === 'draw' ? 'draw' : 'loss');
      var date = '';
      if (g.d) { try { date = new Date(g.d).toLocaleDateString('es', { day: '2-digit', month: 'short', year: '2-digit' }); } catch (e) {} }
      var opp = String(g.opp || 'Rival');
      var diff = g.dif ? String(g.dif) : '';
      return '<div class="opp-game-row">' +
        '<span class="opp-game-badge ' + cls + '">' + label + '</span>' +
        '<span class="opp-game-info"><b>' + escapeHtml(opp) + '</b>' +
          '<small>' + escapeHtml(String(g.t || '')) + (date ? ' · ' + escapeHtml(date) : '') + (diff ? ' · ' + escapeHtml(diff) : '') +
            ' · ' + (parseInt(g.n, 10) || 0) + ' movs.</small>' +
        '</span>' +
        '<span class="opp-game-result">' + escapeHtml(String(g.res || '')) + '</span>' +
      '</div>';
    }).join('');
  }

  function gameCardForBoard(record) {
    record = record || {};
    record.lw = record.myResult === 'win';
    if (record.myResult === 'draw') record.lw = 'draw';
    record.opp = record.opponentName || record.opp || 'Rival';
    record.t = record.mode === 'online' ? 'En línea' : 'vs IA';
    record.n = Array.isArray(record.movesSan) ? record.movesSan.length : (record.moves | 0) || 0;
    record.res = record.result || '';
    record.d = record.date || '';
    record.dif = record.mode === 'ai' ? 'IA' : (record.mode === 'online' ? 'En línea' : '');
    return record;
  }

  function setAvatarImage(el, photo, display) {
    if (!el) return;
    if (photo) {
      el.style.backgroundImage = 'url("' + photo + '")';
      el.textContent = '';
      el.classList.add('has-photo');
    } else {
      el.style.backgroundImage = '';
      el.textContent = String(display || 'R').charAt(0).toUpperCase();
      el.classList.remove('has-photo');
    }
  }

  function stockfishAvatarUrl() {
    return 'assets/img/stockfish.png';
  }

  function wireOpponentDetailButton() {
    var btn = document.getElementById('btn-opp-detail');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var small = document.getElementById('opponent-profile-modal');
      var detail = document.getElementById('opponent-detail-modal');
      if (small) small.classList.remove('show');
      if (detail) detail.classList.add('show');
    });
    var back = document.getElementById('btn-opp-detail-back');
    if (back) {
      back.addEventListener('click', function () {
        var small = document.getElementById('opponent-profile-modal');
        var detail = document.getElementById('opponent-detail-modal');
        if (detail) detail.classList.remove('show');
        if (small) small.classList.add('show');
      });
    }
  }

  function fillOpponentModals(display, photo, subtitle, games) {
    var name = document.getElementById('opp-name');
    var sub = document.getElementById('opp-sub');
    var avatar = document.getElementById('opp-avatar');
    var stats = document.getElementById('opp-stats');
    var gamesList = document.getElementById('opp-games-list');
    var btnDetail = document.getElementById('btn-opp-detail');

    var dAvatar = document.getElementById('opp-detail-avatar');
    var dName = document.getElementById('opp-detail-name');
    var dSub = document.getElementById('opp-detail-sub');
    var dStats = document.getElementById('opp-detail-stats');
    var dGames = document.getElementById('opp-detail-games');
    var dSummary = document.getElementById('opp-detail-summary');

    if (name) name.textContent = display;
    if (sub) sub.textContent = subtitle;
    if (dName) dName.textContent = display;
    if (dSub) dSub.textContent = subtitle;

    setAvatarImage(avatar, photo, display);
    setAvatarImage(dAvatar, photo, display);

    var s = computeWinLossDraw(games);
    if (stats) stats.innerHTML = renderStatsHtml(s);
    if (dStats) dStats.innerHTML = renderDetailStatsHtml(s);
    if (dSummary) dSummary.innerHTML = renderDetailSummaryHtml(s, display);
    if (dGames) dGames.innerHTML = renderGamesListHtml((games || []).map(function (g) { return g && g.lw !== undefined ? g : gameCardForBoard(g); }));
    if (gamesList) gamesList.innerHTML = renderGamesListHtml((games || []).map(function (g) { return g && g.lw !== undefined ? g : gameCardForBoard(g); }));

    // "Ver perfil detallado" solo si NO es Stockfish
    if (btnDetail) btnDetail.classList.toggle('hidden', isStockfishName(display));
  }

  // Trofeos visibles para quien visita este perfil (datos compartidos por red)
  function renderRemoteTrophies(elId, trophyIds) {
    var box = document.getElementById(elId);
    if (!box) return;
    var earned = {};
    (Array.isArray(trophyIds) ? trophyIds : []).forEach(function (id) { earned[String(id)] = true; });
    var html = TROPHY_CATALOG.map(function (t) {
      var got = !!earned[t.id];
      return '<span class="opp-trophy-chip' + (got ? ' earned' : ' locked') + '" title="' + escapeHtml(t.name + ' — ' + t.desc) + '" style="--trophy-color:' + escapeHtml(t.color || '#c9b458') + '">' +
        '<span class="opp-trophy-ico" aria-hidden="true">' + trophyIcon(t.icon) + '</span>' +
        '<span>' + escapeHtml(t.name) + '</span></span>';
    }).join('');
    box.innerHTML = html || '<p class="muted">Sin trofeos compartidos.</p>';
  }

  // ================= Perfil del rival (datos recibidos por red) =================
  function openOpponentProfileRemote(remote) {
    remote = remote || {};
    var display = String(remote.name || 'Rival').trim() || 'Rival';
    var photo = remote.photo || null;
    // Determinar si el oponente es motor
    var subtitle = /^stockfish$/i.test(display) ? 'Motor de ajedrez' : (remote.handle ? ('@' + remote.handle) : 'Rival en línea');
    if (remote.member === true) subtitle += ' · Miembro fiel B-Chess';
    var games = Array.isArray(remote.games) ? remote.games : [];
    fillOpponentModals(display, photo, subtitle, games);
    renderRemoteTrophies('opp-trophies', remote.trophies);
    renderRemoteTrophies('opp-detail-trophies', remote.trophies);
    var modal = document.getElementById('opponent-profile-modal');
    if (modal) modal.classList.add('show');
    wireOpponentDetailButton();
  }

  function openOpponentProfile(name) {
    var display = String(name == null ? '' : name).trim() || 'Rival';
    var isEngine = isStockfishName(display);
    var profile = getProfile();
    var games = getGames();
    var hisGames = [];

    if (isEngine) {
      // Todos los juegos vs IA (modo 'ai'), o vs Stockfish explícitamente
      hisGames = games.filter(function (g) { return g.mode === 'ai'; });
    } else {
      hisGames = games.filter(function (g) {
        if (!g) return false;
        var opponent = g.localColor === 'w' ? g.black : g.white;
        return String(opponent).trim() === display;
      });
    }

    // Foto: Stockfish → icono del motor; humano → null (sin foto conocida)
    var photo = isEngine ? stockfishAvatarUrl() : null;
    var subtitle = isEngine ? 'Motor de ajedrez' : 'Rival en línea';
    fillOpponentModals(display, photo, subtitle, hisGames);
    renderRemoteTrophies('opp-trophies', []);
    renderRemoteTrophies('opp-detail-trophies', []);
    var modal = document.getElementById('opponent-profile-modal');
    if (modal) modal.classList.add('show');
    wireOpponentDetailButton();
  }

  // ================= Wiring =================
  // ===== Importar historial (B-Chess / GM-3000 / GM-2000 / PGN) =====
  function normalizeImportedRecord(r) {
    if (!r || typeof r !== 'object') return null;
    var white = r.white || r.whitePlayer || r.playerWhite || r.blancas || (r.players && r.players.w) || 'Blancas';
    var black = r.black || r.blackPlayer || r.playerBlack || r.negras || (r.players && r.players.b) || 'Negras';
    var result = String(r.result || r.resultado || (r.winner === 'w' ? '1-0' : (r.winner === 'b' ? '0-1' : '1/2-1/2')) || '1/2-1/2');
    if (/^(1-0|w|white|blancas)$/i.test(result)) result = '1-0';
    else if (/^(0-1|b|black|negras)$/i.test(result)) result = '0-1';
    else result = '1/2-1/2';
    var winner = result === '1-0' ? 'w' : (result === '0-1' ? 'b' : null);
    var localColor = r.localColor || r.myColor || (winner ? (winner === 'w' ? 'b' : 'w') : 'w');
    if (localColor !== 'w' && localColor !== 'b') localColor = 'w';
    // Sin color explicito: deducirlo comparando White/Black con tu nombre o @handle
    if (!r.localColor && !r.myColor) {
      try {
        var prof = getProfile();
        var cands = [prof.name, String(prof.handle || '').replace(/^@/, '')]
          .map(function (x) { return String(x || '').toLowerCase().trim(); })
          .filter(function (x) { return x.length > 1; });
        var wl = String(white).toLowerCase(), bl = String(black).toLowerCase();
        if (cands.some(function (c) { return bl.indexOf(c) !== -1; })) localColor = 'b';
        else if (cands.some(function (c) { return wl.indexOf(c) !== -1; })) localColor = 'w';
      } catch (e) {}
    }
    var myResult = r.myResult || (winner ? (localColor === winner ? 'win' : 'loss') : 'draw');
    // Anotacion y control de tiempo desde el propio PGN
    var pgnRaw = String(r.pgn || '');
    var ann = r.annotation || '';
    if (!ann) { var am = pgnRaw.match(/\{([^%}][^}]*)\}/); if (am) ann = am[1].trim(); }
    var initialTimeMs = r.initialTimeMs || 0, incrementMs = r.incrementMs || 0;
    var tc = pgnRaw.match(/\[TimeControl\s+"([^"]+)"\]/);
    if (tc && tc[1] && tc[1] !== '-') {
      var tp = tc[1].split('+');
      initialTimeMs = (parseInt(tp[0], 10) || 0) * 1000;
      incrementMs = (parseInt(tp[1], 10) || 0) * 1000;
    }
    return {
      id: r.id || ('imp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)),
      white: String(white), black: String(black), result: result,
      localColor: localColor, myResult: myResult,
      mode: r.mode === 'online' ? 'online' : 'ai',
      date: r.date || r.fecha || r.playedAt || new Date().toISOString(),
      finalFen: r.finalFen || r.fen || null,
      pgn: r.pgn || null,
      initialTimeMs: initialTimeMs,
      incrementMs: incrementMs,
      annotation: ann,
      favorite: r.favorite === true,
      favoriteNote: r.favoriteNote || ''
    };
  }

  function parseImportedHistory(text) {
    var raw = String(text == null ? '' : text).trim();
    if (!raw) return [];
    var data = null;
    try { data = JSON.parse(raw); } catch (e) {
      var a = raw.indexOf('['), b = raw.lastIndexOf(']');
      if (a >= 0 && b > a) { try { data = JSON.parse(raw.slice(a, b + 1)); } catch (e2) {} }
      if (data == null) {
        var c = raw.indexOf('{'), d = raw.lastIndexOf('}');
        if (c >= 0 && d > c) { try { data = JSON.parse(raw.slice(c, d + 1)); } catch (e3) {} }
      }
    }
    var list = [];
    if (Array.isArray(data)) list = data;
    else if (data && typeof data === 'object') {
      var keys = ['games', 'history', 'partidas', 'GAMES', 'History', 'chess_tournamentGameLogV1', 'chess_pgnLibrary', 'gm2000-stats', 'records', 'list'];
      keys.forEach(function (k) {
        var v = data[k];
        if (Array.isArray(v)) list = list.concat(v);
        else if (v && typeof v === 'object' && Array.isArray(v.games)) list = list.concat(v.games);
      });
      if (!list.length && (data.white || data.black || data.fen || data.result)) list = [data];
    }
    if (!list.length && /(\[Event|\[White|\d+\.\s*[NQRBPK])/.test(raw)) {
      raw.split(/\s*(?=\[Event)/).forEach(function (chunk) {
        if (!chunk.trim()) return;
        var g = function (name) {
          var m = chunk.match(new RegExp('\\[' + name + '\\s+"([^"]+)"\\]'));
          return m ? m[1] : null;
        };
        list.push({
          white: g('White') || g('Player1') || 'Blancas',
          black: g('Black') || g('Player2') || 'Negras',
          result: g('Result') || '1/2-1/2',
          date: g('Date') || new Date().toISOString(),
          pgn: chunk.trim(), mode: 'ai'
        });
      });
    }
    return list.map(normalizeImportedRecord).filter(Boolean);
  }

  function importedDedupe(records) {
    var existing = getGames();
    var seen = {};
    existing.forEach(function (g) {
      seen[(g.white || '') + '|' + (g.black || '') + '|' + (g.result || '') + '|' + (g.date || '')] = true;
      if (g.id) seen['id:' + g.id] = true;
    });
    var fresh = [];
    records.forEach(function (r) {
      var key = r.white + '|' + r.black + '|' + r.result + '|' + r.date;
      if (seen[key] || seen['id:' + r.id]) return;
      seen[key] = true; seen['id:' + r.id] = true;
      fresh.push(r);
    });
    return fresh;
  }

  var importState = { records: [], fresh: [] };
  function refreshImportPreview() {
    var prev = document.getElementById('import-preview');
    var confirm = document.getElementById('import-confirm');
    if (!prev || !confirm) return;
    prev.textContent = importState.records.length
      ? importState.records.length + ' partidas detectadas · ' + importState.fresh.length + ' nuevas (' + (importState.records.length - importState.fresh.length) + ' duplicadas)'
      : 'No se detectaron partidas en ese contenido.';
    confirm.disabled = importState.fresh.length === 0;
    confirm.textContent = 'Importar ' + importState.fresh.length + ' partidas';
  }
  function setImportSource(text) {
    importState.records = parseImportedHistory(text);
    importState.fresh = importedDedupe(importState.records);
    refreshImportPreview();
  }
  function openImportModal() {
    var modal = document.getElementById('import-history-modal');
    if (!modal) return;
    if (!modal.dataset.bound) {
      modal.dataset.bound = '1';
      var tabs = document.getElementById('import-tabs');
      if (tabs) tabs.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-mode]'); if (!b) return;
        Array.prototype.forEach.call(tabs.querySelectorAll('button'), function (x) { x.classList.toggle('selected', x === b); });
        ['file', 'ours', 'paste'].forEach(function (m) {
          var pane = document.getElementById('import-pane-' + m);
          if (pane) pane.classList.toggle('hidden', m !== b.dataset.mode);
        });
        setImportSource(b.dataset.mode === 'ours' ? (document.getElementById('import-ours') || {}).value || ''
          : (b.dataset.mode === 'paste' ? (document.getElementById('import-paste') || {}).value || '' : ''));
      });
      var file = document.getElementById('import-file');
      if (file) file.addEventListener('change', function () {
        var f = file.files && file.files[0]; if (!f) return;
        var reader = new FileReader();
        reader.onload = function () { setImportSource(String(reader.result || '')); };
        reader.readAsText(f);
      });
      ['import-ours', 'import-paste'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.addEventListener('input', function () { setImportSource(el.value); });
      });
      var cancel = document.getElementById('import-cancel');
      if (cancel) cancel.addEventListener('click', function () { modal.classList.remove('show'); });
      var confirm = document.getElementById('import-confirm');
      if (confirm) confirm.addEventListener('click', function () {
        if (!importState.fresh.length) return;
        var games = getGames();
        importState.fresh.forEach(function (r) { games.unshift(r); });
        saveGames(games);
        modal.classList.remove('show');
        renderGrid(document.getElementById('profile-games-grid'), document.getElementById('profile-empty'), filters.profile);
        if (document.getElementById('history-grid')) renderGrid(document.getElementById('history-grid'), document.getElementById('history-empty'), 'all');
        refreshProfile();
        if (window.showToast) window.showToast(importState.fresh.length + ' partidas importadas');
      });
    }
    importState.records = []; importState.fresh = [];
    refreshImportPreview();
    modal.classList.add('show');
  }

  function init() {
    bindFilterGroup('profile-filters', 'profile', refreshProfile);
    bindFilterGroup('history-filters', 'history', refreshHistory);
    bindViewToggle();
    // Registro de usuarios: yo (con ID propio) + rivales del historial
    try { seedUsersFromHistory(); } catch (e) {}

    // Barra superior al arrancar: foto y nombre del perfil guardado
    try {
      var p0 = getProfile();
      renderAvatar(document.getElementById('top-avatar'), p0);
      var th0 = document.getElementById('top-profile-handle');
      if (th0) th0.textContent = p0.name || p0.handle || 'Jugador';
    } catch (e) {}

    var tabGames = document.getElementById('profile-tab-games');
    var tabFav = document.getElementById('profile-tab-favorites');
    var tabStats = document.getElementById('profile-tab-stats');
    var tabTrophies = document.getElementById('profile-tab-trophies');
    if (tabGames) tabGames.addEventListener('click', function () { setProfileTab('games'); });
    if (tabFav) tabFav.addEventListener('click', function () { setProfileTab('favorites'); });
    if (tabStats) tabStats.addEventListener('click', function () { setProfileTab('stats'); });
    if (tabTrophies) tabTrophies.addEventListener('click', function () { setProfileTab('trophies'); });

    // Editar perfil
    var editBtn = document.getElementById('btn-edit-profile');
    var editModal = document.getElementById('profile-edit-modal');
    var avatarPreview = document.getElementById('edit-avatar-preview');
    var avatarInput = document.getElementById('edit-avatar-input');
    var pendingAvatar = undefined;

    function openEdit() {
      var p = getProfile();
      document.getElementById('edit-handle').value = p.handle;
      document.getElementById('edit-bio').value = p.bio || '';
      pendingAvatar = undefined;
      if (!avatarPreview) {
        console.warn('[profile] openEdit: edit-avatar-preview element not found');
      }
      renderAvatar(avatarPreview, p);
      editModal.classList.add('show');
    }

    if (editBtn) editBtn.addEventListener('click', openEdit);
    // Avatares B-Chess (recortados de las hojas en la raíz del proyecto)
    // Solo clásicos medievales: se excluyen del selector los obispos sheet1-4 y sheet2-4
    // (motivo religioso). Sus archivos se conservan para quien ya los tenga como avatar.
    var AVATAR_PRESETS = ['sheet1-1', 'sheet1-2', 'sheet1-3', 'sheet1-5', 'sheet1-6', 'sheet1-7', 'sheet1-8',
      'sheet2-1', 'sheet2-2', 'sheet2-3', 'sheet2-5', 'sheet2-6']
      .map(function (n) { return 'assets/img/avatars/' + n + '.webp'; });
    AVATAR_PRESETS.push('assets/img/avatars/anime.webp');
    var presetsBox = document.getElementById('edit-avatar-presets');
    if (presetsBox) {
      AVATAR_PRESETS.forEach(function (src) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'avatar-preset-btn';
        b.title = 'Usar este avatar';
        b.setAttribute('aria-label', 'Usar este avatar');
        var im = document.createElement('img');
        im.src = src; im.alt = ''; im.loading = 'lazy';
        b.appendChild(im);
        b.addEventListener('click', function () {
          pendingAvatar = src;
          renderAvatar(avatarPreview, {
            name: (document.getElementById('edit-handle').value || 'J'),
            handle: '', bio: '', avatar: src
          });
          presetsBox.querySelectorAll('.avatar-preset-btn').forEach(function (x) { x.classList.remove('selected'); });
          b.classList.add('selected');
        });
        presetsBox.appendChild(b);
      });
    }
    if (avatarInput) avatarInput.addEventListener('change', function () {
      var file = this.files && this.files[0];
      if (!file) return;
      openCropper(file, function (dataUrl) {
        pendingAvatar = dataUrl;
        renderAvatar(avatarPreview, {
          name: (document.getElementById('edit-handle').value || 'J'),
          handle: '', bio: '', avatar: dataUrl
        });
      });
    });
    var cancelEdit = document.getElementById('btn-cancel-profile');
    if (cancelEdit) cancelEdit.addEventListener('click', function () { editModal.classList.remove('show'); });

    var saveEdit = document.getElementById('btn-save-profile');
    if (saveEdit) saveEdit.addEventListener('click', function () {
      try {
        var p = getProfile();
        var handle = cleanHandle(document.getElementById('edit-handle').value || '');
        p.handle = handle || 'jugador';
        p.bio = (document.getElementById('edit-bio').value || '').trim();
        if (pendingAvatar !== undefined) p.avatar = pendingAvatar;
        saveProfile(p);
        editModal.classList.remove('show');
        refreshProfile();
        // La vista previa del modal siempre muestra la foto actual
        if (avatarPreview) renderAvatar(avatarPreview, p);
        if (window.showToast) window.showToast('Perfil guardado');
      } catch (e) {
        console.error('Error saving profile:', e);
        if (window.showToast) window.showToast('Error al guardar perfil');
      }
    });

    // Cropper
    var cropStage = document.getElementById('cropper-stage');
    var cropSlider = document.getElementById('cropper-zoom');
    if (cropSlider) cropSlider.addEventListener('input', function () {
      cropZoom = Math.max(1, parseFloat(this.value) / 100 || 1);
      cropClamp();
      cropDraw();
    });
    if (cropStage) {
      var dragging = false, lastX = 0, lastY = 0;
      cropStage.addEventListener('pointerdown', function (e) {
        if (!cropImg) return;
        dragging = true; lastX = e.clientX; lastY = e.clientY;
        try { cropStage.setPointerCapture(e.pointerId); } catch (err) {}
      });
      cropStage.addEventListener('pointermove', function (e) {
        if (!dragging || !cropImg) return;
        cropOffset.x += e.clientX - lastX;
        cropOffset.y += e.clientY - lastY;
        lastX = e.clientX; lastY = e.clientY;
        cropClamp();
        cropDraw();
      });
      function endDrag() { dragging = false; }
      cropStage.addEventListener('pointerup', endDrag);
      cropStage.addEventListener('pointercancel', endDrag);
      cropStage.addEventListener('wheel', function (e) {
        if (!cropImg) return;
        e.preventDefault();
        var delta = e.deltaY < 0 ? 0.08 : -0.08;
        cropZoom = Math.max(1, Math.min(3.2, cropZoom + delta));
        if (cropSlider) cropSlider.value = String(Math.round(cropZoom * 100));
        cropClamp();
        cropDraw();
      }, { passive: false });
    }
    var cropCancel = document.getElementById('btn-crop-cancel');
    if (cropCancel) cropCancel.addEventListener('click', closeCropper);
    var cropApply = document.getElementById('btn-crop-apply');
    if (cropApply) cropApply.addEventListener('click', function () {
      var datum = cropResult();
      var modal = document.getElementById('avatar-cropper-modal');
      if (datum && modal && typeof modal._onDone === 'function') modal._onDone(datum);
      closeCropper();
    });

    // Modal de partida guardada
    var sgClose = document.getElementById('sg-close');
    if (sgClose) sgClose.addEventListener('click', closeSavedGame);
    var sgCopy = document.getElementById('sg-copy');
    if (sgCopy) sgCopy.addEventListener('click', function () {
      if (!currentSavedGame) return;
      var text = currentSavedGame.pgn || '';
      var done = function () { if (window.showToast) window.showToast('PGN copiado al portapapeles'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, done);
      } else { if (window.showToast) window.showToast('PGN copiado'); }
    });
    var sgDownload = document.getElementById('sg-download');
    if (sgDownload) sgDownload.addEventListener('click', function () {
      if (currentSavedGame) downloadPgn(currentSavedGame);
    });
    var sgReview = document.getElementById('sg-review');
    if (sgReview) sgReview.addEventListener('click', function () {
      if (currentSavedGame && window.BCHESS_OPEN_SAVED_GAME) {
        var record = currentSavedGame;
        closeSavedGame();
        window.BCHESS_OPEN_SAVED_GAME(record);
      }
    });
    var sgAnalyze = document.getElementById('sg-analyze');
    if (sgAnalyze) sgAnalyze.addEventListener('click', function () {
      if (!currentSavedGame) return;
      var record = currentSavedGame;
      closeSavedGame();
      if (window.BCHESS_ANALYZE_SAVED_GAME) window.BCHESS_ANALYZE_SAVED_GAME(record);
      else if (window.BCHESS_OPEN_SAVED_GAME) window.BCHESS_OPEN_SAVED_GAME(record);
    });

    var oppClose = document.getElementById('opp-close');
    if (oppClose) oppClose.addEventListener('click', function () {
      var modal = document.getElementById('opponent-profile-modal');
      if (modal) modal.classList.remove('show');
    });

    // Reset stats button
    var resetStats = document.getElementById('btn-reset-stats');
    if (resetStats) resetStats.addEventListener('click', function () {
      var doReset = function () {
        localStorage.removeItem('bchess-v2-games');
        localStorage.removeItem('bchess-v2-profile');
        // Reiniciar perfil por defecto
        var def = { handle: '@jugador', name: 'jugador', bio: '', avatar: null };
        localStorage.setItem('bchess-v2-profile', JSON.stringify(def));
        if (window.showToast) window.showToast('Estadísticas y historial borrados');
        refreshProfile();
        refreshHistory();
        if (window.BCHESS_STATS) window.BCHESS_STATS.render([], def);
      };
      if (window.BCHESS_PROFILE && window.BCHESS_PROFILE.isHistoryPasswordEnabled && window.BCHESS_PROFILE.isHistoryPasswordEnabled()) {
        if (window.BCHESS_PROFILE.openHistoryPasswordModal) {
          window.BCHESS_PROFILE.openHistoryPasswordModal(doReset);
        } else {
          // Fallback si no está disponible
          if (confirm('Esto borrará TODAS las partidas guardadas y reiniciará las estadísticas. ¿Continuar?')) doReset();
        }
      } else {
        if (confirm('Esto borrará TODAS las partidas guardadas y reiniciará las estadísticas. ¿Continuar?')) doReset();
      }
    });

    // Cerrar modales al pulsar fuera
    ['saved-game-modal', 'profile-edit-modal', 'rail-modal', 'avatar-cropper-modal', 'opponent-profile-modal', 'fav-note-modal', 'import-history-modal'].forEach(function (id) {
      var modal = document.getElementById(id);
      if (!modal) return;
      modal.addEventListener('click', function (e) {
        if (e.target === modal) modal.classList.remove('show');
      });
    });

    // Botón de importar historial
    var importBtn = document.getElementById('btn-import-history');
    if (importBtn) importBtn.addEventListener('click', openImportModal);
  }

  // ===== Seguridad: contraseña para borrar historial =====
  var HISTORY_PASSWORD_KEY = 'bchess-v2-history-password';
  var HISTORY_RECOVERY_KEY = 'bchess-v2-history-recovery';
  var HISTORY_PASSWORD_ENABLED_KEY = 'bchess-v2-history-password-enabled';

  // Hash simple pero suficiente para localStorage (no es para servidores)
  function hashPassword(password) {
    var hash = 0;
    for (var i = 0; i < password.length; i++) {
      var chr = password.charCodeAt(i);
      hash = ((hash << 5) - hash) + chr;
      hash |= 0;
    }
    return hash.toString(16);
  }

  // Generar frase de recuperación de 12 palabras (estilo BIP39 simplificado)
  var WORDLIST = ['abaco','banco','cielo','dulce','etapa','fuego','girar','hielo','jugar','llave','marco','nube','ojo','paso','queso','raton','silla','tigre','universo','vela','xilofono','yerno','zorro','amigo','brazo','casa','diente','espejo','flor','grano','hoja','isla','jardin','kilo','luz','mesa','nido','oso','puerta','quito','rio','sol','taza','unir','viento','wifi','xenon','yoga','zapato','arena','bolsa','carta','dedo','equipo','fuerza','gente','humo','idea','juez','koala','lobo','monte','nuez','ola','paz','quemado','ruta','sombra','tiempo','usar','vaca','web','xenofobo','yate','zumba'];
  function generateRecoveryPhrase() {
    var words = [];
    for (var i = 0; i < 12; i++) {
      words.push(WORDLIST[Math.floor(Math.random() * WORDLIST.length)]);
    }
    return words.join(' ');
  }

  function hashRecoveryPhrase(phrase) {
    return hashPassword(phrase.toLowerCase().trim().replace(/\s+/g, ' '));
  }

  function isHistoryPasswordEnabled() {
    return localStorage.getItem(HISTORY_PASSWORD_ENABLED_KEY) === 'true';
  }

  function getStoredPasswordHash() {
    return localStorage.getItem(HISTORY_PASSWORD_KEY) || '';
  }

  function getStoredRecoveryHash() {
    return localStorage.getItem(HISTORY_RECOVERY_KEY) || '';
  }

  function setHistoryPassword(password, recoveryPhrase) {
    localStorage.setItem(HISTORY_PASSWORD_KEY, hashPassword(password));
    localStorage.setItem(HISTORY_RECOVERY_KEY, hashRecoveryPhrase(recoveryPhrase));
    localStorage.setItem(HISTORY_PASSWORD_ENABLED_KEY, 'true');
  }

  function clearHistoryPassword() {
    localStorage.removeItem(HISTORY_PASSWORD_KEY);
    localStorage.removeItem(HISTORY_RECOVERY_KEY);
    localStorage.setItem(HISTORY_PASSWORD_ENABLED_KEY, 'false');
  }

  function verifyHistoryPassword(password) {
    return hashPassword(password) === getStoredPasswordHash();
  }

  function verifyRecoveryPhrase(phrase) {
    return hashRecoveryPhrase(phrase) === getStoredRecoveryHash();
  }

  // Modal de confirmación con contraseña
  function openHistoryPasswordModal(onConfirm) {
    var modal = document.getElementById('history-password-modal');
    if (!modal) return;
    var input = document.getElementById('history-password-input');
    var hint = document.getElementById('history-password-hint');
    var confirmBtn = document.getElementById('history-password-confirm-btn');
    var cancelBtn = document.getElementById('history-password-cancel');
    var recoveryBtn = document.getElementById('history-password-recovery');
    
    input.value = '';
    hint.classList.add('hidden');
    modal.classList.add('show');
    input.focus();
    
    function close() {
      modal.classList.remove('show');
      cleanup();
    }
    
    function cleanup() {
      confirmBtn.removeEventListener('click', onConfirmClick);
      cancelBtn.removeEventListener('click', close);
      recoveryBtn.removeEventListener('click', onRecoveryClick);
      input.removeEventListener('keydown', onKeydown);
    }
    
    function onConfirmClick() {
      var pwd = input.value;
      if (!pwd) { hint.textContent = 'Introduce la contraseña'; hint.classList.remove('hidden'); return; }
      if (verifyHistoryPassword(pwd)) {
        close();
        if (onConfirm) onConfirm();
      } else {
        hint.textContent = 'Contraseña incorrecta';
        hint.classList.remove('hidden');
        input.value = '';
        input.focus();
      }
    }
    
    function onRecoveryClick() {
      close();
      openHistoryRecoveryModal(onConfirm);
    }
    
    function onKeydown(e) {
      if (e.key === 'Enter') onConfirmClick();
      if (e.key === 'Escape') close();
    }
    
    confirmBtn.addEventListener('click', onConfirmClick);
    cancelBtn.addEventListener('click', close);
    recoveryBtn.addEventListener('click', onRecoveryClick);
    input.addEventListener('keydown', onKeydown);
  }

  // Modal de recuperación con frase maestra
  function openHistoryRecoveryModal(onConfirm) {
    var modal = document.getElementById('history-recovery-modal');
    if (!modal) return;
    var input = document.getElementById('history-recovery-input');
    var errorEl = document.getElementById('history-recovery-error');
    var confirmBtn = document.getElementById('history-recovery-confirm');
    var cancelBtn = document.getElementById('history-recovery-cancel');
    
    input.value = '';
    errorEl.classList.add('hidden');
    modal.classList.add('show');
    input.focus();
    
    function close() {
      modal.classList.remove('show');
      cleanup();
    }
    
    function cleanup() {
      confirmBtn.removeEventListener('click', onConfirmClick);
      cancelBtn.removeEventListener('click', close);
      input.removeEventListener('keydown', onKeydown);
    }
    
    function onConfirmClick() {
      var phrase = input.value.trim();
      if (!phrase) { errorEl.textContent = 'Introduce la frase de recuperación'; errorEl.classList.remove('hidden'); return; }
      if (verifyRecoveryPhrase(phrase)) {
        close();
        if (onConfirm) onConfirm();
      } else {
        errorEl.textContent = 'Frase de recuperación incorrecta';
        errorEl.classList.remove('hidden');
        input.value = '';
        input.focus();
      }
    }
    
    function onKeydown(e) {
      if (e.key === 'Enter') onConfirmClick();
      if (e.key === 'Escape') close();
    }
    
    confirmBtn.addEventListener('click', onConfirmClick);
    cancelBtn.addEventListener('click', close);
    input.addEventListener('keydown', onKeydown);
  }

  // UI de configuración de contraseña en Ajustes
  function initHistoryPasswordUI() {
    var toggle = document.getElementById('toggle-history-password');
    var setup = document.getElementById('history-password-setup');
    var change = document.getElementById('history-password-change');
    var saveBtn = document.getElementById('btn-history-password-save');
    var changeBtn = document.getElementById('btn-history-password-change');
    var removeBtn = document.getElementById('btn-history-password-remove');
    var newInput = document.getElementById('history-password-new');
    var confirmInput = document.getElementById('history-password-confirm');
    var recoveryP = document.getElementById('history-recovery-phrase');
    
    function updateUI() {
      var enabled = isHistoryPasswordEnabled();
      if (toggle) {
        toggle.classList.toggle('on', enabled);
        toggle.setAttribute('aria-checked', enabled);
        toggle.textContent = enabled ? 'ON' : 'OFF';
      }
      if (enabled) {
        if (setup) setup.classList.add('hidden');
        if (change) change.classList.remove('hidden');
      } else {
        if (setup) setup.classList.remove('hidden');
        if (change) change.classList.add('hidden');
      }
    }
    
    if (toggle) {
      toggle.addEventListener('click', function () {
        var willEnable = !isHistoryPasswordEnabled();
        if (willEnable) {
          // Al activar, mostrar setup para crear contraseña
          updateUI();
        } else {
          // Al desactivar, pedir confirmación
          if (confirm('¿Eliminar la protección por contraseña?')) {
            clearHistoryPassword();
            updateUI();
          } else {
            toggle.classList.add('on');
            toggle.setAttribute('aria-checked', 'true');
            toggle.textContent = 'ON';
          }
        }
      });
    }
    
    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        var pwd = newInput.value;
        var conf = confirmInput.value;
        if (!pwd || pwd.length < 4) { alert('La contraseña debe tener al menos 4 caracteres'); return; }
        if (pwd !== conf) { alert('Las contraseñas no coinciden'); return; }
        var phrase = generateRecoveryPhrase();
        setHistoryPassword(pwd, phrase);
        newInput.value = '';
        confirmInput.value = '';
        if (recoveryP) {
          recoveryP.textContent = 'Aviso: Frase de recuperación (guárdala en lugar seguro, solo se muestra una vez):\n' + phrase;
          recoveryP.classList.remove('hidden');
        }
        updateUI();
        if (window.showToast) window.showToast('Contraseña guardada. Frase de recuperación generada.');
      });
    }
    
    if (changeBtn) {
      changeBtn.addEventListener('click', function () {
        if (setup) setup.classList.remove('hidden');
        if (change) change.classList.add('hidden');
        if (recoveryP) recoveryP.classList.add('hidden');
        newInput.value = '';
        confirmInput.value = '';
      });
    }
    
    if (removeBtn) {
      removeBtn.addEventListener('click', function () {
        if (confirm('¿Eliminar la contraseña de protección? El historial podrá borrarse sin contraseña.')) {
          clearHistoryPassword();
          if (recoveryP) recoveryP.classList.add('hidden');
          updateUI();
        }
      });
    }
    
    updateUI();
  }

  // Llamar initHistoryPasswordUI cuando se rendericen los ajustes
  var originalRenderSettingsUI = window.renderSettingsUI;
  if (typeof originalRenderSettingsUI === 'function') {
    window.renderSettingsUI = function () {
      originalRenderSettingsUI();
      initHistoryPasswordUI();
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return {
    getProfile: getProfile,
    saveProfile: saveProfile,
    renderAvatar: renderAvatar,
    getGames: getGames,
    saveGame: saveGame,
    updateGame: updateGame,
    removeGame: removeGame,
    myResultFrom: myResultFrom,
    computeStats: computeStats,
    refreshProfile: refreshProfile,
    refreshHistory: refreshHistory,
    openSavedGame: openSavedGame,
    closeSavedGame: closeSavedGame,
    openOpponentProfile: openOpponentProfile,
    openOpponentProfileRemote: openOpponentProfileRemote,
    downloadPgn: downloadPgn,
    toggleFavorite: toggleFavorite,
    setCurrentSavedGame: setCurrentSavedGame,
    renderFavoritesGrid: renderFavoritesGrid,
    getFavoriteGames: getFavoriteGames,
    getCurrentSavedGame: getCurrentSavedGame,
    // Trofeos reales + insignia B-CHESS
    checkTrophies: checkTrophies,
    renderTrophies: renderTrophies,
    getEarnedTrophyIds: getEarnedTrophyIds,
    trophyCatalog: function () { return TROPHY_CATALOG.slice(); },
    renderBchessMemberBadge: renderBchessMemberBadge,
    isBchessMember: isBchessMember,
    isFaithfulMember: isFaithfulMember,
    // ELO local
    getLocalPlayerId: getLocalPlayerId,
    ensureLocalRatingPlayer: ensureLocalRatingPlayer,
    getLocalRatingInfo: getLocalRatingInfo,
    // Registro de usuarios (IDs propios compatibles con el móvil)
    ensureSelfUserId: ensureSelfUserId,
    registerUser: registerUser,
    listUsers: listUsers,
    getUserById: getUserById,
    findUserByName: findUserByName,
    shortUserId: shortUserId,
    seedUsersFromHistory: seedUsersFromHistory,
    exportUsers: exportUsers,
    importUsers: importUsers,
    importGames: importGames,
    // Seguridad historial
    isHistoryPasswordEnabled: isHistoryPasswordEnabled,
    verifyHistoryPassword: verifyHistoryPassword,
    verifyRecoveryPhrase: verifyRecoveryPhrase,
    openHistoryPasswordModal: openHistoryPasswordModal,
    openHistoryRecoveryModal: openHistoryRecoveryModal,
    setHistoryPassword: setHistoryPassword,
    clearHistoryPassword: clearHistoryPassword,
    initHistoryPasswordUI: initHistoryPasswordUI
  };
})();
