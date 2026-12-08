/**
 * B-Chess Tournament Manager — Sistema de Torneos
 * Usa BCHESS_TOURNAMENT_ENGINE para algoritmos reales
 * Carpeta: js/tournament/
 */
window.BCHESS_TOURNAMENT = (function () {
  'use strict';

  // ============ TIPOS DE TORNEO ============
  const TOURNAMENT_TYPES = {
    SWISS: 'swiss',           // Sistema Suizo (rating similar, sin repetir rivales)
    ROUND_ROBIN: 'round_robin', // Todos contra todos
    SINGLE_ELIMINATION: 'single_elimination', // Eliminación directa (bracket)
    DOUBLE_ELIMINATION: 'double_elimination', // Llave doble
    CUSTOM: 'custom'          // Configuración personalizada
  };

  // ============ ESTADOS ============
  const TOURNAMENT_STATES = {
    CREATED: 'created',       // Configurado, esperando inicio
    RUNNING: 'running',       // En curso
    PAUSED: 'paused',         // Pausado
    FINISHED: 'finished'      // Finalizado
  };

  const ROUND_STATES = {
    PENDING: 'pending',       // Esperando emparejamiento
    PAIRING: 'pairing',       // Generando emparejamientos
    ACTIVE: 'active',         // Rondas en juego
    COMPLETE: 'complete'      // Todas las partidas terminadas
  };

  const GAME_STATES = {
    SCHEDULED: 'scheduled',   // Programada
    ACTIVE: 'active',         // En juego
    FINISHED: 'finished',     // Terminada
    FORFEIT: 'forfeit'        // Abandono
  };

  // ============ CLASE PRINCIPAL ============
  class TournamentManager {
    constructor() {
      this.tournament = null;
      this.currentRound = null;
      this.pairings = [];
      this.games = [];
      this.players = []; // [{userId, name, rating, score, color}]
      this.listeners = new Map();
    }

    // ============ CREAR TORNEO ============
    create(config) {
      this.tournament = {
        id: 'tour_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
        type: config.type || 'swiss',
        name: config.name || 'Torneo B-Chess',
        description: config.description || '',
        timeControl: config.timeControl || { base: 300, increment: 0 }, // 5+0 default
        maxRounds: config.maxRounds || (config.type === 'round_robin' ? null : 7),
        minPlayers: config.minPlayers || 4,
        maxPlayers: config.maxPlayers || 64,
        state: TOURNAMENT_STATES.CREATED,
        createdAt: Date.now(),
        startedAt: null,
        finishedAt: null,
        currentRound: 0,
        totalRounds: 0,
        players: [],
        rounds: [],
        settings: {
          allowLateEntry: config.allowLateEntry || false,
          pairingMethod: config.pairingMethod || 'swiss',
          colorAlternation: true,
          tiebreak: ['score', 'buchholz', 'sonnenborn', 'rating']
        }
      };
      return this.tournament;
    }

    // ============ GESTIÓN DE JUGADORES ============
    addPlayer(player) {
      if (!this.tournament || this.tournament.state !== TOURNAMENT_STATES.CREATED) {
        throw new Error('Torneo no en estado de inscripción');
      }
      if (this.tournament.players.length >= this.tournament.maxPlayers) {
        throw new Error('Torneo lleno');
      }
      if (this.tournament.players.some(p => p.userId === player.userId)) {
        throw new Error('Jugador ya inscrito');
      }

      this.tournament.players.push({
        userId: player.userId,
        name: player.name,
        rating: player.rating || 1200,
        score: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        buchholz: 0,
        sonnenborn: 0,
        colorHistory: [], // 'w' | 'b'
        opponents: [], // userIds de rivales ya enfrentados
        state: 'active' // active, dropped, bye
      });
      this._emit('playerAdded', player);
      return true;
    }

    removePlayer(userId) {
      if (this.tournament.state !== TOURNAMENT_STATES.CREATED) {
        throw new Error('No se puede retirar en torneo iniciado');
      }
      this.tournament.players = this.tournament.players.filter(p => p.userId !== userId);
      this._emit('playerRemoved', userId);
    }

    // ============ INICIAR TORNEO ============
    start() {
      if (!this.tournament) throw new Error('No hay torneo');
      if (this.tournament.state !== TOURNAMENT_STATES.CREATED) throw new Error('Ya iniciado');
      if (this.tournament.players.length < this.tournament.minPlayers) {
        throw new Error('Mínimo ' + this.tournament.minPlayers + ' jugadores');
      }

      this.tournament.state = TOURNAMENT_STATES.RUNNING;
      this.tournament.startedAt = Date.now();
      this.tournament.currentRound = 1;

      // Usar motor real para generar emparejamientos
      this._generateRoundPairings(1);
      this._emit('started', this.tournament);
      return this.tournament;
    }

    _calculateTotalRounds() {
      // Delegado al motor real cuando se genera la primera ronda
    }

    // ============ EMPAREJAMIENTOS (delega al motor real) ============
    _generateRoundPairings(roundNum) {
      if (!window.BCHESS_TOURNAMENT_ENGINE) {
        throw new Error('Motor de torneos no cargado');
      }
      
      const engine = window.BCHESS_TOURNAMENT_ENGINE;
      const players = this.tournament.players.filter(p => p.state === 'active')
        .map(p => ({
          id: p.userId,
          name: p.name,
          rating: p.rating || 1200,
          color: p.colorHistory[p.colorHistory.length - 1] || 'w'
        }));

      let result;
      switch (this.tournament.type) {
        case 'swiss':
          const swissResult = engine.roundRobin(players); // Suizo usa round robin por rondas
          // Para suizo real, necesitamos lógica por rondas con scores
          this.pairings = this._swissPairingsLegacy(this.tournament.currentRound);
          break;
        case 'round_robin':
          const rr = engine.roundRobin(this._getPlayersForEngine());
          this.tournament.totalRounds = rr.totalRounds;
          this.pairings = this._convertRRToPairings(rr.rounds[this.tournament.currentRound - 1]);
          break;
        case 'single_elimination':
          const se = engine.singleElimination(this._getPlayersForEngine());
          this.tournament.totalRounds = se.totalRounds;
          this.pairings = this._convertBracketToPairings(se.bracket[this.tournament.currentRound - 1]);
          break;
        case 'double_elimination':
          const de = engine.doubleElimination(this._getPlayersForEngine());
          this.tournament.totalRounds = de.totalRounds;
          this.pairings = this._convertDoubleElimToPairings(de, this.tournament.currentRound);
          break;
        default:
          this.pairings = this._swissPairingsLegacy(this.tournament.currentRound);
      }

      // Crear ronda
      const round = {
        number: this.tournament.currentRound,
        state: 'active',
        startedAt: Date.now(),
        finishedAt: null,
        pairings: this.pairings.map(p => ({
          white: p.white ? p.white.id : null,
          black: p.black ? p.black.id : null,
          gameId: 'game_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
          state: 'scheduled',
          result: null,
          moves: []
        }))
      };
      this.tournament.rounds.push(round);
      this.currentRound = round;
      this._emit('roundGenerated', round);
      return round;
    }

    // Métodos legacy para suizo (mantenidos para compatibilidad)
    _swissPairingsLegacy(roundNum) {
      // ... lógica legacy simplificada
      const activePlayers = this.tournament.players.filter(p => p.state === 'active');
      // Implementación simplificada
      return this._basicSwissPairing(this.tournament.players.filter(p => p.state === 'active'));
    }

    _basicSwissPairing(players) {
      const active = players.filter(p => p.state === 'active');
      const sorted = [...active].sort((a, b) => b.score - a.score || b.rating - a.rating);
      const pairings = [];
      const used = new Set();
      
      for (let i = 0; i < sorted.length; i++) {
        const p1 = sorted[i];
        if (used.has(p1.userId)) continue;
        let bestIdx = -1, bestScore = -Infinity;
        for (let j = i + 1; j < sorted.length; j++) {
          const p2 = sorted[j];
          if (used.has(p2.userId) || p1.opponents.includes(p2.userId)) continue;
          let score = p1.score === p2.score ? 10000 : -Math.abs(p1.score - p2.score) * 1000;
          score -= Math.abs(p1.rating - p2.rating) * 0.1;
          if (score > bestScore) { bestScore = score; bestIdx = j; }
        }
        if (bestIdx >= 0) {
          used.add(sorted[i].userId); used.add(sorted[bestIdx].userId);
          const white = Math.random() > 0.5 ? sorted[i] : sorted[bestIdx];
          const black = white === sorted[i] ? sorted[bestIdx] : sorted[i];
          pairings.push({ white: { id: white.userId, name: white.name }, black: { id: black.userId, name: black.name } });
          used.add(sorted[i].userId); used.add(sorted[bestIdx].userId);
        }
      }
      return pairings;
    }

    _getPlayersForEngine() {
      return this.tournament.players.filter(p => p.state === 'active')
        .map(p => ({ name: p.name, rating: p.rating || 1200, color: 'w' }));
    }

    _convertRRToPairings(round) {
      return round.matches.map(m => ({
        white: { id: m.p1.id || 'p1', name: m.p1.name },
        black: { id: m.p2.id || 'p2', name: m.p2.name }
      }));
    }

    _convertBracketToPairings(round) {
      return round.map(m => ({
        white: { id: m.p1.id, name: m.p1.name },
        black: { id: m.p2.id, name: m.p2.name }
      }));
    }

    _convertDoubleElimToPairings(data, roundNum) {
      // Simplificado para preview
      return [];
    }

    // ============ GESTIÓN DE PARTIDAS ============
    startGame(gameId) {
      const game = this._findGame(gameId);
      if (game) {
        game.state = 'active';
        game.startedAt = Date.now();
        this._emit('gameStarted', game);
      }
      return game;
    }

    finishGame(gameId, result, moves = []) {
      const game = this._findGame(gameId);
      if (!game) return false;

      game.state = 'finished';
      game.finishedAt = Date.now();
      game.result = result; // '1-0', '0-1', '1/2-1/2'
      game.moves = moves;

      this._updateScores(game);
      this._checkRoundComplete();
      this._emit('gameFinished', game);
      return true;
    }

    _findGame(gameId) {
      for (const round of this.tournament.rounds) {
        const game = round.pairings.find(g => g.gameId === gameId);
        if (game) return game;
      }
      return null;
    }

    _updateScores(game) {
      const white = this.tournament.players.find(p => p.userId === game.white);
      const black = this.tournament.players.find(p => p.userId === game.black);
      if (!white || !black) return;

      if (game.result === '1-0') {
        white.score += 1; white.wins++; black.losses++;
        white.colorHistory.push('w'); black.colorHistory.push('b');
      } else if (game.result === '0-1') {
        black.score += 1; black.wins++; white.losses++;
        white.colorHistory.push('w'); black.colorHistory.push('b');
      } else {
        white.score += 0.5; white.draws++;
        black.score += 0.5; black.draws++;
        white.colorHistory.push('w'); black.colorHistory.push('b');
      }
      white.opponents.push(game.black);
      black.opponents.push(game.white);
    }

    _checkRoundComplete() {
      const round = this.tournament.rounds[this.tournament.rounds.length - 1];
      const allFinished = round.pairings.every(g => g.state === 'finished');
      if (allFinished) {
        this._calculateTiebreaks();
        this._emit('roundComplete', this.tournament.rounds[this.tournament.rounds.length - 1]);
        if (this.tournament.currentRound < this.tournament.totalRounds) {
          this.tournament.currentRound++;
          this._generateRoundPairings(this.tournament.currentRound);
        } else {
          this.finish();
        }
      }
    }

    _calculateTiebreaks() {
      this.tournament.players.forEach(p => {
        let buchholz = 0, sonnenborn = 0;
        p.opponents.forEach(oppId => {
          const opp = this.tournament.players.find(x => x.userId === oppId);
          if (opp) {
            buchholz += opp.score;
            const game = this.tournament.rounds.flatMap(r => r.pairings)
              .find(g => (g.white === p.userId && g.black === oppId) || 
                        (g.black === p.userId && g.white === oppId));
            if (game) {
              if (game.white === p.userId && game.result === '1-0') sonnenborn += opp.score;
              else if (game.black === p.userId && game.result === '0-1') sonnenborn += opp.score;
              else if (game.result === '1/2-1/2') sonnenborn += opp.score * 0.5;
            }
          }
        });
        p.buchholz = buchholz;
        p.sonnenborn = sonnenborn;
      });
    }

    // ============ FINALIZAR ============
    finish() {
      this.tournament.state = 'finished';
      this.tournament.finishedAt = Date.now();
      this._calculateFinalStandings();
      this._emit('finished', this.getStandings());
      return this.getStandings();
    }

    _calculateFinalStandings() {
      this.tournament.players.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.buchholz !== a.buchholz) return b.buchholz - a.buchholz;
        if (b.sonnenborn !== a.sonnenborn) return b.sonnenborn - a.sonnenborn;
        return b.rating - a.rating;
      });
    }

    getStandings() {
      return this.tournament.players.map((p, i) => ({
        rank: i + 1,
        userId: p.userId,
        name: p.name,
        rating: p.rating,
        score: p.score,
        wins: p.wins,
        draws: p.draws,
        losses: p.losses,
        buchholz: p.buchholz,
        sonnenborn: p.sonnenborn
      }));
    }

    // ============ RELOJ / CONTEO REGRESIVO ============
    startRoundCountdown(seconds, onTick, onEnd) {
      this.countdownTimer = setInterval(() => {
        seconds--;
        onTick(seconds);
        if (seconds <= 0) {
          clearInterval(this.countdownTimer);
          onEnd();
        }
      }, 1000);
    }

    stopCountdown() {
      if (this.countdownTimer) clearInterval(this.countdownTimer);
    }

    // ============ EVENTOS ============
    on(event, callback) {
      if (!this.listeners.has(event)) this.listeners.set(event, []);
      this.listeners.get(event).push(callback);
    }

    off(event, callback) {
      if (!this.listeners.has(event)) return;
      const arr = this.listeners.get(event);
      const idx = arr.indexOf(callback);
      if (idx >= 0) arr.splice(idx, 1);
    }

    _emit(event, data) {
      if (this.listeners.has(event)) {
        this.listeners.get(event).forEach(cb => cb(data));
      }
    }

    // ============ ESTADO ============
    getState() {
      return {
        tournament: this.tournament,
        currentRound: this.currentRound,
        pairings: this.pairings,
        standings: this.getStandings()
      };
    }

    // ============ RELOJES INDIVIDUALES ============
    createGameClocks(gameId, baseMs, incrementMs) {
      return {
        gameId,
        white: { time: baseMs, increment: incrementMs, running: false },
        black: { time: baseMs, increment: incrementMs, running: false },
        currentTurn: 'white',
        moveCount: 0,
        switchTurn: function() {
          this[this.currentTurn].running = false;
          this.currentTurn = this.currentTurn === 'white' ? 'black' : 'white';
          this[this.currentTurn].running = true;
          this.moveCount++;
        },
        tick: function(ms) {
          if (this[this.currentTurn].running) {
            this[this.currentTurn].time = Math.max(0, this[this.currentTurn].time - ms);
            if (this[this.currentTurn].time === 0) {
              // Timeout
            }
          }
        }
      };
    }
  }

  // ============ EXPORT ============
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { TournamentManager, TOURNAMENT_TYPES, TOURNAMENT_STATES };
  } else if (typeof window !== 'undefined') {
    window.BCHESS_TOURNAMENT = {
      TournamentManager,
      TOURNAMENT_TYPES: {
        SWISS: 'swiss',
        ROUND_ROBIN: 'round_robin',
        SINGLE_ELIMINATION: 'single_elimination',
        DOUBLE_ELIMINATION: 'double_elimination',
        CUSTOM: 'custom'
      },
      TOURNAMENT_STATES: {
        CREATED: 'created',
        RUNNING: 'running',
        PAUSED: 'paused',
        FINISHED: 'finished'
      },
      ROUND_STATES: {
        PENDING: 'pending',
        PAIRING: 'pairing',
        ACTIVE: 'active',
        COMPLETE: 'complete'
      },
      GAME_STATES: {
        SCHEDULED: 'scheduled',
        ACTIVE: 'active',
        FINISHED: 'finished',
        FORFEIT: 'forfeit'
      }
    };
  }
})();