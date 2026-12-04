/**
 * B-Chess Tournament UI — Pantallas de Torneo
 * Carpeta: js/tournament/
 */

window.BCHESS_TOURNAMENT_UI = (function () {
  'use strict';

  var tournament = null;
  var updateInterval = null;

  // ============ PANTALLAS HTML ============
  function injectTournamentScreens() {
    const html = `
      <!-- ============ CREAR TORNEO ============ -->
      <section id="screen-create-tournament" class="screen" data-dev="screen-create-tournament">
        <h2 class="screen-title">Crear Torneo</h2>
        <p class="muted">Configura el torneo y invita jugadores</p>
        
        <div class="form-block">
          <label class="form-label">Nombre del Torneo</label>
          <input id="tour-name" class="text-input" type="text" placeholder="Ej: Copa B-Chess #1" maxlength="50">
        </div>
        
        <div class="form-block">
          <label class="form-label">Tipo de Torneo</label>
          <div class="seg" id="seg-tour-type">
            <button data-v="swiss" class="selected">Suizo</button>
            <button data-v="roundrobin">Todos vs Todos</button>
            <button data-v="elimination">Eliminación</button>
            <button data-v="arena">Arena</button>
          </div>
        </div>
        
        <div class="form-block" id="tour-rounds-field" class="hidden">
          <label class="form-label" for="tour-max-rounds">Máx. Rondas</label>
          <input id="tour-max-rounds" class="text-input" type="number" min="1" max="9" value="7">
        </div>
        
        <div class="form-block">
          <label class="form-label">Control de Tiempo</label>
          <select id="tour-clock" class="select">
            <option value="60+0">Bullet 1+0</option>
            <option value="120+1">Bullet 2+1</option>
            <option value="180+0">Blitz 3+0</option>
            <option value="180+2">Blitz 3+2</option>
            <option value="300+0" selected>Blitz 5+0</option>
            <option value="300+3">Blitz 5+3</option>
            <option value="600+0">Rápida 10+0</option>
            <option value="600+5">Rápida 10+5</option>
            <option value="custom">Personalizado…</option>
          </select>
        </div>
        
        <div class="form-block hidden" id="tour-custom-clock">
          <div style="display:flex;gap:16px;">
            <div class="custom-clock-field" style="flex:1;">
              <label>Minutos base</label>
              <input id="tour-custom-min" class="text-input" type="number" min="1" max="180" value="5">
            </div>
            <div class="custom-clock-field" style="flex:1;">
              <label>Incremento (s)</label>
              <input id="tour-custom-inc" class="text-input" type="number" min="0" max="60" value="0">
            </div>
          </div>
        </div>
        
        <div class="form-block">
          <label class="form-label">Mín. Jugadores</label>
          <input id="tour-min-players" class="text-input" type="number" min="2" max="64" value="4" style="width:100px">
        </div>
        
        <div class="form-block">
          <label class="form-label">Máx. Jugadores</label>
          <input id="tour-max-players" class="text-input" type="number" min="2" max="64" value="16" style="width:100px">
        </div>
        
        <div id="tour-create-status" class="online-status"></div>
        <button id="btn-tour-create" class="btn btn-primary btn-big">Crear Torneo</button>
        <button id="btn-tour-back" class="btn btn-ghost">Volver</button>
      </section>

      <!-- ============ LOBBY TORNEO ============ -->
      <section id="screen-tournament-lobby" class="screen" data-dev="screen-tournament-lobby">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <h2 class="screen-title" style="margin:0;" id="tour-lobby-title">Torneo</h2>
          <button id="btn-tour-lobby-back" class="btn btn-ghost">Salir</button>
        </div>
        
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:16px;">
          <div class="stat-card"><b id="tour-stat-players">0</b><span>Jugadores</span></div>
          <div class="stat-card"><b id="tour-stat-round">1</b><span>Ronda</span></div>
          <div class="stat-card"><b id="tour-stat-total">7</b><span>Total</span></div>
          <div class="stat-card"><b id="tour-stat-type">Suizo</b><span>Tipo</span></div>
        </div>
        
        <div class="form-block" style="margin-bottom:16px;">
          <label class="form-label">Código de invitación</label>
          <div style="display:flex;gap:8px;">
            <input id="tour-invite-code" class="text-input code-input" readonly style="flex:1;">
            <button id="btn-copy-tour-code" class="btn btn-secondary">Copiar</button>
          </div>
        </div>
        
        <!-- Lista de jugadores -->
        <div class="form-block">
          <label class="form-label">Inscritos (<span id="tour-player-count">0</span>)</label>
          <div id="tour-players-list" style="max-height:200px;overflow-y:auto;">
            <div class="muted" style="text-align:center;padding:20px;">Esperando jugadores...</div>
          </div>
        </div>
        
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:16px;">
          <button id="btn-tour-start" class="btn btn-primary btn-big" disabled>Iniciar Torneo</button>
          <button id="btn-tour-share" class="btn btn-secondary btn-big">Compartir</button>
        </div>
      </section>

      <!-- ============ EN JUEGO - RONDA ============ -->
      <section id="screen-tournament-round" class="screen" data-dev="screen-tournament-round">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <div>
            <h2 class="screen-title" style="margin:0;" id="tour-round-title">Ronda 1</h2>
            <p class="muted" id="tour-round-info">Emparejamientos generados</p>
          </div>
          <button id="btn-tour-round-back" class="btn btn-ghost">Salir</button>
        </div>
        
        <!-- Conteo regresivo -->
        <div id="tour-countdown" class="hidden" style="text-align:center;padding:20px;background:var(--panel-3);border-radius:12px;margin-bottom:16px;">
          <div style="font-size:48px;font-weight:800;color:var(--accent);font-family:var(--font-mono);" id="tour-countdown-num">10</div>
          <div class="muted" id="tour-countdown-text">Iniciando ronda...</div>
        </div>
        
        <!-- Lista de partidas -->
        <div id="tour-games-list">
          <div class="muted" style="text-align:center;padding:20px;">Generando emparejamientos...</div>
        </div>
        
        <div style="display:flex;gap:10px;justify-content:center;margin-top:16px;">
          <button id="btn-tour-next-round" class="btn btn-primary btn-big hidden">Siguiente Ronda</button>
        </div>
      </section>

      <!-- ============ CLASIFICACIÓN ============ -->
      <section id="screen-tournament-standings" class="screen" data-dev="screen-tournament-standings">
        <h2 class="screen-title">Clasificación Final</h2>
        <p class="muted" id="tour-final-info"></p>
        
        <div class="standings-table-container">
          <table class="standings-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Jugador</th>
                <th>Rating</th>
                <th>Puntos</th>
                <th>V</th>
                <th>T</th>
                <th>D</th>
                <th>Buchholz</th>
                <th>Sonnenborn</th>
              </tr>
            </thead>
            <tbody id="tour-standings-body"></tbody>
          </table>
        </div>
        
        <button id="btn-tour-standings-back" class="btn btn-ghost" style="margin-top:16px;">Volver</button>
      </section>
    `;
    
    const container = document.createElement('div');
    container.innerHTML = html;
    document.getElementById('app').appendChild(container);
  }

  // ============ LÓGICA DE UI ============
  function init() {
    injectTournamentScreens();
    bindEvents();
  }

  function bindEvents() {
    // Crear torneo
    bindSeg('#seg-tour-type', function(v) {
      document.getElementById('tour-rounds-field').classList.toggle('hidden', v !== 'swiss' && v !== 'elimination');
    });
    
    $('#tour-clock').addEventListener('change', function() {
      $('#tour-custom-clock').classList.toggle('hidden', this.value !== 'custom');
    });

    $('#btn-tour-create').addEventListener('click', createTournament);
    $('#btn-tour-back').addEventListener('click', () => setScreen('online'));
    
    // Lobby
    $('#btn-tour-lobby-back').addEventListener('click', () => {
      if (tournament && tournament.tournament.state === 'created') {
        if (confirm('¿Cancelar torneo?')) {
          tournament = null;
          setScreen('online');
        }
      } else {
        setScreen('online');
      }
    });
    
    $('#btn-tour-start').addEventListener('click', startTournament);
    $('#btn-tour-share').addEventListener('click', shareTournament);
    
    // Ronda
    $('#btn-tour-round-back').addEventListener('click', () => setScreen('tournament-lobby'));
    $('#btn-tour-next-round').addEventListener('click', nextRound);
    
    // Clasificación
    $('#btn-tour-standings-back').addEventListener('click', () => setScreen('online'));
  }

  function createTournament() {
    const name = $('#tour-name').value.trim() || 'Torneo B-Chess';
    const type = $('#seg-tour-type .selected').data('v');
    const maxRounds = parseInt($('#tour-max-rounds').value) || 7;
    const clockVal = $('#tour-clock').val();
    let timeControl;
    
    if (clockVal === 'custom') {
      timeControl = {
        base: parseInt($('#tour-custom-min').value) * 60 * 1000,
        increment: parseInt($('#tour-custom-inc').value) * 1000
      };
    } else {
      const parts = clockVal.split('+');
      timeControl = {
        base: parseInt(parts[0]) * 1000,
        increment: parseInt(parts[1]) * 1000
      };
    }
    
    const minPlayers = parseInt($('#tour-min-players').value) || 4;
    const maxPlayers = parseInt($('#tour-max-players').value) || 16;
    
    tournament = new BCHESS_TOURNAMENT.TournamentManager();
    tournament.create({
      type: type,
      name: name,
      timeControl: timeControl,
      maxRounds: maxRounds,
      minPlayers: minPlayers,
      maxPlayers: maxPlayers
    });
    
    // Añadir jugador actual (mismo ELO que muestra el perfil)
    const profile = BCHESS_PROFILE.getProfile();
    let localUserId = 'local_' + profile.handle;
    let localRating = BCHESS_RATING.getDisplayRating(localUserId);
    if (BCHESS_PROFILE.getLocalPlayerId) {
        localUserId = BCHESS_PROFILE.getLocalPlayerId();
        const info = BCHESS_PROFILE.getLocalRatingInfo();
        if (info) localRating = info.rating;
    }
    tournament.addPlayer({
      userId: localUserId,
      name: profile.name,
      rating: localRating
    });
    
    updateLobbyUI();
    setScreen('tournament-lobby');
    
    // Eventos del torneo
    tournament.on('playerAdded', updateLobbyUI);
    tournament.on('playerRemoved', updateLobbyUI);
    tournament.on('started', onTournamentStarted);
    tournament.on('roundGenerated', onRoundGenerated);
    tournament.on('roundComplete', onRoundComplete);
    tournament.on('finished', onTournamentFinished);
    tournament.on('gameStarted', onGameStarted);
    tournament.on('gameFinished', onGameFinished);
  }

  function updateLobbyUI() {
    if (!tournament) return;
    const t = tournament.tournament;
    
    $('#tour-lobby-title').textContent = t.name;
    $('#tour-stat-players').textContent = t.players.length;
    $('#tour-stat-round').textContent = t.currentRound || '—';
    $('#tour-stat-total').textContent = t.totalRounds || '—';
    $('#tour-stat-type').textContent = t.type;
    
    // Código de invitación (simulado)
    $('#tour-invite-code').value = t.id;
    $('#tour-player-count').textContent = t.players.length;
    
    // Lista jugadores
    const list = $('#tour-players-list');
    list.innerHTML = t.players.map((p, i) => `
      <div class="player-row" style="display:flex;align-items:center;padding:8px 12px;background:var(--panel-2);margin:4px 0;border-radius:8px;">
        <span style="font-weight:700;width:30px;">${i+1}</span>
        <span style="flex:1;">${escapeHtml(p.name)}</span>
        <span class="stat rating">${p.rating}</span>
        <span class="stat score">${p.score} pts</span>
      </div>
    `).join('');
    
    // Habilitar botón iniciar
    $('#btn-tour-start').disabled = t.players.length < t.minPlayers;
  }

  function shareTournament() {
    const code = tournament.tournament.id;
    navigator.clipboard.writeText(code).then(() => {
      if (window.showToast) showToast('Código copiado: ' + code);
    });
  }

  function startTournament() {
    try {
      tournament.start();
      // UI se actualiza via evento 'started'
    } catch (e) {
      if (window.showToast) showToast(e.message);
    }
  }

  function onTournamentStarted() {
    setScreen('tournament-round');
    updateRoundUI();
  }

  function onRoundGenerated(round) {
    updateRoundUI();
  }

  function updateRoundUI() {
    if (!tournament) return;
    const round = tournament.currentRound;
    const t = tournament.tournament;
    
    $('#tour-round-title').textContent = 'Ronda ' + round.number + ' de ' + t.totalRounds;
    $('#tour-round-info').textContent = t.players.filter(p => p.state === 'active').length + ' jugadores activos';
    
    const list = $('#tour-games-list');
    list.innerHTML = round.pairings.map((p, i) => {
      const w = t.players.find(x => x.userId === p.white);
      const b = p.black ? t.players.find(x => x.userId === p.black) : null;
      const isBye = p.bye;
      
      return `
        <div class="game-row" style="display:flex;align-items:center;padding:12px 16px;background:var(--panel-2);margin:8px 0;border-radius:8px;gap:16px;">
          <span style="font-weight:700;width:50px;">Mesa ${i+1}</span>
          <div style="flex:1;display:flex;align-items:center;gap:16px;">
            <div style="text-align:right;min-width:140px;">
              <div style="font-weight:600;">${escapeHtml(w?.name || 'BYE')}</div>
              <div class="muted" style="font-size:12px;">${w ? w.rating : ''}</div>
            </div>
            <span style="color:var(--muted);font-weight:700;">vs</span>
            <div style="text-align:left;min-width:140px;">
              <div style="font-weight:600;">${isBye ? 'BYE (punto automático)' : escapeHtml(b?.name || 'BYE')}</div>
              <div class="muted" style="font-size:12px;">${b ? b.rating : ''}</div>
            </div>
          </div>
          <button class="btn btn-small btn-primary" data-game="${p.gameId}" ${isBye ? 'disabled' : ''}>
            ${isBye ? 'Punto BYE' : 'Jugar'}
          </button>
        </div>
      `;
    }).join('');
    
    // Bind botones jugar
    list.querySelectorAll('button[data-game]').forEach(btn => {
      btn.addEventListener('click', () => startTournamentGame(btn.dataset.game));
    });
  }

  function startTournamentGame(gameId) {
    tournament.startGame(gameId);
    // Aquí se abriría el tablero con reloj
    // Por ahora simular
    if (window.showToast) showToast('Iniciando partida... (integrar con tablero)');
  }

  function onGameStarted(game) {
    // Actualizar UI
    updateRoundUI();
  }

  function onGameFinished(game) {
    updateRoundUI();
  }

  function onRoundComplete(round) {
    $('#btn-tour-next-round').classList.remove('hidden');
    if (window.showToast) showToast('Ronda ' + round.number + ' completada');
  }

  function nextRound() {
    $('#btn-tour-next-round').classList.add('hidden');
    // La siguiente ronda se genera automáticamente en el manager
    updateRoundUI();
  }

  function onTournamentFinished(standings) {
    showStandings(standings);
    setScreen('tournament-standings');
  }

  function showStandings(standings) {
    const t = tournament.tournament;
    $('#tour-final-info').textContent = t.name + ' — Finalizado el ' + new Date(t.finishedAt).toLocaleString();
    
    const body = $('#tour-standings-body');
    body.innerHTML = standings.map(p => `
      <tr>
        <td><b>${p.rank}</b></td>
        <td>${escapeHtml(p.name)}</td>
        <td>${p.rating}</td>
        <td><b>${p.score}</b></td>
        <td>${p.wins}</td>
        <td>${p.draws}</td>
        <td>${p.losses}</td>
        <td>${p.buchholz.toFixed(1)}</td>
        <td>${p.sonnenborn.toFixed(1)}</td>
      </tr>
    `).join('');
  }

  // Utilidad
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Exponer
  return { init };
})();