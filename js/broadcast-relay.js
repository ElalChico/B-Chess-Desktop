/*
 * B-Chess - Relay de transmision B3 (servidor WebSocket + servidor web de espectadores).
 *
 * Modulo Node (CommonJS). NO se carga en el navegador.
 *
 * Lo usa:
 *   - electron-main.js  -> arranca el relay dentro de la app de escritorio.
 *   - relay-server.js   -> arranque standalone (`node relay-server.js`) para
 *                          tener un relay en cualquier PC de la red.
 *
 * Implementa el servidor WebSocket (RFC 6455) sin dependencias externas para
 * no tocar package.json ni obligar a instalar nada.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

// ---------------------------------------------------------------------------
// WebSocket (servidor) sin dependencias
// ---------------------------------------------------------------------------

function encodeFrame(opcode, payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = 0x80 | opcode;
  return Buffer.concat([header, data]);
}

/** Conexion WebSocket de servidor (solo texto, sin compresion). */
class WsConnection {
  constructor(socket, handlers) {
    this.socket = socket;
    this.handlers = handlers || {};
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.fragmentOpcode = 0;
    this.closed = false;

    socket.on('data', (chunk) => this.onData(chunk));
    socket.on('close', () => this.onClose());
    socket.on('error', () => this.onClose());
    socket.setNoDelay(true);
  }

  onData(chunk) {
    if (this.closed) return;
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      const frame = this.readFrame();
      if (!frame) break;
      this.handleFrame(frame);
    }
  }

  readFrame() {
    if (this.buffer.length < 2) return null;
    const b0 = this.buffer[0];
    const b1 = this.buffer[1];
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let offset = 2;
    if (len === 126) {
      if (this.buffer.length < offset + 2) return null;
      len = this.buffer.readUInt16BE(offset);
      offset += 2;
    } else if (len === 127) {
      if (this.buffer.length < offset + 8) return null;
      const big = this.buffer.readBigUInt64BE(offset);
      len = Number(big);
      offset += 8;
    }
    let maskKey = null;
    if (masked) {
      if (this.buffer.length < offset + 4) return null;
      maskKey = this.buffer.slice(offset, offset + 4);
      offset += 4;
    }
    if (this.buffer.length < offset + len) return null;
    const payload = Buffer.from(this.buffer.slice(offset, offset + len));
    if (masked && maskKey) {
      for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i % 4];
    }
    this.buffer = this.buffer.slice(offset + len);
    return { fin, opcode, payload };
  }

  handleFrame(frame) {
    switch (frame.opcode) {
      case 0x0: // continuacion
        this.fragments.push(frame.payload);
        if (frame.fin) this.finishFragments();
        break;
      case 0x1: // texto
      case 0x2: // binario
        if (frame.fin) {
          this.deliver(frame.payload);
        } else {
          this.fragmentOpcode = frame.opcode;
          this.fragments = [frame.payload];
        }
        break;
      case 0x8: // cierre
        this.close();
        break;
      case 0x9: // ping
        this.writeFrame(0xa, frame.payload);
        break;
      case 0xa: // pong
        break;
      default:
        break;
    }
  }

  finishFragments() {
    const payload = Buffer.concat(this.fragments);
    this.fragments = [];
    this.deliver(payload);
  }

  deliver(payload) {
    if (!this.handlers.onMessage) return;
    try {
      this.handlers.onMessage(payload.toString('utf8'));
    } catch (e) {
      if (this.handlers.onError) this.handlers.onError(e);
    }
  }

  writeFrame(opcode, payload) {
    if (this.closed) return false;
    try {
      this.socket.write(encodeFrame(opcode, payload));
      return true;
    } catch (e) {
      this.onClose();
      return false;
    }
  }

  send(text) {
    return this.writeFrame(0x1, text);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try {
      this.socket.write(encodeFrame(0x8, Buffer.from([0x03, 0xe8])));
    } catch (e) {
      /* ignore */
    }
    try {
      this.socket.end();
    } catch (e) {
      /* ignore */
    }
    this.onClose();
  }

  onClose() {
    if (this._closedNotified) return;
    this._closedNotified = true;
    this.closed = true;
    if (this.handlers.onClose) this.handlers.onClose();
  }
}

// ---------------------------------------------------------------------------
// Relay B3
// ---------------------------------------------------------------------------

class BroadcastRelay {
  constructor(options) {
    options = options || {};
    this.port = (options.port !== undefined && options.port !== null) ? options.port : 5892;
    this.host = options.host || '0.0.0.0';
    this.token = options.token || null;
    this.staticRoot = options.staticRoot || path.resolve(__dirname, '..');
    this.spectatorPage = options.spectatorPage || path.join('web', 'spectator.html');
    this.onLog = options.onLog || function () {};
    this.rooms = new Map();
    this.connections = new Set();
    this.clientSeq = 0;
    this.server = http.createServer((req, res) => this.handleHttp(req, res));
    this.server.on('upgrade', (req, socket, head) => this.handleUpgrade(req, socket, head));
  }

  start() {
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.port, this.host, () => {
        const address = this.server.address();
        this.port = address.port;
        this.onLog('Relay B3 escuchando en ' + this.localUrls().join(', '));
        resolve(this);
      });
    });
  }

  stop() {
    for (const conn of this.connections) {
      try {
        conn.close();
      } catch (e) {
        /* ignore */
      }
    }
    this.connections.clear();
    for (const room of this.rooms.values()) {
      if (room.broadcaster) room.broadcaster.conn.close();
      for (const spec of room.spectators.values()) spec.conn.close();
    }
    this.rooms.clear();
    return new Promise((resolve) => this.server.close(() => resolve()));
  }

  localUrls() {
    const urls = ['ws://127.0.0.1:' + this.port];
    for (const addresses of Object.values(os.networkInterfaces())) {
      for (const addr of addresses || []) {
        if (addr.family === 'IPv4' && !addr.internal) {
          urls.push('ws://' + addr.address + ':' + this.port);
        }
      }
    }
    return urls;
  }

  httpUrls() {
    return this.localUrls().map((u) => u.replace(/^ws:/, 'http:'));
  }

  room(streamId) {
    let room = this.rooms.get(streamId);
    if (!room) {
      room = { streamId, broadcaster: null, spectators: new Map(), pending: [] };
      this.rooms.set(streamId, room);
    }
    return room;
  }

  // ------------------------------------------------------------------
  // HTTP: pagina de espectadores + ficheros estaticos
  // ------------------------------------------------------------------

  handleHttp(req, res) {
    const url = new URL(req.url, 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);

    if (pathname === '/api/relay/status') {
      const data = {
        ok: true,
        port: this.port,
        streams: Array.from(this.rooms.values()).map((room) => ({
          streamId: room.streamId,
          broadcaster: !!room.broadcaster,
          spectators: room.spectators.size
        }))
      };
      res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
      return;
    }

    if (pathname === '/' || pathname === '/spectator' || pathname === '/spectator.html') {
      pathname = '/' + this.spectatorPage;
    }

    const safeRoot = path.resolve(this.staticRoot);
    const target = path.resolve(safeRoot, '.' + pathname);
    if (!target.startsWith(safeRoot)) {
      res.writeHead(403, { 'Content-Type': MIME['.txt'] });
      res.end('403');
      return;
    }

    fs.stat(target, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': MIME['.txt'] });
        res.end('404 - no encontrado');
        return;
      }
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store'
      });
      fs.createReadStream(target).pipe(res);
    });
  }

  // ------------------------------------------------------------------
  // WebSocket
  // ------------------------------------------------------------------

  handleUpgrade(req, socket, head) {
    const url = new URL(req.url, 'http://localhost');
    const match = /^\/broadcast\/([^/?#]+)/.exec(url.pathname);
    if (!match) {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const token = url.searchParams.get('token');
    if (this.token && token !== this.token) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const streamId = decodeURIComponent(match[1]);
    const role = (url.searchParams.get('role') || 'spectator').toLowerCase();

    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
    );

    this.clientSeq += 1;
    const client = {
      id: 'c' + this.clientSeq,
      streamId,
      role,
      name: '',
      conn: null
    };
    const conn = new WsConnection(socket, {
      onMessage: (line) => this.onMessage(client, line),
      onClose: () => this.onClose(client)
    });
    client.conn = conn;
    this.connections.add(conn);
    if (head && head.length) conn.onData(head);

    const room = this.room(streamId);
    if (role === 'broadcaster') {
      if (room.broadcaster && room.broadcaster.conn !== conn) {
        try {
          room.broadcaster.conn.send(JSON.stringify({ type: 'error', streamId, code: 'replaced', text: 'Otro emisor ha conectado' }));
          room.broadcaster.conn.close();
        } catch (e) {
          /* ignore */
        }
      }
      room.broadcaster = client;
      this.onLog('Emisor conectado al stream ' + streamId);
      // Los espectadores que entraron ANTES que el emisor tienen su peticion
      // pendiente: se les reenvia para que el emisor les conteste con el
      // joinAck (y por tanto con el snapshot del estado actual).
      for (const pending of room.pending) {
        try {
          room.broadcaster.conn.send(JSON.stringify({
            type: 'join',
            streamId: pending.streamId,
            spectatorName: pending.name || 'Espectador',
            password: pending.password || null,
            ts: Date.now()
          }));
        } catch (e) {
          /* ignore */
        }
      }
    } else {
      this.onLog('Espectador conectado al stream ' + streamId);
    }
    this.broadcastStatus(room);
  }

  onMessage(client, line) {
    const text = String(line || '').trim();
    if (!text) return;
    let message;
    try {
      message = JSON.parse(text);
    } catch (e) {
      return;
    }
    if (!message || typeof message !== 'object' || !message.type) return;
    const room = this.room(client.streamId);

    if (client.role === 'broadcaster') {
      if (message.type === 'joinAck') {
        // El joinAck responde a la primera peticion pendiente.
        const pending = room.pending.shift();
        if (pending) {
          pending.conn.send(text);
          if (message.accepted) {
            room.spectators.set(pending.id, pending);
            pending.joined = true;
          }
        }
        this.broadcastStatus(room);
        return;
      }
      // El resto de mensajes del emisor van a todos los espectadores.
      for (const spectator of room.spectators.values()) {
        spectator.conn.send(text);
      }
      return;
    }

    // Espectador
    if (message.type === 'join') {
      client.name = message.spectatorName || 'Espectador';
      client.password = message.password || null;
      room.pending.push(client);
      if (room.broadcaster) {
        room.broadcaster.conn.send(text);
      } else {
        client.conn.send(
          JSON.stringify({
            type: 'error',
            streamId: client.streamId,
            code: 'no-broadcaster',
            text: 'No hay ninguna transmision activa con ese codigo'
          })
        );
      }
      return;
    }
    if (message.type === 'leave') {
      room.spectators.delete(client.id);
      const idx = room.pending.indexOf(client);
      if (idx >= 0) room.pending.splice(idx, 1);
      if (room.broadcaster) room.broadcaster.conn.send(text);
      this.broadcastStatus(room);
      return;
    }
    if (message.type === 'ping') {
      client.conn.send(JSON.stringify({ type: 'pong', streamId: client.streamId, ts: message.ts || Date.now() }));
      return;
    }
    if (message.type === 'status') {
      return;
    }
  }

  onClose(client) {
    if (client.conn) this.connections.delete(client.conn);
    const room = this.rooms.get(client.streamId);
    if (!room) return;
    if (client.role === 'broadcaster' && room.broadcaster === client) {
      room.broadcaster = null;
      const notice = JSON.stringify({
        type: 'status',
        streamId: client.streamId,
        spectatorCount: room.spectators.size,
        active: false,
        ts: Date.now()
      });
      const error = JSON.stringify({
        type: 'error',
        streamId: client.streamId,
        code: 'closed',
        text: 'El emisor ha cerrado la transmision'
      });
      for (const spectator of room.spectators.values()) {
        spectator.conn.send(notice);
        spectator.conn.send(error);
      }
      this.onLog('Emisor desconectado del stream ' + client.streamId);
    } else {
      const wasSpectator = room.spectators.delete(client.id);
      const idx = room.pending.indexOf(client);
      if (idx >= 0) room.pending.splice(idx, 1);
      if (wasSpectator && room.broadcaster) {
        room.broadcaster.conn.send(
          JSON.stringify({
            type: 'leave',
            streamId: client.streamId,
            spectatorName: client.name || 'Espectador',
            ts: Date.now()
          })
        );
      }
      this.broadcastStatus(room);
    }
    if (!room.broadcaster && room.spectators.size === 0 && room.pending.length === 0) {
      this.rooms.delete(client.streamId);
    }
  }

  broadcastStatus(room) {
    if (!room) return;
    const count = room.spectators.size;
    const message = JSON.stringify({
      type: 'status',
      streamId: room.streamId,
      spectatorCount: count,
      active: !!room.broadcaster,
      ts: Date.now()
    });
    if (room.broadcaster) room.broadcaster.conn.send(message);
    for (const spectator of room.spectators.values()) spectator.conn.send(message);
  }
}

module.exports = { BroadcastRelay, encodeFrame, WsConnection };
