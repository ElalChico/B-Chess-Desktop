'use strict';
const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const net = require('net');
const http = require('http');
const fs = require('fs');
const os = require('os');

let mainWindow = null;
let updateCheckTimer = null;
let updateCheckInProgress = false;
let mediaPlayerServer = null;
let mediaPlayerUrl = '';

// ================= Log de auto-update en disco =================
// Los errores del actualizador no aparecen en consola porque la app se abre
// sin ninguna terminal. Escribirlos en %APPDATA%\\B-Chess-Desktop\\logs\\main.log
// permite diagnosticar por qué falla una actualización.
function userDataDir() {
  try { return app.getPath('userData'); } catch (e) { return os.tmpdir(); }
}

function logPath() {
  var dir = path.join(userDataDir(), 'logs');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
  return path.join(dir, 'main.log');
}

function appendLog(message) {
  try {
    var line = new Date().toISOString() + ' ' + String(message) + '\n';
    fs.appendFileSync(logPath(), line, 'utf8');
  } catch (e) { /* nunca debe reventar la app */ }
}

function logUpdater() { return {
  info: function (msg) { appendLog('[updater] ' + msg); },
  warn: function (msg) { appendLog('[updater][warn] ' + msg); },
  error: function (msg) { appendLog('[updater][error] ' + msg); },
  debug: function () { /* sin ruido */ }
}; }

function readMainLog(limit) {
  try {
    var file = logPath();
    if (!fs.existsSync(file)) return '';
    var lines = fs.readFileSync(file, 'utf8').split('\n');
    return lines.slice(-(limit || 300)).join('\n');
  } catch (e) { return ''; }
}

function startMediaPlayerServer() {
  return new Promise(function (resolve, reject) {
    const playerPath = path.join(__dirname, 'media-player.html');
    mediaPlayerServer = http.createServer(function (req, res) {
      let pathname = '';
      try {
        pathname = new URL(req.url, 'http://127.0.0.1').pathname;
      } catch (error) {
        res.writeHead(400);
        res.end();
        return;
      }

      if ((req.method !== 'GET' && req.method !== 'HEAD') || pathname !== '/') {
        res.writeHead(404, { 'Cache-Control': 'no-store' });
        res.end();
        return;
      }

      fs.readFile(playerPath, function (error, content) {
        if (error) {
          res.writeHead(500, { 'Cache-Control': 'no-store' });
          res.end('No se pudo cargar el reproductor multimedia.');
          appendLog('[media][error] No se pudo leer media-player.html: ' + error.message);
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'strict-origin-when-cross-origin'
        });
        if (req.method === 'HEAD') res.end();
        else res.end(content);
      });
    });

    mediaPlayerServer.once('error', function (error) {
      mediaPlayerServer = null;
      reject(error);
    });
    mediaPlayerServer.listen(0, '127.0.0.1', function () {
      const address = mediaPlayerServer.address();
      mediaPlayerUrl = 'http://127.0.0.1:' + address.port + '/';
      appendLog('[media] Puente local de YouTube listo en ' + mediaPlayerUrl);
      resolve(mediaPlayerUrl);
    });
  });
}

function stopMediaPlayerServer() {
  if (!mediaPlayerServer) return;
  const server = mediaPlayerServer;
  mediaPlayerServer = null;
  mediaPlayerUrl = '';
  server.close(function (error) {
    if (error) appendLog('[media][warn] No se pudo cerrar el servidor local: ' + error.message);
  });
}

// Errores del proceso principal: se escriben en main.log y se reenvían al
// renderer para que aparezcan en la consola de diagnóstico de la app.
process.on('uncaughtException', function (err) {
  appendLog('[main][error] uncaughtException: ' + (err && (err.stack || err.message) || err));
  broadcastToRenderer('app-error', { message: (err && err.message) || String(err) });
});
process.on('unhandledRejection', function (reason) {
  var msg = reason && reason.message ? reason.message : String(reason);
  appendLog('[main][error] unhandledRejection: ' + msg);
  broadcastToRenderer('app-error', { message: msg });
});

// ================= LAN/TCP state (Host-only server) =================
// Se admite UNA partida simultánea por instancia (como el APK).
let lanServer = null;
let lanConnections = new Map(); // remoteAddress:port → net.Socket (libro)
let lanHostGuest = null;        // host: el invitado aceptado (socket activo)
let lanOutbound = null;         // invitado: nuestro socket hacia el anfitrión

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    // Se puede achicar hasta que solo queda el tablero y los relojes
    minWidth: 520,
    minHeight: 460,
    icon: path.join(__dirname, 'icono.ico'),
    backgroundColor: '#000000',
    title: 'B-Chess Desktop',
    autoHideMenuBar: true,
    show: false,
    // Barra de título del mismo color del tema, con botones verdes (Windows)
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#000000',
      symbolColor: '#00ca02',
      height: 41
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // La app suena incluso sin un gesto previo del usuario (IA/rival juegan por ella)
      autoplayPolicy: 'no-user-gesture-required'
    }
  });

  mainWindow.once('ready-to-show', function () {
    if (mainWindow) {
      try { mainWindow.setBackgroundColor('#000000'); } catch (e) {}
      // Arranca maximizada: el tablero aprovecha toda la pantalla del PC
      try { mainWindow.maximize(); } catch (e) {}
      mainWindow.show();
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // Permiso de cámara para el escáner QR de emparejamiento (getUserMedia).
  // Solo se autoriza 'media'; el resto se deniega por seguridad.
  mainWindow.webContents.session.setPermissionRequestHandler(function (webContents, permission, callback) {
    try {
      if (permission === 'media') callback(true);
      else callback(false);
    } catch (e) { callback(false); }
  });

  mainWindow.webContents.setWindowOpenHandler(function ({ url }) {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

// ================= Limpieza mínima de residuos de actualización =================
// Nunca borramos la carpeta `pending` del caché del auto-updater: puede contener
// una actualización ya descargada y esperando al cierre de la app.
// Solo limpiamos `old-files` (papeleras de una actualización ya aplicada).
function cleanupUpdaterCaches() {
  try {
    var localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    var candidates = [
      path.join(localAppData, 'b-chess-desktop-updater', 'old-files'),
      path.join(localAppData, 'B-Chess-Desktop-updater', 'old-files'),
      path.join(localAppData, 'b-chess-desktop', 'old-files'),
      path.join(localAppData, 'B-Chess-Desktop', 'old-files')
    ];
    candidates.forEach(function (dir) {
      try {
        if (!dir || !fs.existsSync(dir)) return;
        fs.readdirSync(dir).forEach(function (entry) {
          try { fs.rmSync(path.join(dir, entry), { recursive: true, force: true }); } catch (e) {}
        });
        try { fs.rmdirSync(dir); } catch (e) {}
      } catch (e) {
        console.error('[updater] no se pudo limpiar', dir, (e && e.message) || e);
      }
    });
  } catch (e) {
    console.error('[updater] cleanupUpdaterCaches:', (e && e.message) || e);
  }
}

// ================= Auto-update desde GitHub Releases (igual que el APK) =================
function setupAutoUpdater() {
  if (process.platform !== 'win32') return;

  autoUpdater.logger = logUpdater();

  // Forzar el feed de GitHub Releases para que siempre apunte al release correcto
  autoUpdater.setFeedURL({
    provider: 'github',
    owner: 'ElalChico',
    repo: 'B-Chess-Desktop'
  });

  // Primero avisa y deja que el usuario decida (botón "Descargar e instalar").
  // autoDownload=false evita que electron-updater descargue solo y luego falle
  // en silencio por falta de app-update.yml.
  // Instalar SOLO cuando el usuario pulsa "Reiniciar ahora" (IPC update-quit-and-install).
  // autoInstallOnAppQuit=true provocaba una SEGUNDA instalación silenciosa al cerrar la app
  // justo después del quitAndInstall explícito (doble instalación).
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;

  autoUpdater.on('checking-for-update', function () {
    appendLog('[updater] buscando actualizaciones...');
  });

  autoUpdater.on('update-not-available', function (info) {
    appendLog('[updater] no hay actualización disponible (actual: ' + info.version + ')');
    if (mainWindow && !mainWindow.isDestroyed()) {
      try { mainWindow.webContents.send('update-not-available', { version: info.version }); } catch (e) {}
    }
  });

  autoUpdater.on('update-available', function (info) {
    appendLog('[updater] actualización disponible: ' + info.version);
    if (mainWindow && !mainWindow.isDestroyed()) {
      try { mainWindow.webContents.send('update-available', { version: info.version }); } catch (e) {}
    }
  });

  autoUpdater.on('update-downloaded', function (info) {
    appendLog('[updater] update descargada: ' + info.version);
    if (mainWindow && !mainWindow.isDestroyed()) {
      try { mainWindow.webContents.send('update-downloaded', { version: info.version }); } catch (e) {}
    }
  });

  autoUpdater.on('download-progress', function (p) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      try { mainWindow.webContents.send('update-progress', { percent: p.percent, transferred: p.transferred, total: p.total, bytesPerSecond: p.bytesPerSecond }); } catch (e) {}
    }
  });

  autoUpdater.on('error', function (err) {
    var msg = err == null ? 'unknown' : (err.stack || err.message || String(err));
    appendLog('[updater][error] ' + msg);
    if (mainWindow && !mainWindow.isDestroyed()) {
      try { mainWindow.webContents.send('update-error', { message: err && err.message ? err.message : 'Error desconocido al actualizar' }); } catch (e) {}
    }
  });

  checkForUpdatesNow();
  // NO hay verificación periódica: solo al abrir la app.
  // El usuario puede forzar verificación desde Ajustes (IPC update-check).
  if (updateCheckTimer) { clearInterval(updateCheckTimer); updateCheckTimer = null; }
}

function checkForUpdatesNow(silent) {
  if (updateCheckInProgress) {
    appendLog('[updater] check ya en progreso, omitiendo');
    return;
  }
  updateCheckInProgress = true;
  autoUpdater.checkForUpdates()
    .catch(function (err) {
      appendLog('[updater][error] checkForUpdates: ' + (err == null ? 'unknown' : err.message));
    })
    .then(function () { updateCheckInProgress = false; });
}

// ================= LAN/TCP bridge (Desktop ↔ Desktop / Desktop ↔ APK) =================
const LAN_PORT = 5891;

function broadcastToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
    mainWindow.webContents.send(channel, payload);
  }
}

function startLanServer(port) {
  return new Promise(function (resolve, reject) {
    if (lanServer || lanHostGuest) {
      stopLanServer(); // cierra servidor y destruye rival previo
    }
    var server = net.createServer(function (socket) {
      var addr = socket.remoteAddress + ':' + socket.remotePort;
      // Si ya había un rival conectado, rechazar extras (una partida simultánea)
      if (lanHostGuest && !lanHostGuest.destroyed) {
        try { socket.destroy(); } catch (e) {}
        return;
      }
      lanHostGuest = socket;
      lanConnections.set(addr, socket);
      broadcastToRenderer('lan-state', { state: 'client_connected', address: addr });

      socket.setEncoding('utf8');
      var buffer = '';

      socket.on('data', function (chunk) {
        buffer += chunk;
        var lines = buffer.split('\n');
        buffer = lines.pop(); // keep incomplete line in buffer
        lines.forEach(function (line) {
          line = line.trim();
          if (line) {
            broadcastToRenderer('lan-message', { from: addr, data: line });
          }
        });
      });

      socket.on('close', function () {
        lanConnections.delete(addr);
        if (lanHostGuest === socket) lanHostGuest = null;
        broadcastToRenderer('lan-state', { state: 'client_disconnected', address: addr });
      });

      socket.on('error', function (err) {
        console.error('[lan] socket error', err);
        lanConnections.delete(addr);
        if (lanHostGuest === socket) lanHostGuest = null;
        broadcastToRenderer('lan-state', { state: 'client_disconnected', address: addr });
      });

      // Handshake: send greeting so guest knows we're alive
      socket.write('BCHESS-PC 1\n');
    });

    server.listen(port || LAN_PORT, '0.0.0.0', function () {
      lanServer = server;
      broadcastToRenderer('lan-state', { state: 'host_ready', port: server.address().port });
      resolve({ port: server.address().port });
    });

    server.on('error', function (err) {
      console.error('[lan] server error', err);
      broadcastToRenderer('lan-state', { state: 'host_error', error: err.message });
      reject(err);
    });
  });
}

function stopLanServer() {
  if (lanHostGuest) {
    try { lanHostGuest.destroy(); } catch (e) {}
    lanHostGuest = null;
  }
  lanConnections.forEach(function (socket, addr) {
    try { socket.destroy(); } catch (e) {}
  });
  lanConnections.clear();
  if (lanServer) {
    try { lanServer.close(); } catch (e) {}
    lanServer = null;
  }
  broadcastToRenderer('lan-state', { state: 'host_stopped' });
  return true;
}

function connectLanClient(host, port) {
  return new Promise(function (resolve, reject) {
    var client = net.createConnection({ host: host, port: port || LAN_PORT }, function () {
      broadcastToRenderer('lan-state', { state: 'guest_connected', host: host, port: client.remotePort });
      client.write('BCHESS-PC 1\n');
      resolve({ host: client.remoteAddress, port: client.remotePort });
    });

    client.setEncoding('utf8');
    var buffer = '';

    client.on('data', function (chunk) {
      buffer += chunk;
      var lines = buffer.split('\n');
      buffer = lines.pop();
      lines.forEach(function (line) {
        line = line.trim();
        if (line) {
          broadcastToRenderer('lan-message', { from: 'host', data: line });
        }
      });
    });

    client.on('close', function () {
      if (lanOutbound === client) lanOutbound = null;
      broadcastToRenderer('lan-state', { state: 'guest_disconnected' });
    });

    client.on('error', function (err) {
      console.error('[lan] client error', err);
      if (lanOutbound === client) lanOutbound = null;
      broadcastToRenderer('lan-state', { state: 'guest_error', error: err.message });
      reject(err);
    });

    // store client globally so we can send messages later
    lanOutbound = client;
    lanConnections.set('client', client);
  });
}

// IPC handlers (async)
ipcMain.handle('lan-host', async function (event, port) {
  return await startLanServer(port);
});

// IPs locales (IPv4, sin loopback) para que el anfitrión pueda compartirlas
ipcMain.handle('lan-get-addresses', async function () {
  try {
    var out = [];
    var ifaces = os.networkInterfaces();
    Object.keys(ifaces || {}).forEach(function (name) {
      (ifaces[name] || []).forEach(function (iface) {
        if (!iface || iface.internal) return;
        var family = iface.family;
        if (family === 'IPv4' || family === 4) out.push({ name: name, address: iface.address });
      });
    });
    return out;
  } catch (e) {
    return [];
  }
});

ipcMain.handle('lan-stop', async function () {
  return stopLanServer();
});

ipcMain.handle('lan-connect', async function (event, host, port) {
  return await connectLanClient(host, port);
});

ipcMain.handle('lan-send', async function (event, target, message) {
  // target 'client' = el rival activo (host→invitado aceptado o invitado→anfitrión)
  var socket = target === 'client'
    ? (lanHostGuest || lanOutbound || lanConnections.get('client'))
    : (lanConnections.get(target) || lanHostGuest || lanOutbound);
  if (!socket) return false;
  try {
    socket.write(message + '\n');
    return true;
  } catch (e) {
    return false;
  }
});

// ================= Versión vía IPC sincrónico (preload aislado) =================
// El preload no puede llamar app.getVersion() directamente; exponemos un handle aquí.
ipcMain.on('get-version', function (event) {
  try { event.returnValue = app.getVersion(); } catch (e) { event.returnValue = '2.2.84'; }
});

// State tracking to prevent double-click / concurrent update issues
let updateInProgress = false;

// Auto-updater — dispara descarga y reinicio desde el renderer
ipcMain.handle('update-download', async () => {
  // Prevent double-click / concurrent execution
  if (updateInProgress) {
    appendLog('[updater] update already in progress, ignoring request');
    return { ok: false, already: true, message: 'Actualización ya en progreso' };
  }
  
  try {
    updateInProgress = true;
    appendLog('[updater] download started (user requested)');
    await autoUpdater.downloadUpdate();
    appendLog('[updater] download completed');
    return { ok: true };
  } catch (e) {
    var msg = (e && e.message) ? e.message : String(e);
    var already = /already.*(downloaded|downloading)|already in progress|already have/i.test(msg);
    appendLog('[updater][error] downloadUpdate: ' + msg);
    return { ok: false, already: already, message: msg };
  } finally {
    updateInProgress = false;
  }
});
ipcMain.handle('update-quit-and-install', () => {
  // Prevent double-click
  if (updateInProgress) {
    appendLog('[updater] install already pending, ignoring second request');
    return { ok: false, message: 'Instalación ya en progreso' };
  }
  
  setImmediate(() => {
    try { autoUpdater.quitAndInstall(false, true); }
    catch (e) { appendLog('[updater][error] quitAndInstall: ' + (e && e.message)); }
  });
  updateInProgress = false;
  return true;
});

// Revisar manualmente (botón "Buscar actualizaciones" / reintento)
ipcMain.handle('update-check', async () => {
  if (updateInProgress) {
    appendLog('[updater] update check already in progress, skipping');
    return { ok: false, message: 'Revisión ya en progreso' };
  }
  
  try {
    updateInProgress = true;
    appendLog('[updater] manual check started');
    checkForUpdatesNow();
    appendLog('[updater] manual check requested');
    return { ok: true };
  } catch (e) {
    appendLog('[updater][error] update-check: ' + (e && e.message ? e.message : e));
    return { ok: false, message: e && e.message ? e.message : 'Error desconocido' };
  } finally {
    updateInProgress = false;
  }
});

// Devuelve las últimas líneas del log del proceso principal para el informe
ipcMain.handle('get-main-log', async function () {
  return readMainLog(300);
});

// Abrir un enlace externo en el navegador del sistema
ipcMain.handle('open-external', async (_event, url) => {
  try {
    var s = String(url || '');
    if (!/^https?:\/\//i.test(s)) return false;
    await shell.openExternal(s);
    return true;
  } catch (e) {
    appendLog('[shell][error] open-external: ' + (e && e.message));
    return false;
  }
});

// Guardar la copia de seguridad (JSON) en la carpeta «backups» de los datos
// de la app (%APPDATA%\B-Chess Desktop\backups), con diálogo para elegir sitio.
ipcMain.handle('backup-save', async (_event, payload) => {
  try {
    var content = String((payload && payload.content) || '');
    var name = String((payload && payload.name) || 'B-Chess-backup.json').replace(/[\\/:*?"<>|]/g, '-');
    var backupsDir = path.join(userDataDir(), 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });
    var result = await dialog.showSaveDialog(mainWindow, {
      title: 'Guardar copia de seguridad de B-Chess',
      defaultPath: path.join(backupsDir, name),
      filters: [{ name: 'Copia de seguridad B-Chess (JSON)', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    fs.writeFileSync(result.filePath, content, 'utf8');
    appendLog('[backup] guardada en ' + result.filePath);
    return { canceled: false, path: result.filePath };
  } catch (e) {
    appendLog('[backup][error] ' + (e && e.message));
    throw e;
  }
});

// Listar copias de seguridad disponibles en la carpeta backups/
ipcMain.handle('backup-list', async () => {
  try {
    var backupsDir = path.join(userDataDir(), 'backups');
    if (!fs.existsSync(backupsDir)) return { backups: [] };
    var files = fs.readdirSync(backupsDir)
      .filter(function (f) { return f.toLowerCase().endsWith('.json'); })
      .map(function (f) {
        var full = path.join(backupsDir, f);
        var stat = fs.statSync(full);
        return {
          name: f,
          path: full,
          size: stat.size,
          mtime: stat.mtimeMs,
          mtimeISO: stat.mtime.toISOString()
        };
      })
      .sort(function (a, b) { return b.mtime - a.mtime; });
    return { backups: files };
  } catch (e) {
    appendLog('[backup-list][error] ' + (e && e.message));
    return { backups: [], error: e.message };
  }
});

// Restaurar copia de seguridad desde ruta absoluta (sin diálogo)
ipcMain.handle('backup-restore', async (_event, payload) => {
  try {
    var filePath = String((payload && payload.path) || '');
    if (!filePath || !fs.existsSync(filePath)) throw new Error('Archivo no encontrado');
    var content = fs.readFileSync(filePath, 'utf8');
    var data = JSON.parse(content);
    return { ok: true, data: data };
  } catch (e) {
    appendLog('[backup-restore][error] ' + (e && e.message));
    return { ok: false, error: e.message };
  }
});

// ── Modo ventana: ocultar/mostrar botones nativos de Electron ──────────────
let windowButtonsHidden = false;

ipcMain.handle('set-window-buttons-hidden', async (event, hidden) => {
  if (!mainWindow || mainWindow.isDestroyed()) return { ok: false, message: 'Ventana no disponible' };
  windowButtonsHidden = !!hidden;
  try {
    if (windowButtonsHidden) {
      // Oculta la barra de título nativa; usaremos la nostra (#top-bar) para controles
      mainWindow.setTitleBarStyle('hidden', {
        titleBarOverlay: {
          color: '#000000',
          symbolColor: '#00ca02',
          height: 41
        }
      });
    } else {
      // Restaura la barra de título nativa
      mainWindow.setTitleBarStyle('default');
    }
    return { ok: true };
  } catch (e) {
    appendLog('[main][error] set-window-buttons-hidden: ' + (e && e.message));
    return { ok: false, message: e && e.message ? e.message : 'Error desconocido' };
  }
});

ipcMain.handle('lan-disconnect', async function () {
  stopLanServer(); // destruye anfitrión + rival aceptado
  if (lanOutbound) try { lanOutbound.destroy(); } catch (e) {}
  lanOutbound = null;
  var client = lanConnections.get('client');
  if (client) try { client.destroy(); } catch (e) {}
  lanConnections.clear();
  return true;
});

ipcMain.handle('media-player-url', async function () {
  if (!mediaPlayerUrl) throw new Error('El reproductor multimedia local no está disponible.');
  return mediaPlayerUrl;
});

// ================= Relay de transmision B3 =================
// Servidor WebSocket que reparte la transmision en vivo entre APK, web y
// escritorio. Es un canal INDEPENDIENTE del juego: si falla, la partida sigue.
let broadcastRelay = null;

function startBroadcastRelay() {
  if (broadcastRelay) return Promise.resolve(broadcastRelayInfo());
  try {
    const { BroadcastRelay } = require('./js/broadcast-relay.js');
    const port = parseInt(process.env.BCHESS_BROADCAST_PORT || '5892', 10) || 5892;
    broadcastRelay = new BroadcastRelay({
      port: port,
      host: '0.0.0.0',
      staticRoot: __dirname,
      onLog: function (msg) { appendLog('[broadcast] ' + msg); }
    });
    return broadcastRelay.start()
      .then(function () { return broadcastRelayInfo(); })
      .catch(function (err) {
        appendLog('[broadcast][error] relay no arrancado: ' + (err && err.message ? err.message : err));
        broadcastRelay = null;
        return null;
      });
  } catch (err) {
    appendLog('[broadcast][error] ' + (err && err.message ? err.message : err));
    broadcastRelay = null;
    return Promise.resolve(null);
  }
}

function broadcastRelayInfo() {
  if (!broadcastRelay) return null;
  return {
    port: broadcastRelay.port,
    wsUrls: broadcastRelay.localUrls(),
    httpUrls: broadcastRelay.httpUrls(),
    spectatorUrl: broadcastRelay.httpUrls()[0] + '/spectator'
  };
}

ipcMain.handle('broadcast-relay-info', async function () {
  if (!broadcastRelay) await startBroadcastRelay();
  return broadcastRelayInfo();
});

// ================= App lifecycle =================
app.whenReady().then(function () {
  return startMediaPlayerServer().catch(function (error) {
    appendLog('[media][error] No se pudo iniciar el puente local de YouTube: ' + error.message);
    return null;
  }).then(function () {
    createWindow();
  });
}).then(function () {
  startBroadcastRelay();
  // Configurar auto-updater DESPUÉS de que la ventana esté lista
  mainWindow.once('ready-to-show', function () {
    setTimeout(setupAutoUpdater, 3000);
  });
  // Borra instaladores de versiones anteriores de la caché de actualización
  cleanupUpdaterCaches();
});

app.on('window-all-closed', function () {
  if (updateCheckTimer) { clearInterval(updateCheckTimer); updateCheckTimer = null; }
  if (process.platform !== 'darwin') app.quit();
  stopLanServer();
  if (broadcastRelay) {
    broadcastRelay.stop();
    broadcastRelay = null;
  }
});

app.on('will-quit', stopMediaPlayerServer);

app.on('activate', function () {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});