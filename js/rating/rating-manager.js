/**
 * B-Chess Rating Manager — Integración con la App
 * Maneja: onboarding, storage, UI, emparejamiento por rating
 * Carpeta: js/rating/
 */

window.BCHESS_RATING = (function () {
  'use strict';

  const STORAGE_KEY = 'bchess-rating-data';
  // Versión del esquema del rating. Al subir de versión se descarta el valor
  // anterior (arrastraba un ELO inventado) y se empieza a calibrar de cero.
  const SCHEMA = 2;
  // Punto de partida NEUTRO: máxima incertidumbre, sin regalar fuerza.
  const START_RATING = 1500;
  const START_RD = 350;
  // El bot tiene una fuerza FIJADA por el motor (skill/depth), así que su
  // incertidumbre es baja: eso permite que tu ELO converja de verdad.
  const BOT_RD = 30;

  // Instancia del motor Glicko-2
  var glicko = new Glicko2({
    tau: 0.5,
    rating: 1500,
    rd: 350,
    vol: 0.06
  });

  // Estado en memoria
  var players = new Map(); // userId -> Player
  var currentUserId = null;
  var matches = {}; // userId -> [{result, aiRating}] para el conteo real

  // Inicializar desde localStorage
  function init() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        // Esquema viejo: el rating guardado no es de fiar. Se descarta.
        if (data.schema !== SCHEMA) {
          localStorage.removeItem(STORAGE_KEY);
          return true;
        }
        if (data.players) {
          Object.entries(data.players).forEach(function (_ref) {
            var userId = _ref[0];
            var p = _ref[1];
            var player = glicko.makePlayer(p.rating, p.rd, p.vol);
            player.mu = glicko._ratingToMu(p.rating);
            player.phi = glicko._rdToPhi(p.rd);
            player.vol = p.vol;
            players.set(userId, player);
          });
        }
        matches = data.matches || {};
        currentUserId = data.currentUserId || null;
      }
    } catch (e) {
      console.warn('[rating] Error loading from storage:', e);
    }
    return true;
  }

  // Guardar en localStorage
  function save() {
    try {
      var data = {
        schema: SCHEMA,
        players: {},
        matches: matches,
        currentUserId: currentUserId
      };
      players.forEach(function (player, userId) {
        data.players[userId] = {
          rating: player.getRating(),
          rd: player.getRd(),
          vol: player.getVol()
        };
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.warn('[rating] Error saving to storage:', e);
    }
  }

  // ============ ONBOARDING ============

  // Crear jugador nuevo: punto neutro + incertidumbre máxima.
  // No se regala ningún ELO: el número saldrá de las partidas reales.
  function createPlayer(userId, difficulty) {
    var player = glicko.makePlayer(START_RATING, START_RD, 0.06);
    players.set(userId, player);
    if (!matches[userId]) matches[userId] = [];
    currentUserId = userId;
    save();
    return {
      rating: player.getRating(),
      rd: player.getRd(),
      displayRating: player.getDisplayRating()
    };
  }

  // Ver si usuario ya existe
  function hasPlayer(userId) {
    return players.has(userId);
  }

  // Crear o sobrescribir un jugador con valores concretos.
  // Útil para migrar el ELO guardado bajo otro identificador (@handle antiguo).
  function setPlayerRating(userId, rating, rd, vol) {
    if (!userId) return null;
    var r = Number(rating);
    if (!isFinite(r)) return null;
    var rdv = Math.max(30, Math.min(350, Number(rd) || 350));
    var volv = isFinite(Number(vol)) ? Number(vol) : 0.06;
    var player = glicko.makePlayer(r, rdv, volv);
    player.mu = glicko._ratingToMu(r);
    player.phi = glicko._rdToPhi(rdv);
    player.vol = volv;
    players.set(userId, player);
    if (!matches[userId]) matches[userId] = [];
    if (!currentUserId) currentUserId = userId;
    save();
    return getPlayerInfo(userId);
  }

  // Obtener jugador actual
  function getCurrentPlayer() {
    return currentUserId ? players.get(currentUserId) : null;
  }

  // Cambiar usuario actual
  function setCurrentUser(userId) {
    if (players.has(userId)) {
      currentUserId = userId;
      save();
      return true;
    }
    return false;
  }

  // ============ REGISTRO DE PARTIDAS ============

  // Registrar resultado de partida
  // result: 1 = playerA gana, 0.5 = tablas, 0 = playerB gana
  function recordGame(playerAId, playerBId, result) {
    var playerA = players.get(playerAId);
    var playerB = players.get(playerBId);
    
    if (!playerA || !playerB) {
      console.warn('[rating] Player not found for game recording');
      return false;
    }

    glicko.updateRatings([[playerA, playerB, result]]);
    save();
    
    return {
      playerA: getPlayerInfo(playerAId),
      playerB: getPlayerInfo(playerBId)
    };
  }

  // Registrar partida vs IA. El bot tiene fuerza fijada (RD bajo), así que cada
  // partida aporta información real; con RD alto el ELO se quedaba estancado.
  function recordGameVsAI(playerId, aiRating, result) {
    var player = players.get(playerId);
    if (!player) return false;

    // Jugador virtual de la IA con su fuerza fijada por el motor.
    var aiPlayer = glicko.makePlayer(aiRating, BOT_RD, 0.06);
    glicko.updateRatings([[player, aiPlayer, result]]);
    if (!matches[playerId]) matches[playerId] = [];
    matches[playerId].push({ result: result, aiRating: aiRating, at: Date.now() });
    // Historial acotado: no hace falta guardar miles de entradas.
    if (matches[playerId].length > 500) matches[playerId] = matches[playerId].slice(-500);
    save();

    return getPlayerInfo(playerId);
  }

  // ============ CONSULTAS ============

  function getPlayerInfo(userId) {
    var player = players.get(userId);
    if (!player) return null;
    var n = (matches[userId] || []).length;
    var rd = player.getRd();
    return {
      userId: userId,
      rating: player.getRating(),
      rd: rd,
      // Margen real de confianza: el número solo vale lo que vale su ±.
      margin: rd,
      games: n,
      vol: player.getVol(),
      displayRating: player.getDisplayRating(),
      // Se mantiene el nombre por compatibilidad; el estado real va en label.
      isProvisional: rd > 120,
      label: ratingLabel(rd)
    };
  }

  // Etiqueta honesta según el margen de error, NO según un número de partidas.
  // Con 10 partidas el margen aún es enorme: decir "calibrado" sería mentir.
  function ratingLabel(rd) {
    if (!isFinite(rd)) return 'sin datos';
    if (rd > 200) return 'muy provisional';
    if (rd > 120) return 'provisional';
    if (rd > 70) return 'razonable';
    if (rd > 45) return 'estable';
    return 'preciso';
  }

  // Resumen para la UI: número, ±, partidas y etiqueta.
  function getRatingSummary(userId) {
    var info = getPlayerInfo(userId);
    if (!info) return null;
    return {
      rating: info.rating,
      margin: info.margin,
      games: info.games,
      label: info.label,
      display: info.rating + ' ±' + info.margin
    };
  }

  // Reiniciar el ELO por completo (mantiene las partidas guardadas del historial).
  function resetRating(userId) {
    var id = userId || currentUserId;
    if (!id) return false;
    players.delete(id);
    delete matches[id];
    save();
    return true;
  }

  function getMatchCount(userId) {
    return (matches[userId] || []).length;
  }

  function getCurrentPlayerInfo() {
    return currentUserId ? getPlayerInfo(currentUserId) : null;
  }

  // Rating conservador para mostrar (como Lichess)
  function getDisplayRating(userId) {
    var info = getPlayerInfo(userId);
    return info ? info.displayRating : 1200;
  }

  // Rating real (para emparejamiento interno)
  function getRealRating(userId) {
    var info = getPlayerInfo(userId);
    return info ? info.rating : 1500;
  }

  // Expectativa de ganar (0-1)
  function getExpectedScore(playerAId, playerBId) {
    var a = players.get(playerAId);
    var b = players.get(playerBId);
    if (!a || !b) return 0.5;
    return a.expectedScore(b);
  }

  // ============ EMPAREJAMIENTO ============

  // Obtener lista de jugadores ordenada por rating (para Swiss)
  function getRankedPlayers(minGames = 0) {
    var list = [];
    players.forEach(function (player, userId) {
      var info = getPlayerInfo(userId);
      if (info && (!minGames || (info.rating > 0))) {
        list.push(info);
      }
    });
    list.sort(function (a, b) { return b.displayRating - a.displayRating; });
    return list;
  }

  // Buscar oponente con rating similar (±rango)
  function findSimilarOpponent(userId, range = 200) {
    var myRating = getDisplayRating(userId);
    var candidates = getRankedPlayers()
      .filter(function (p) { return p.userId !== userId; })
      .filter(function (p) { return Math.abs(p.displayRating - myRating) <= range; });
    
    if (candidates.length === 0) return null;
    
    // Preferir el más cercano en rating
    candidates.sort(function (a, b) { 
      return Math.abs(a.displayRating - myRating) - Math.abs(b.displayRating - myRating); 
    });
    return candidates[0];
  }

  // ============ UTILIDADES ============

  // Formatear racha
  function formatStreak(streak) {
    if (streak > 0) return '+' + streak + ' \uD83D\uDD25';
    if (streak < 0) return streak + ' \u2744\uFE0F';
    return '0';
  }

  // Elo estimado simple (para compatibilidad)
  function estimateElo(winRate, totalGames) {
    if (totalGames < 10) return null;
    return Math.round(1200 + (winRate - 50) * 8);
  }

  // Resetear rating (para testing)
  function resetPlayer(userId) {
    players.delete(userId);
    if (currentUserId === userId) currentUserId = null;
    save();
  }

  // Exportar datos (para backup)
  function exportData() {
    var data = { schema: SCHEMA, players: {}, currentUserId: currentUserId, matches: matches };
    players.forEach(function (player, userId) {
      data.players[userId] = {
        rating: player.getRating(),
        rd: player.getRd(),
        vol: player.getVol()
      };
    });
    return JSON.stringify(data, null, 2);
  }

  // Importar datos
  function importData(json) {
    try {
      var data = JSON.parse(json);
      players.clear();
      if (data.players) {
        Object.entries(data.players).forEach(function (_ref) {
          var userId = _ref[0];
          var p = _ref[1];
          var player = glicko.makePlayer(p.rating, p.rd, p.vol);
          player.mu = glicko._ratingToMu(p.rating);
          player.phi = glicko._rdToPhi(p.rd);
          player.vol = p.vol;
          players.set(userId, player);
        });
      }
      matches = data.matches || {};
      currentUserId = data.currentUserId || null;
      save();
      return true;
    } catch (e) {
      console.error('[rating] Import failed:', e);
      return false;
    }
  }

  // Inicializar al cargar
  init();

  // API pública
  return {
    // Onboarding
    createPlayer: createPlayer,
    hasPlayer: hasPlayer,
    setPlayerRating: setPlayerRating,
    setCurrentUser: setCurrentUser,
    
    // Partidas
    recordGame: recordGame,
    recordGameVsAI: recordGameVsAI,
    
    // Consultas
    getPlayerInfo: getPlayerInfo,
    getRatingSummary: getRatingSummary,
    getCurrentPlayerInfo: getCurrentPlayerInfo,
    getMatchCount: getMatchCount,
    ratingLabel: ratingLabel,
    getDisplayRating: getDisplayRating,
    getRealRating: getRealRating,
    getExpectedScore: getExpectedScore,
    
    // Emparejamiento
    getRankedPlayers: getRankedPlayers,
    findSimilarOpponent: findSimilarOpponent,
    
    // Utilidades
    formatStreak: formatStreak,
    estimateElo: estimateElo,
    
    // Admin
    resetPlayer: resetPlayer,
    resetRating: resetRating,
    exportData: exportData,
    importData: importData,
    
    // Motor Glicko-2 directo (avanzado)
    glicko: glicko
  };
})();