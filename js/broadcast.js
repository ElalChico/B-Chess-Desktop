/*
 * B-Chess Desktop - Cliente del protocolo de transmision/espectador B3.
 *
 * Es una traduccion 1:1 del core comun de B-Chess (shared-core, Kotlin):
 *   shared-core/src/commonMain/kotlin/com/bchess/core/broadcast/BroadcastProtocol.kt
 *   shared-core/src/commonMain/kotlin/com/bchess/core/broadcast/BroadcastManager.kt
 *
 * Reglas:
 *  - El canal de transmision es INDEPENDIENTE del canal de partida (P2P/LAN/IA).
 *    Si el canal falla, la partida en curso no se toca.
 *  - Un mensaje = una linea JSON. El discriminador es "type".
 *  - El estado de espectador es de SOLO LECTURA: nunca toca S.game.
 */
(function (global) {
  'use strict';

  var VERSION = 3;

  var MESSAGE_TYPES = {
    start: true,
    move: true,
    clock: true,
    snapshot: true,
    end: true,
    join: true,
    joinAck: true,
    leave: true,
    status: true,
    ping: true,
    pong: true,
    error: true
  };

  // ----------------------------------------------------------------------
  // Codec
  // ----------------------------------------------------------------------

  var Codec = {
    VERSION: VERSION,

    /** Serializa un mensaje a una linea JSON (sin saltos de linea). */
    encode: function (message) {
      return JSON.stringify(message);
    },

    /** Parsea una linea JSON; devuelve null si no es un mensaje B3 valido. */
    decode: function (line) {
      if (typeof line !== 'string') return null;
      var text = line.trim();
      if (!text || text.length > 262144) return null;
      var parsed;
      try {
        parsed = JSON.parse(text);
      } catch (e) {
        return null;
      }
      if (!parsed || typeof parsed !== 'object') return null;
      if (!parsed.type || !MESSAGE_TYPES[parsed.type]) return null;
      return parsed;
    },

    /** 'e2' -> 12 (a1 = 0, h8 = 63, igual que en el APK). */
    squareToIndex: function (square) {
      if (typeof square !== 'string' || square.length < 2) return -1;
      var file = square.charCodeAt(0) - 97;
      var rank = square.charCodeAt(1) - 49;
      if (file < 0 || file > 7 || rank < 0 || rank > 7) return -1;
      return rank * 8 + file;
    },

    /** 12 -> 'e2' */
    indexToSquare: function (index) {
      var idx = Number(index);
      if (!isFinite(idx) || idx < 0 || idx > 63) return '';
      return String.fromCharCode(97 + (idx % 8)) + String.fromCharCode(49 + Math.floor(idx / 8));
    }
  };

  // ----------------------------------------------------------------------
  // Utilidades
  // ----------------------------------------------------------------------

  function now() {
    return Date.now();
  }

  function randomId(prefix) {
    var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var out = '';
    for (var i = 0; i < 6; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return (prefix || 'b3') + '-' + out;
  }

  /** Normaliza una URL de relay (http/https/ws/wss) a ws:// o wss://. */
  function toWebSocketBase(url) {
    var text = String(url || '').trim();
    if (!text) return '';
    if (/^wss?:\/\//i.test(text)) return text.replace(/\/+$/, '');
    if (/^https:\/\//i.test(text)) return 'wss://' + text.replace(/^https:\/\//i, '').replace(/\/+$/, '');
    if (/^http:\/\//i.test(text)) return 'ws://' + text.replace(/^http:\/\//i, '').replace(/\/+$/, '');
    return 'ws://' + text.replace(/\/+$/, '');
  }

  /** URL completa del endpoint de broadcast para un stream. */
  function buildEndpoint(baseUrl, streamId, role, token) {
    var base = toWebSocketBase(baseUrl);
    if (!base) return '';
    var url = base + '/broadcast/' + encodeURIComponent(streamId) + '?role=' + encodeURIComponent(role);
    if (token) url += '&token=' + encodeURIComponent(token);
    return url;
  }

  // ----------------------------------------------------------------------
  // Cliente
  // ----------------------------------------------------------------------

  /**
   * Cliente B3. Puede actuar como emisor (broadcaster) o como espectador.
   *
   * API publica:
   *   client.startBroadcast(opts)
   *   client.publishMove / publishClock / publishSnapshot / publishEnd
   *   client.stopBroadcast()
   *   client.joinAsSpectator(opts)
   *   client.leaveSpectator()
   *   client.on('state'|'event', callback)
   */
  function BroadcastClient(options) {
    options = options || {};
    this.socketFactory = options.socketFactory || function (url) { return new global.WebSocket(url); };
    this.keepAliveMs = options.keepAliveMs || 15000;
    this.now = options.now || now;

    this.socket = null;
    this.role = null;            // 'broadcaster' | 'spectator'
    this.state = 'idle';         // idle | preparing | live | spectating | error
    this.error = '';
    this.streamId = '';
    this.info = null;            // datos del stream (emisor o espectador)
    this.config = { password: null, maxSpectators: 10 };
    this.spectators = {};        // nombre -> true (solo emisor)
    this.snapshot = null;        // ultimo estado completo conocido
    this.listeners = {};
    this.keepAliveTimer = null;
    this.intentionalClose = false;
  }

  BroadcastClient.prototype.on = function (event, callback) {
    if (typeof callback !== 'function') return function () {};
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
    var self = this;
    return function () {
      var list = self.listeners[event] || [];
      var idx = list.indexOf(callback);
      if (idx >= 0) list.splice(idx, 1);
    };
  };

  BroadcastClient.prototype.emit = function (event, payload) {
    var list = (this.listeners[event] || []).slice();
    for (var i = 0; i < list.length; i++) {
      try {
        list[i](payload);
      } catch (e) {
        if (global.console && console.error) console.error('[broadcast] listener error', e);
      }
    }
  };

  BroadcastClient.prototype.setState = function (state, errorText) {
    this.state = state;
    this.error = errorText || '';
    this.emit('state', {
      state: this.state,
      error: this.error,
      streamId: this.streamId,
      role: this.role,
      spectatorCount: this.spectatorCount()
    });
  };

  BroadcastClient.prototype.spectatorCount = function () {
    return Object.keys(this.spectators).length;
  };

  BroadcastClient.prototype.isOpen = function () {
    return !!(this.socket && this.socket.readyState === 1);
  };

  /** Envia un mensaje B3 por el canal (no lanza excepciones). */
  BroadcastClient.prototype.send = function (message) {
    if (!this.isOpen()) return false;
    try {
      this.socket.send(Codec.encode(message));
      return true;
    } catch (e) {
      return false;
    }
  };

  BroadcastClient.prototype.startKeepAlive = function () {
    this.stopKeepAlive();
    var self = this;
    this.keepAliveTimer = setInterval(function () {
      if (self.role === 'broadcaster' && self.isOpen()) {
        self.send({ type: 'ping', streamId: self.streamId, ts: self.now() });
      }
    }, this.keepAliveMs);
  };

  BroadcastClient.prototype.stopKeepAlive = function () {
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  };

  BroadcastClient.prototype.closeSocket = function () {
    this.stopKeepAlive();
    if (this.socket) {
      try {
        this.socket.close();
      } catch (e) {}
    }
    this.socket = null;
  };

  /** Abre el WebSocket contra el relay y espera a que este listo. */
  BroadcastClient.prototype.open = function (opts) {
    var self = this;
    this.intentionalClose = false;
    var endpoint = buildEndpoint(opts.relayUrl, opts.streamId, opts.role, opts.token);
    if (!endpoint) {
      this.setState('error', 'URL del relay no valida');
      this.emit('event', { type: 'error', message: 'URL del relay no valida' });
      return false;
    }
    this.setState('preparing', '');
    var socket;
    try {
      socket = this.socketFactory(endpoint);
    } catch (e) {
      this.setState('error', 'No se pudo abrir el canal de transmision');
      this.emit('event', { type: 'error', message: String(e && e.message ? e.message : e) });
      return false;
    }
    this.socket = socket;

    socket.onopen = function () {
      if (self.socket !== socket) return;
      self.startKeepAlive();
      if (opts.role === 'broadcaster') {
        self.role = 'broadcaster';
        self.streamId = opts.streamId;
        self.config.password = opts.password || null;
        self.config.maxSpectators = opts.maxSpectators || 10;
        self.info = opts.info || null;
        var start = {
          type: 'start',
          streamId: self.streamId,
          broadcasterName: (self.info && self.info.broadcasterName) || '',
          whiteName: (self.info && self.info.whiteName) || '',
          blackName: (self.info && self.info.blackName) || '',
          gameMode: (self.info && self.info.gameMode) || 'local',
          initialFen: (self.info && self.info.initialFen) || '',
          timeMs: (self.info && self.info.timeMs) || 0,
          incrementMs: (self.info && self.info.incrementMs) || 0,
          startedAt: (self.info && self.info.startedAt) || self.now()
        };
        self.send(start);
        self.setState('live', '');
        self.emit('event', { type: 'started', streamId: self.streamId });
      } else {
        self.role = 'spectator';
        self.streamId = opts.streamId;
        self.localSpectatorName = opts.name || 'Espectador';
        self.send({
          type: 'join',
          streamId: self.streamId,
          spectatorName: self.localSpectatorName,
          password: opts.password || null,
          ts: self.now()
        });
        self.setState('spectating', '');
      }
    };

    socket.onmessage = function (event) {
      if (self.socket !== socket) return;
      var line = (event && typeof event.data === 'string') ? event.data : '';
      var message = Codec.decode(line);
      if (!message) return;
      self.handleMessage(message);
    };

    socket.onerror = function () {
      if (self.socket !== socket) return;
      // onclose llega despues y ya recoge el error.
    };

    socket.onclose = function () {
      if (self.socket !== socket) return;
      self.socket = null;
      self.stopKeepAlive();
      if (self.intentionalClose) {
        self.setState('idle', '');
        self.emit('event', { type: 'closed', reason: 'closed' });
        return;
      }
      self.setState('error', 'Se ha perdido la conexion con el relay');
      self.emit('event', { type: 'closed', reason: 'disconnected' });
    };

    return true;
  };

  // ------------------------------------------------------------------
  // Emisor
  // ------------------------------------------------------------------

  BroadcastClient.prototype.startBroadcast = function (opts) {
    opts = opts || {};
    if (!opts.relayUrl) {
      this.setState('error', 'Indica la URL del relay');
      return false;
    }
    if (!opts.streamId) opts.streamId = randomId('b3');
    this.closeSocket();
    this.spectators = {};
    this.snapshot = null;
    this.info = opts.info || null;
    var opened = this.open({
      relayUrl: opts.relayUrl,
      streamId: opts.streamId,
      role: 'broadcaster',
      token: opts.token,
      password: opts.password,
      maxSpectators: opts.maxSpectators,
      info: opts.info
    });
    if (opened) this.snapshot = this.defaultSnapshot();
    return opened;
  };

  BroadcastClient.prototype.publishMove = function (data) {
    if (this.role !== 'broadcaster' || this.state !== 'live') return false;
    return this.send({
      type: 'move',
      streamId: this.streamId,
      ply: data.ply || 0,
      from: data.from,
      to: data.to,
      promotion: data.promotion || '',
      san: data.san || '',
      uci: data.uci || '',
      fen: data.fen || '',
      ts: this.now()
    });
  };

  BroadcastClient.prototype.publishClock = function (data) {
    if (this.role !== 'broadcaster' || this.state !== 'live') return false;
    return this.send({
      type: 'clock',
      streamId: this.streamId,
      whiteMs: data.whiteMs || 0,
      blackMs: data.blackMs || 0,
      sideToMove: data.sideToMove || 'white',
      paused: !!data.paused,
      ts: this.now()
    });
  };

  BroadcastClient.prototype.publishSnapshot = function (snapshot) {
    if (this.role !== 'broadcaster' || this.state !== 'live') return false;
    if (!snapshot || snapshot.streamId !== this.streamId) return false;
    this.snapshot = snapshot;
    return this.send(snapshot);
  };

  BroadcastClient.prototype.publishEnd = function (data) {
    if (this.role !== 'broadcaster' || this.state !== 'live') return false;
    return this.send({
      type: 'end',
      streamId: this.streamId,
      result: data.result || 'draw',
      reason: data.reason || '',
      finalFen: data.finalFen || '',
      pgn: data.pgn || '',
      ts: this.now()
    });
  };

  BroadcastClient.prototype.stopBroadcast = function (reason) {
    if (this.role === 'broadcaster' && this.streamId) {
      this.send({
        type: 'status',
        streamId: this.streamId,
        spectatorCount: this.spectatorCount(),
        active: false,
        ts: this.now()
      });
    }
    this.intentionalClose = true;
    this.closeSocket();
    this.role = null;
    this.spectators = {};
    this.setState('idle', '');
    this.emit('event', { type: 'closed', reason: reason || 'stopped' });
  };

  // ------------------------------------------------------------------
  // Espectador
  // ------------------------------------------------------------------

  BroadcastClient.prototype.joinAsSpectator = function (opts) {
    opts = opts || {};
    if (!opts.relayUrl) {
      this.setState('error', 'Indica la URL del relay');
      return false;
    }
    if (!opts.streamId) {
      this.setState('error', 'Indica el codigo de transmision');
      return false;
    }
    this.closeSocket();
    this.snapshot = null;
    return this.open({
      relayUrl: opts.relayUrl,
      streamId: opts.streamId,
      role: 'spectator',
      token: opts.token,
      password: opts.password,
      name: opts.name
    });
  };

  BroadcastClient.prototype.leaveSpectator = function (reason) {
    if (this.role === 'spectator' && this.streamId) {
      this.send({
        type: 'leave',
        streamId: this.streamId,
        spectatorName: this.localSpectatorName || 'Espectador',
        ts: this.now()
      });
    }
    this.intentionalClose = true;
    this.closeSocket();
    this.role = null;
    this.setState('idle', '');
    this.emit('event', { type: 'closed', reason: reason || 'left' });
  };

  // ------------------------------------------------------------------
  // Recepcion
  // ------------------------------------------------------------------

  BroadcastClient.prototype.handleMessage = function (message) {
    var self = this;
    switch (message.type) {
      case 'join':
        this.handleJoinRequest(message);
        break;
      case 'joinAck':
        this.handleJoinAck(message);
        break;
      case 'leave':
        if (this.role === 'broadcaster') {
          if (this.spectators[message.spectatorName]) {
            delete this.spectators[message.spectatorName];
            this.emit('event', { type: 'spectatorLeft', name: message.spectatorName });
            this.emitStateCount();
          }
        }
        break;
      case 'move':
        this.applyMove(message);
        break;
      case 'clock':
        this.applyClock(message);
        break;
      case 'snapshot':
        this.applySnapshot(message);
        break;
      case 'start':
        this.applyStart(message);
        break;
      case 'end':
        this.applyEnd(message);
        break;
      case 'status':
        if (this.role === 'broadcaster') {
          this.setState('live', '');
          this.emit('event', { type: 'status', spectatorCount: message.spectatorCount, active: message.active });
        } else {
          this.emit('event', { type: 'status', spectatorCount: message.spectatorCount, active: message.active });
        }
        break;
      case 'ping':
        this.send({ type: 'pong', streamId: this.streamId, ts: this.now() });
        break;
      case 'pong':
        break;
      case 'error':
        this.setState('error', message.text || message.code || 'Error del relay');
        this.emit('event', { type: 'error', message: message.text || message.code });
        break;
      default:
        break;
    }
  };

  BroadcastClient.prototype.emitStateCount = function () {
    this.emit('state', {
      state: this.state,
      error: this.error,
      streamId: this.streamId,
      role: this.role,
      spectatorCount: this.spectatorCount()
    });
  };

  /** Snapshot inicial (estado inicial de la partida) para quien se une. */
  BroadcastClient.prototype.defaultSnapshot = function () {
    var info = this.info || {};
    return {
      streamId: this.streamId,
      fen: info.initialFen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: [],
      whiteName: info.whiteName || '',
      blackName: info.blackName || '',
      whiteMs: info.timeMs || 0,
      blackMs: info.timeMs || 0,
      sideToMove: 'white',
      paused: false,
      ply: 0,
      gameMode: info.gameMode || 'local',
      ts: this.now()
    };
  };

  BroadcastClient.prototype.handleJoinRequest = function (message) {
    if (this.role !== 'broadcaster') return;
    this.emit('event', {
      type: 'joinRequest',
      name: message.spectatorName,
      password: message.password
    });
    var hasPassword = !!(this.config.password && String(this.config.password).length);
    var wrongPassword = hasPassword && message.password !== this.config.password;
    var full = this.spectatorCount() >= (this.config.maxSpectators || 10);
    var accepted = !wrongPassword && !full;
    if (!accepted) {
      this.send({
        type: 'joinAck',
        streamId: this.streamId,
        accepted: false,
        reason: wrongPassword ? 'Contrasena incorrecta' : 'El stream ha alcanzado el limite de espectadores',
        snapshot: null,
        ts: this.now()
      });
      return;
    }
    this.spectators[message.spectatorName] = true;
    this.send({
      type: 'joinAck',
      streamId: this.streamId,
      accepted: true,
      reason: '',
      snapshot: this.snapshot || this.defaultSnapshot(),
      ts: this.now()
    });
    this.send({
      type: 'status',
      streamId: this.streamId,
      spectatorCount: this.spectatorCount(),
      active: true,
      ts: this.now()
    });
    this.emit('event', { type: 'spectatorJoined', name: message.spectatorName });
    this.emitStateCount();
  };

  BroadcastClient.prototype.handleJoinAck = function (message) {
    if (this.role !== 'spectator') return;
    if (!message.accepted) {
      this.setState('error', message.reason || 'No se ha podido entrar en la transmision');
      this.emit('event', { type: 'closed', reason: message.reason || 'rejected' });
      return;
    }
    this.setState('spectating', '');
    if (message.snapshot) this.applySnapshot(message.snapshot);
    this.emit('event', { type: 'joined', streamId: this.streamId });
  };

  BroadcastClient.prototype.applyStart = function (message) {
    if (this.role !== 'spectator') return;
    this.info = {
      streamId: message.streamId,
      broadcasterName: message.broadcasterName,
      whiteName: message.whiteName,
      blackName: message.blackName,
      gameMode: message.gameMode,
      initialFen: message.initialFen,
      timeMs: message.timeMs,
      incrementMs: message.incrementMs,
      startedAt: message.startedAt
    };
    this.applySnapshot({
      streamId: message.streamId,
      fen: message.initialFen,
      moves: [],
      whiteName: message.whiteName,
      blackName: message.blackName,
      whiteMs: message.timeMs,
      blackMs: message.timeMs,
      sideToMove: 'white',
      paused: false,
      ply: 0,
      gameMode: message.gameMode,
      ts: message.startedAt
    });
    this.setState('spectating', '');
  };

  BroadcastClient.prototype.applyMove = function (message) {
    var previous = this.snapshot;
    var moves = previous && previous.moves ? previous.moves.slice() : [];
    if (message.san) moves.push(message.san);
    this.applySnapshot({
      streamId: message.streamId,
      fen: message.fen || (previous && previous.fen) || '',
      moves: moves,
      whiteName: (previous && previous.whiteName) || '',
      blackName: (previous && previous.blackName) || '',
      whiteMs: (previous && previous.whiteMs) || 0,
      blackMs: (previous && previous.blackMs) || 0,
      sideToMove: (message.ply % 2 === 0) ? 'black' : 'white',
      paused: (previous && previous.paused) || false,
      ply: (message.ply || 0) + 1,
      gameMode: (previous && previous.gameMode) || 'local',
      ts: message.ts || this.now()
    });
  };

  BroadcastClient.prototype.applyClock = function (message) {
    var previous = this.snapshot;
    this.applySnapshot({
      streamId: message.streamId,
      fen: (previous && previous.fen) || '',
      moves: (previous && previous.moves) || [],
      whiteName: (previous && previous.whiteName) || '',
      blackName: (previous && previous.blackName) || '',
      whiteMs: message.whiteMs || 0,
      blackMs: message.blackMs || 0,
      sideToMove: message.sideToMove || 'white',
      paused: !!message.paused,
      ply: (previous && previous.ply) || 0,
      gameMode: (previous && previous.gameMode) || 'local',
      ts: message.ts || this.now()
    });
  };

  BroadcastClient.prototype.applyEnd = function (message) {
    var previous = this.snapshot;
    this.applySnapshot({
      streamId: message.streamId,
      fen: message.finalFen || (previous && previous.fen) || '',
      moves: (previous && previous.moves) || [],
      whiteName: (previous && previous.whiteName) || '',
      blackName: (previous && previous.blackName) || '',
      whiteMs: (previous && previous.whiteMs) || 0,
      blackMs: (previous && previous.blackMs) || 0,
      sideToMove: (previous && previous.sideToMove) || 'white',
      paused: true,
      ply: (previous && previous.ply) || 0,
      gameMode: (previous && previous.gameMode) || 'local',
      ts: message.ts || this.now()
    });
    this.emit('event', { type: 'ended', result: message.result, reason: message.reason });
  };

  BroadcastClient.prototype.applySnapshot = function (snapshot) {
    this.snapshot = snapshot;
    this.emit('snapshot', snapshot);
    this.emit('event', { type: 'update', snapshot: snapshot });
  };

  // ----------------------------------------------------------------------

  var api = {
    VERSION: VERSION,
    Codec: Codec,
    Client: BroadcastClient,
    randomId: randomId,
    toWebSocketBase: toWebSocketBase,
    buildEndpoint: buildEndpoint,
    client: null
  };

  global.BCHESS_BROADCAST = api;
})(typeof window !== 'undefined' ? window : globalThis);
