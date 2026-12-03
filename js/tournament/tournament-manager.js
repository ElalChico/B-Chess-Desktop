/**
 * B-Chess Tournament Manager — Sistema de Torneos
 * Swiss System, Round-Robin, Eliminación, Arena
 * Carpeta: js/tournament/
 */

window.BCHESS_TOURNAMENT = (function () {
  'use strict';

  // ============ TIPOS DE TORNEO ============
  const TOURNAMENT_TYPES = {
    SWISS: 'swiss',           // Sistema Suizo (rating similar, sin repetir rivales)
    ROUND_ROBIN: 'roundrobin', // Todos contra todos
    ELIMINATION: 'elimination', // Eliminación directa (bracket)
    ARENA: 'arena'            // Arena casual (entrada/salida libre)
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
        type: config.type || TOURNAMENT_TYPES.SWISS,
        name: config.name || 'Torneo B-Chess',
        description: config.description || '',
        timeControl: config.timeControl || { base: 300, increment: 0 }, // 5+0 default
        maxRounds: config.maxRounds || (config.type === TOURNAMENT_TYPES.ROUND_ROBIN ? null : 7),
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
          pairingMethod: config.pairingMethod || 'swiss', // swiss, random, rating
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

      // Calcular total de rondas según tipo
      this._calculateTotalRounds();

      // Generar primera ronda
      this._generateRoundPairings(1);
      this._emit('started', this.tournament);
      return this.tournament;
    }

    _calculateTotalRounds() {
      const n = this.tournament.players.filter(p => p.state === 'active').length;
      switch (this.tournament.type) {
        case TOURNAMENT_TYPES.SWISS:
          // log2(n) redondeado arriba, máx 9
          this.tournament.totalRounds = Math.min(9, Math.ceil(Math.log2(n)));
          break;
        case TOURNAMENT_TYPES.ROUND_ROBIN:
          this.tournament.totalRounds = n - 1;
          break;
        case TOURNAMENT_TYPES.ELIMINATION:
          this.tournament.totalRounds = Math.ceil(Math.log2(n));
          break;
        case TOURNAMENT_TYPES.ARENA:
          this.tournament.totalRounds = 999; // Infinito
          break;
      }
      if (this.tournament.maxRounds) {
        this.tournament.totalRounds = Math.min(this.tournament.totalRounds, this.tournament.maxRounds);
      }
    }

    // ============ EMPAREJAMIENTOS (PAIRINGS) ============
    _generateRoundPairings(roundNum) {
      const activePlayers = this.tournament.players.filter(p => p.state === 'active');
      
      switch (this.tournament.type) {
        case TOURNAMENT_TYPES.SWISS:
          this.pairings = this._swissPairings(activePlayers, roundNum);
          break;
        case TOURNAMENT_TYPES.ROUND_ROBIN:
          this.pairings = this._roundRobinPairings(activePlayers, roundNum);
          break;
        case TOURNAMENT_TYPES.ELIMINATION:
          this.pairings = this._eliminationPairings(activePlayers, roundNum);
          break;
        case TOURNAMENT_TYPES.ARENA:
          this.pairings = this._arenaPairings(activePlayers);
          break;
      }

      // Crear ronda
      const round = {
        number: roundNum,
        state: ROUND_STATES.ACTIVE,
        startedAt: Date.now(),
        finishedAt: null,
        pairings: this.pairings.map(p => ({
          white: p.white.userId,
          black: p.black.userId,
          gameId: 'game_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
          state: GAME_STATES.SCHEDULED,
          result: null,
          moves: []
        }))
      };
      this.tournament.rounds.push(round);
      this.currentRound = round;
      this._emit('roundGenerated', round);
      return round;
    }

    // ---- Swiss Pairings ----
    _swissPairings(players, roundNum) {
      // Ordenar por score descendente, luego rating
      const sorted = [...players].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return b.rating - a.rating;
      });

      const pairings = [];
      const used = new Set();
      const colorPrefs = {}; // userId -> {w, b}

      // Calcular preferencia de color
      players.forEach(p => {
        const w = p.colorHistory.filter(c => c === 'w').length;
        const b = p.colorHistory.filter(c => c === 'b').length;
        colorPrefs[p.userId] = { w, b, pref: w > b ? 'b' : w < b ? 'w' : null };
      });

      for (let i = 0; i < sorted.length; i++) {
        const p1 = sorted[i];
        if (used.has(p1.userId)) continue;

        // Buscar oponente
        let bestIdx = -1;
        let bestScore = -Infinity;

        for (let j = i + 1; j < sorted.length; j++) {
          const p2 = sorted[j];
          if (used.has(p2.userId)) continue;
          if (p1.opponents.includes(p2.userId)) continue; // Ya jugaron

          // Score de emparejamiento
          let score = 0;
          
          // 1. Mismo score (prioridad máxima)
          if (p1.score === p2.score) score += 10000;
          else score -= Math.abs(p1.score - p2.score) * 1000;

          // 2. Rating similar
          score -= Math.abs(p1.rating - p2.rating) * 0.1;

          // 3. Alternancia de color
          const cp1 = colorPrefs[p1.userId];
          const cp2 = colorPrefs[p2.userId];
          if (cp1.pref && cp2.pref && cp1.pref !== cp2.pref) score += 100;
          else if (cp1.pref && !cp2.pref) score += 50;

          // 4. Evitar mismo club/región (si hay datos)
          // score -= ...

          if (score > bestScore) {
            bestScore = score;
            bestIdx = j;
          }
        }

        if (bestIdx >= 0) {
          const p2 = sorted[bestIdx];
          used.add(p1.userId);
          used.add(p2.userId);
          
          // Asignar colores
          let white = p1, black = p2;
          const cp1 = colorPrefs[p1.userId];
          const cp2 = colorPrefs[p2.userId];
          
          if (cp1.pref === 'w' && cp2.pref === 'b') {
            // OK
          } else if (cp1.pref === 'b' && cp2.pref === 'w') {
            white = p2; black = p1;
          } else if (cp1.pref === 'w') {
            // p1 quiere blancas
          } else if (cp2.pref === 'w') {
            white = p2; black = p1;
          } else if (roundNum % 2 === 0) {
            // Alternar por ronda
            white = p2; black = p1;
          }

          pairings.push({ white, black });
          p1.opponents.push(p2.userId);
          p2.opponents.push(p1.userId);
        }
      }

      // Bye (impar)
      const remaining = sorted.filter(p => !used.has(p.userId));
      if (remaining.length === 1) {
        const p = remaining[0];
        pairings.push({ white: p, black: null, bye: true });
        p.score += 1; // Punto por bye
        p.colorHistory.push('w'); // Cuenta como blancas
      }

      return pairings;
    }

    // ---- Round Robin ----
    _roundRobinPairings(players, roundNum) {
      // Algoritmo círculo (Berger tables)
      const n = players.length;
      if (n % 2 === 1) {
        players.push({ userId: 'bye', name: 'BYE', rating: 0, score: 0, colorHistory: [], opponents: [] });
      }
      
      const pairings = [];
      const half = players.length / 2;
      
      for (let i = 0; i < half; i++) {
        const p1 = players[i];
        const p2 = players[players.length - 1 - i];
        
        if (p1.userId === 'bye' || p2.userId === 'bye') {
          const real = p1.userId === 'bye' ? p2 : p1;
          pairings.push({ white: real, black: null, bye: true });
          real.score += 1;
        } else {
          // Alternar colores por ronda
          const white = (roundNum + i) % 2 === 0 ? p1 : p2;
          const black = white === p1 ? p2 : p1;
          pairings.push({ white, black });
        }
      }
      return pairings;
    }

    // ---- Elimination ----
    _eliminationPairings(players, roundNum) {
      // Ordenar por score (ganadores arriba)
      const sorted = [...players].sort((a, b) => b.score - a.score);
      const pairings = [];
      
      for (let i = 0; i < sorted.length; i += 2) {
        if (i + 1 < sorted.length) {
          const p1 = sorted[i];
          const p2 = sorted[i + 1];
          const white = Math.random() > 0.5 ? p1 : p2;
          const black = white === p1 ? p2 : p1;
          pairings.push({ white, black });
        } else {
          // Bye para el último
          pairings.push({ white: sorted[i], black: null, bye: true });
          sorted[i].score += 1;
        }
      }
      return pairings;
    }

    // ---- Arena (casual) ----
    _arenaPairings(players) {
      // Emparejar por llegada, rating similar
      const available = players.filter(p => p.state === 'active').slice(0, 50);
      const pairings = [];
      const used = new Set();
      
      for (const p1 of available) {
        if (used.has(p1.userId)) continue;
        const candidates = available.filter(p => 
          p.userId !== p1.userId && !used.has(p.userId) && Math.abs(p.rating - p1.rating) < 300
        );
        if (candidates.length > 0) {
          const p2 = candidates[Math.floor(Math.random() * candidates.length)];
          used.add(p1.userId);
          used.add(p2.userId);
          pairings.push({ 
            white: Math.random() > 0.5 ? p1 : p2, 
            black: Math.random() > 0.5 ? p1 : p2 === p1 ? p2 : p1 
          });
        }
      }
      return pairings;
    }

    // ============ GESTIÓN DE PARTIDAS ============
    startGame(gameId) {
      const game = this._findGame(gameId);
      if (game) {
        game.state = GAME_STATES.ACTIVE;
        game.startedAt = Date.now();
        this._emit('gameStarted', game);
      }
      return game;
    }

    finishGame(gameId, result, moves = []) {
      const game = this._findGame(gameId);
      if (!game) return false;

      game.state = GAME_STATES.FINISHED;
      game.finishedAt = Date.now();
      game.result = result; // '1-0', '0-1', '1/2-1/2'
      game.moves = moves;

      // Actualizar scores
      this._updateScores(game);
      
      // Verificar si ronda completa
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
      const round = this.currentRound;
      const allFinished = round.pairings.every(g => g.state === GAME_STATES.FINISHED);
      
      if (allFinished) {
        round.state = ROUND_STATES.COMPLETE;
        round.finishedAt = Date.now();
        this._calculateTiebreaks();
        this._emit('roundComplete', round);
        
        // Siguiente ronda
        if (this.tournament.currentRound < this.tournament.totalRounds) {
          this.tournament.currentRound++;
          this._generateRoundPairings(this.tournament.currentRound);
        } else {
          this.finish();
        }
      }
    }

    _calculateTiebreaks() {
      // Buchholz: suma de scores de rivales
      // Sonnenborn-Berger: suma de scores de rivales vencidos + 0.5 * rivales empatados
      this.tournament.players.forEach(p => {
        let buchholz = 0, sonnenborn = 0;
        p.opponents.forEach(oppId => {
          const opp = this.tournament.players.find(x => x.userId === oppId);
          if (opp) {
            buchholz += opp.score;
            // Encontrar resultado contra este oponente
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
      this.tournament.state = TOURNAMENT_STATES.FINISHED;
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
      TOURNAMENT_TYPES,
      TOURNAMENT_STATES,
      ROUND_STATES,
      GAME_STATES
    };
  }
})();