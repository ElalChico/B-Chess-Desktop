/**
 * B-Chess Tournament UI — Pantallas de Torneo Completas
 * Motor real de llaves, espectador multi-tablero, drag & drop, transmisión continua
 * Carpeta: js/tournament/
 */
window.BCHESS_TOURNAMENT_UI = (function () {
  'use strict';

  var tournament = null;
  var updateInterval = null;
  var spectatorMode = false;
  var spectatorBoards = [];
  var selectedSpectatorBoard = null;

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
            <button data-v="round_robin">Todos vs Todos (Round Robin)</button>
            <button data-v="single_elimination">Llave Simple</button>
            <button data-v="double_elimination">Llave Doble</button>
            <button data-v="swiss">Suizo</button>
            <button data-v="custom">Personalizado</button>
          </div>
        </div>
        
        <div class="form-block" id="tour-rounds-field" class="hidden">
          <label class="form-label">Máx. Rondas</label>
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
        
        <!-- Lista de jugadores con sincronización -->
        <div class="form-block">
          <label class="form-label">Inscritos (<span id="tour-player-count">0</span>)</label>
          <div id="tourney-add-participant" class="tourney-add-row">
            <input type="text" id="tourney-new-player" class="text-input" placeholder="Nombre del jugador…" list="tourney-user-suggestions" autocomplete="off" spellcheck="false">
            <datalist id="tourney-user-suggestions"></datalist>
            <button id="tourney-add-player-btn" class="btn btn-primary btn-small" type="button">+ Añadir jugador</button>
            <button id="tourney-add-me-btn" class="btn btn-ghost btn-small" type="button">Añadirme a mí</button>
          </div>
          <div id="tourney-synced-players" class="tourney-synced-players hidden" aria-label="Jugadores guardados"></div>
          <div id="tourney-suggestions" class="tourney-suggestions" aria-label="Jugadores conocidos"></div>
          <div id="tourney-participant-list"></div>
        </div>
        
        <div class="tourney-main-actions">
          <button id="tourney-start-btn" class="btn btn-primary" data-dev="tourney-start-btn">Crear e Iniciar</button>
          <button id="tourney-cancel-btn" class="btn btn-ghost" data-dev="tourney-cancel-btn">Cancelar</button>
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

      <!-- ============ ESPECTADOR MULTI-TABLÓN (Estilo Lichess) ============ -->
      <section id="screen-tournament-spectator" class="screen" data-dev="screen-tournament-spectator">
        <div class="spectator-header">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">
            <div>
              <h2 class="screen-title" style="margin:0;" id="spec-tour-title">Torneo en Vivo</h2>
              <p class="muted" id="spec-tour-info">Transmisión en vivo</p>
            </div>
            <button id="btn-spectator-back" class="btn btn-ghost">Volver</button>
          </div>
          <div class="spectator-controls" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:16px;">
            <button id="btn-spec-view-grid" class="spec-view-btn selected" data-view="grid">
              <svg width="18" height="18" viewBox="0 0 24 24"><rect x="2" y="2" width="5" height="5" rx="1"/><rect x="11" y="2" width="5" height="5" rx="1"/><rect x="2" y="11" width="5" height="5" rx="1"/><rect x="11" y="11" width="5" height="5" rx="1"/></svg>
              <span>Grid</span>
            </button>
            <button id="btn-spec-view-list" class="spec-view-btn" data-view="list">
              <svg width="18" height="18" viewBox="0 0 24 24"><path d="M2 4h20M2 12h20M2 20h20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
              <span>Lista</span>
            </button>
            <button id="btn-spec-rotate" class="spec-action-btn" title="Rotar tablero seleccionado 180°">
              <svg width="18" height="18" viewBox="0 0 24 24"><path d="M12 3v6m9-6H3m9-6v6m9 6H3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            </button>
            <span id="spec-connection-status" class="spec-status disconnected">Desconectado</span>
          </div>
        </div>
        
        <div id="spec-boards-grid" class="spec-boards-grid"></div>
        
        <!-- Vista lista -->
        <div id="spec-boards-list" class="spec-boards-list hidden">
          <div class="spec-list-header">
            <span>Tablero</span><span>Blancas</span><span>Negras</span><span>Resultado</span><span>Reloj</span><span></span>
          </div>
          <div id="spec-list-body"></div>
        </div>
        
        <!-- Detalle tablero individual -->
        <div id="spec-board-detail" class="spec-board-detail hidden">
          <div class="spec-detail-header">
            <button id="btn-spec-detail-back" class="btn btn-ghost btn-small">← Volver</button>
            <h3 id="spec-detail-title">Tablero 1</h3>
            <button id="btn-spec-rotate-detail" class="btn btn-ghost btn-small" title="Rotar 180°">↻</button>
          </div>
          <div id="spec-detail-board" class="spec-detail-board"></div>
          <div id="spec-detail-moves" class="spec-detail-moves"></div>
        </div>
        
        <button id="btn-spectator-back" class="btn btn-ghost" style="margin-top:16px;">Volver al Inicio</button>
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

      <!-- ============ ESPECTADOR INDIVIDUAL (Vista tablero) ============ -->
      <section id="screen-spectator-board" class="screen" data-dev="screen-spectator-board">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <h2 class="screen-title" id="spec-board-title">Tablero en Vivo</h2>
          <button id="btn-spec-board-back" class="btn btn-ghost">Volver</button>
        </div>
        <div id="spec-board-container" class="spec-board-container"></div>
        <div id="spec-board-moves" class="spec-board-moves"></div>
        <button id="btn-spec-board-back" class="btn btn-ghost" style="margin-top:16px;">Volver</button>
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
      document.getElementById('tour-rounds-field').classList.toggle('hidden', v !== 'swiss' && v !== 'single_elimination');
      document.getElementById('tour-type-preview').innerHTML = '';
      if (window.BCHESS_TOURNAMENT_ENGINE) {
        window.BCHESS_TOURNAMENT_ENGINE.renderPreview({type: v}, 'preview');
      }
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
    
    // Espectador
    $('#btn-spectator-back').addEventListener('click', () => setScreen('online'));
    $('#btn-spec-board-back').addEventListener('click', () => setScreen('tournament-spectator'));
    $('#btn-spec-board-back').addEventListener('click', () => setScreen('online'));
    $('#btn-spec-detail-back').addEventListener('click', () => {
      document.getElementById('spec-board-detail').classList.add('hidden');
      document.getElementById('spec-boards-grid').classList.remove('hidden');
      document.getElementById('spec-boards-list').classList.add('hidden');
    });
    $('#btn-spec-detail-back').addEventListener('click', () => {
      document.getElementById('spec-board-detail').classList.add('hidden');
      document.getElementById('spec-boards-grid').classList.remove('hidden');
    });
    $('#btn-spec-board-back').addEventListener('click', () => setScreen('tournament-spectator'));
    
    // Vista espectador: Grid / Lista
    $('#btn-spec-view-grid').addEventListener('click', function() {
      setSpectatorView('grid');
    });
    $('#btn-spec-view-list').addEventListener('click', function() {
      setSpectatorView('list');
    });
    
    // Rotar tablero
    $('#btn-spec-rotate').addEventListener('click', rotateSpectatorBoard);
    $('#btn-spec-rotate-detail').addEventListener('click', rotateSpectatorBoard);
    
    // Vista detalle tablero
    $('#btn-spec-detail-back').addEventListener('click', function() {
      document.getElementById('spec-board-detail').classList.add('hidden');
      document.getElementById('spec-boards-grid').classList.remove('hidden');
      document.getElementById('spec-boards-list').classList.add('hidden');
    });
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
    
    // Añadir jugador actual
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
    
    // Código de invitación
    $('#tour-invite-code').value = t.id;
    $('#tour-player-count').textContent = t.players.length;
    
    // Lista jugadores con fotos
    const list = $('#tourney-participant-list');
    list.innerHTML = tournament.tournament.players.map((p, i) => `
      <div class="tourney-participant" data-index="${i}">
        ${p.photo ? '<img class="tourney-photo" src="' + escapeHtml(p.photo) + '" alt="">' : 
          (p.photo === '' ? '<span class="tourney-photo-placeholder">' + escapeHtml((p.name || 'J').charAt(0)) + '</span>' : '')}
        <span class="tourney-name">${escapeHtml(p.name || 'Jugador ' + (i+1))}</span>
        ${p.rating ? '<span class="tourney-rating">' + p.rating + '</span>' : ''}
        <span class="tourney-color" data-color="${p.color || 'w'}">${p.color === 'w' ? '♕' : '♛'}</span>
        <button class="btn btn-ghost btn-small remove-player" data-index="${i}" title="Quitar">×</button>
      </div>
    `).join('');
    
    // Sugerencias de jugadores guardados
    renderTournamentSuggestions();
    
    // Habilitar botón iniciar
    $('#tourney-start-btn').disabled = tournament.tournament.players.length < tournament.tournament.minPlayers;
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
    if (window.showToast) showToast('Iniciando partida...');
  }

  function onGameStarted(game) {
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

  function shareTournament() {
    const code = tournament.tournament.id;
    navigator.clipboard.writeText(code).then(() => {
      if (window.showToast) showToast('Código copiado: ' + code);
    });
  }

  // ============ ESPECTADOR MULTI-TABLÓN ============
  var spectatorTournament = null;
  var spectatorBoards = {};
  var spectatorViewMode = 'grid';
  var selectedBoardId = null;
  var spectatorRotation = {};

  function setSpectatorView(mode) {
    spectatorViewMode = mode;
    document.getElementById('spec-boards-grid').classList.toggle('hidden', mode !== 'grid');
    document.getElementById('spec-boards-list').classList.toggle('hidden', mode !== 'list');
    document.querySelectorAll('.spec-view-btn').forEach(btn => {
      btn.classList.toggle('selected', btn.dataset.view === mode);
    });
    renderSpectatorBoards();
  }

  function rotateSpectatorBoard() {
    if (selectedBoardId) {
      spectatorRotation[selectedBoardId] = (spectatorRotation[selectedBoardId] || 0) + 180;
      renderSpectatorBoards();
      if (selectedBoardId) updateSpectatorBoardDetail(selectedBoardId);
    }
  }

  function setSpectatorView(mode) {
    spectatorViewMode = mode;
    document.getElementById('spec-boards-grid').classList.toggle('hidden', mode !== 'grid');
    document.getElementById('spec-boards-list').classList.toggle('hidden', mode !== 'list');
    document.querySelectorAll('.spec-view-btn').forEach(btn => {
      btn.classList.toggle('selected', btn.dataset.view === mode);
    });
    renderSpectatorBoards();
  }

  function openSpectator(tournamentId) {
    spectatorTournament = tournament;
    setScreen('tournament-spectator');
    // Conectar a transmisión B3
    if (window.BCHESS_BROADCAST) {
      window.BCHESS_BROADCAST.joinAsSpectator(tournamentId);
    }
    renderSpectatorBoards();
  }

  function renderSpectatorBoards() {
    if (!spectatorTournament) return;
    const grid = $('#spec-boards-grid');
    const list = $('#spec-list-body');
    const games = spectatorTournament.tournament.rounds.flatMap(r => r.pairings);
    
    if (spectatorViewMode === 'grid') {
      grid.innerHTML = games.map((g, i) => {
        const w = spectatorTournament.tournament.players.find(x => x.userId === g.white);
        const b = g.black ? spectatorTournament.tournament.players.find(x => x.userId === g.black) : null;
        const isActive = g.state === 'active';
        const rot = spectatorRotation[g.gameId] || 0;
        return `
          <div class="spec-board-card ${isActive ? 'active' : ''}" data-game-id="${g.gameId}" style="transform: rotate(${spectatorRotation[g.gameId] || 0}deg);">
            <div class="spec-board-header">
              <span class="spec-board-table">Mesa ${i+1}</span>
              <span class="spec-board-status ${isActive ? 'live' : ''}">${isActive ? '● EN VIVO' : 'Esperando'}</span>
            </div>
            <div class="spec-board-mini" style="transform: rotate(${spectatorRotation[g.gameId] || 0}deg);">
              <div class="spec-player spec-white">
                ${w ? '<img src="' + (w.photo || '') + '" alt="" class="spec-avatar">' : '♕'}
                <span>${w ? escapeHtml(w.name) : 'BYE'}</span>
                ${w ? '<span class="spec-rating">' + w.rating + '</span>' : ''}
              </div>
              <div class="spec-vs">vs</div>
              <div class="spec-player spec-black">
                ${g.black ? '<img src="' + (b.photo || '') + '" alt="" class="spec-avatar">' : '♛'}
                <span>${b ? escapeHtml(b.name) : 'BYE'}</span>
                ${b ? '<span class="spec-rating">' + b.rating + '</span>' : ''}
              </div>
              <div class="spec-board-clock">
                <span class="spec-clock-white">${g.whiteTime || '0:00'}</span>
                <span class="spec-vs-mini">:</span>
                <span class="spec-clock-black">${g.blackTime || '0:00'}</span>
              </div>
            </div>
            <div class="spec-board-actions">
              <button class="spec-action-btn" onclick="openSpectatorBoardDetail('${g.gameId}')">Ver</button>
              <button class="spec-action-btn" onclick="rotateBoard('${g.gameId}')">↻</button>
            </div>
          </div>
        `;
      }).join('');
    } else {
      list.innerHTML = games.map((g, i) => {
        const w = spectatorTournament.tournament.players.find(x => x.userId === g.white);
        const b = g.black ? spectatorTournament.tournament.players.find(x => x.userId === g.black) : null;
        const isActive = g.state === 'active';
        return `
          <div class="spec-list-row ${isActive ? 'active' : ''}" data-game-id="${g.gameId}">
            <span>${i+1}</span>
            <span>${w ? escapeHtml(w.name) : 'BYE'}</span>
            <span>${b ? escapeHtml(b.name) : 'BYE'}</span>
            <span>${g.result || (isActive ? '●' : '—')}</span>
            <span>${g.whiteTime || '0:00'} / ${g.blackTime || '0:00'}</span>
            <button class="btn btn-ghost btn-small" onclick="openSpectatorBoardDetail('${g.gameId}')">Ver</button>
          </div>
        `;
      }).join('');
    }
  }

  function openSpectatorBoardDetail(gameId) {
    selectedBoardId = gameId;
    document.getElementById('spec-boards-grid').classList.add('hidden');
    document.getElementById('spec-boards-list').classList.add('hidden');
    document.getElementById('spec-board-detail').classList.remove('hidden');
    updateSpectatorBoardDetail(gameId);
  }

  function updateSpectatorBoardDetail(gameId) {
    const game = spectatorTournament.tournament.rounds.flatMap(r => r.pairings).find(g => g.gameId === gameId);
    if (!game) return;
    const w = spectatorTournament.tournament.players.find(x => x.userId === game.white);
    const b = game.black ? spectatorTournament.tournament.players.find(x => x.userId === game.black) : null;
    const rot = spectatorRotation[gameId] || 0;
    
    document.getElementById('spec-detail-title').textContent = 'Mesa - ' + (w ? w.name : 'BYE') + ' vs ' + (b ? b.name : 'BYE');
    
    const board = $('#spec-detail-board');
    board.style.transform = 'rotate(' + (spectatorRotation[gameId] || 0) + 'deg)';
    // Aquí iría el renderizado del tablero real (usar motor de tablero existente)
    board.innerHTML = '<div style="padding:20px;text-align:center;color:var(--muted);">Tablero en vivo - ' + (w ? w.name : 'BYE') + ' vs ' + (b ? b.name : 'BYE') + '</div>';
    
    // Movimientos
    $('#spec-detail-moves').innerHTML = game.moves.map((m, i) => 
      '<div class="spec-move">' + (Math.floor(i/2)+1) + '. ' + m.white + (m.black ? ' ' + m.black : '') + '</div>'
    ).join('');
  }

  function rotateSpectatorBoard() {
    if (!selectedBoardId) return;
    spectatorRotation[selectedBoardId] = (spectatorRotation[selectedBoardId] || 0) + 180;
    renderSpectatorBoards();
    if (selectedBoardId) updateSpectatorBoardDetail(selectedBoardId);
  }

  function openSpectatorBoardDetail(gameId) {
    selectedBoardId = gameId;
    document.getElementById('spec-boards-grid').classList.add('hidden');
    document.getElementById('spec-boards-list').classList.add('hidden');
    document.getElementById('spec-board-detail').classList.remove('hidden');
    updateSpectatorBoardDetail(gameId);
  }

  // ============ TRANSMISIÓN CONTINUA ============
  function onTournamentStarted() {
    setScreen('tournament-round');
    updateRoundUI();
  }

  function onRoundGenerated(round) {
    updateRoundUI();
    // Si estamos en modo espectador, actualizar tableros
    renderSpectatorBoards();
  }

  function onRoundComplete(round) {
    $('#btn-tour-next-round').classList.remove('hidden');
    if (window.showToast) showToast('Ronda ' + round.number + ' completada');
    // La transmisión CONTINÚA automáticamente a la siguiente ronda
    renderSpectatorBoards();
  }

  function nextRound() {
    $('#btn-tour-next-round').classList.add('hidden');
    updateRoundUI();
  }

  function onTournamentFinished(standings) {
    showStandings(standings);
    setScreen('tournament-standings');
  }

  // ============ UTILIDADES ============
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ============ SINCRONIZACIÓN JUGADORES ============
  function syncTournamentPlayers() {
    var P = window.BCHESS_PROFILE;
    if (!P) return;
    var all = P.listUsers();
    var box = $('#tourney-synced-players');
    if (!box) return;
    if (!all.length) { box.innerHTML = '<p class="muted">No hay jugadores guardados. Juega partidas para que aparezcan aquí.</p>'; box.classList.remove('hidden'); return; }
    box.classList.remove('hidden');
    box.innerHTML = '<h4>Jugadores guardados (' + all.length + ')</h4>' +
      '<div class="synced-grid">' + all.map(function (u) {
        var inTourney = state.participants.some(function (p) { return p.id === u.id; });
        return '<label class="synced-player' + (inTourney ? ' added' : '') + '" data-user-id="' + escapeHtml(u.id) + '">' +
          '<input type="checkbox" ' + (inTourney ? 'checked disabled' : '') + '>' +
          (u.photo ? '<img src="' + escapeHtml(u.photo) + '" alt="">' : '<span class="avatar-ph">' + escapeHtml((u.name || 'J').charAt(0)) + '</span>') +
          '<span class="synced-name">' + escapeHtml(u.name) + '</span>' +
          '<span class="synced-rating">' + (u.rating || '') + '</span>' +
          '<span class="synced-id">#' + escapeHtml(P.shortUserId(u.id)) + '</span>' +
          '</label>';
      }).join('') +
      '<div class="synced-actions"><button id="synced-add-all" class="btn btn-primary btn-small">Añadir seleccionados</button></div>';
    var addAllBtn = $('#synced-add-all');
    if (addAllBtn) addAllBtn.addEventListener('click', function () {
      var checks = box.querySelectorAll('input:checked:not(:disabled)');
      checks.forEach(function (c) { addParticipantById(c.closest('.synced-player').getAttribute('data-user-id')); });
      box.classList.add('hidden');
    });
    box.querySelectorAll('.synced-player').forEach(function (el) {
      el.addEventListener('click', function (e) { if (e.target.type !== 'checkbox') { var cb = el.querySelector('input'); if (cb && !cb.disabled) cb.checked = !cb.checked; } });
    });
  }

  function addParticipantById(userId) {
    var P = window.BCHESS_PROFILE;
    var u = userId && P ? P.getUserById(userId) : null;
    if (!u && P) {
      var inp = $('#tourney-new-player');
      u = { name: (inp && inp.value || '').trim(), id: userId };
    }
    if (!u || !u.name) { showToast('Escribe el nombre del jugador.'); return; }
    if (state.participants.some(function (p) { return p.id === u.id; })) {
      showToast(u.name + ' ya está en el torneo.');
      return;
    }
    state.participants.push({ id: u.id, name: u.name, rating: null, color: 'w', ready: false });
    var input = $('#tourney-new-player');
    if (input) input.value = '';
    loadParticipantsToUI();
    saveParticipantsToStorage();
  }

  // Exponer
  return { init };
})();