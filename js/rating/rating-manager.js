/**
 * B-Chess Rating Manager — Integración con la App
 * Maneja: onboarding, storage, UI, emparejamiento por rating
 * Carpeta: js/rating/
 */

window.BCHESS_RATING = (function () {
  'use strict';

  const STORAGE_KEY = 'bchess-rating-data';
  const DIFFICULTY_RATINGS = {
    beginner: 800,
    intermediate: 1200,
    advanced: 1600
  };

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

  // Inicializar desde localStorage
  function init() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var data = JSON.parse(raw);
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
        players: {},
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

  // Crear jugador nuevo con dificultad elegida
  function createPlayer(userId, difficulty) {
    var baseRating = DIFFICULTY_RATINGS[difficulty] || 1200;
    var player = glicko.makePlayer(baseRating, 350, 0.06); // RD=350 = máxima incertidumbre
    players.set(userId, player);
    currentUserId = userId;
    save();
    return {
      rating: player.getRating(),
      rd: player.getRd(),
      displayRating: player.getDisplayRating(),
      gamesNeeded: 10 // aprox para estabilizar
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
    playerA.incrementGames();
    playerB.incrementGames();
    save();
    
    return {
      playerA: getPlayerInfo(playerAId),
      playerB: getPlayerInfo(playerBId)
    };
  }

  // Registrar partida vs IA (IA tiene rating fijo)
  function recordGameVsAI(playerId, aiRating, result) {
    var player = players.get(playerId);
    if (!player) return false;

    // Crear jugador virtual para la IA
    var aiPlayer = glicko.makePlayer(aiRating, 50, 0.01); // IA con RD bajo (estable)
    glicko.updateRatings([[player, aiPlayer, result]]);
    player.incrementGames(); // contar partidas para display rating
    save();
    
    return getPlayerInfo(playerId);
  }

  // ============ CONSULTAS ============

  function getPlayerInfo(userId) {
    var player = players.get(userId);
    if (!player) return null;
    return {
      userId: userId,
      rating: player.getRating(),
      rd: player.getRd(),
      vol: player.getVol(),
      displayRating: player.getDisplayRating(),
      isProvisional: player.getRd() > 100 // RD > 100 = rating provisional
    };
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
    var data = { players: {}, currentUserId: currentUserId };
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
    getCurrentPlayerInfo: getCurrentPlayerInfo,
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
    exportData: exportData,
    importData: importData,
    
    // Motor Glicko-2 directo (avanzado)
    glicko: glicko
  };
})();