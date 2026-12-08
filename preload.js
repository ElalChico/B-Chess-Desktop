'use strict';
const { contextBridge, ipcRenderer } = require('electron');

// En preload (contexto aislado) `require('electron').app` NO existe: `app` solo está
// disponible en el proceso main. Pedir la versión por IPC sincrónico evita
// "Cannot read properties of undefined (reading 'getVersion')".
var appVersion = '2.2.57';
try {
  appVersion = ipcRenderer.sendSync('get-version') || '2.2.57';
} catch (e) {
  appVersion = '2.2.57';
}

// API del puente de escritorio
var desktopApi = {
  platform: process.platform,
  version: appVersion,
  // El renderer usa esto para saber que es la app de escritorio
  isElectron: true
};

// ----- Puente del auto-updater nativo -----
// Antes vivía bajo BCHESS_LAN, pero el renderer (update.js) lo buscaba en
// BCHESS_DESKTOP y nunca se conectaba: la app nunca avisaba ni descargaba.
desktopApi.onUpdateAvailable = function (callback) {
  var handler = function (_e, info) { callback(info); };
  ipcRenderer.on('update-available', handler);
  return function () { ipcRenderer.removeListener('update-available', handler); };
};
desktopApi.onUpdateDownloaded = function (callback) {
  var handler = function (_e, info) { callback(info); };
  ipcRenderer.on('update-downloaded', handler);
  return function () { ipcRenderer.removeListener('update-downloaded', handler); };
};
desktopApi.onUpdateNotAvailable = function (callback) {
  var handler = function (_e, info) { callback(info); };
  ipcRenderer.on('update-not-available', handler);
  return function () { ipcRenderer.removeListener('update-not-available', handler); };
};
desktopApi.onUpdateError = function (callback) {
  var handler = function (_e, err) { callback(err); };
  ipcRenderer.on('update-error', handler);
  return function () { ipcRenderer.removeListener('update-error', handler); };
};
desktopApi.onUpdateProgress = function (callback) {
  var handler = function (_e, p) { callback(p); };
  ipcRenderer.on('update-progress', handler);
  return function () { ipcRenderer.removeListener('update-progress', handler); };
};
desktopApi.downloadUpdate = function () {
  return ipcRenderer.invoke('update-download');
};
desktopApi.quitAndInstall = function () {
  return ipcRenderer.invoke('update-quit-and-install');
};
desktopApi.checkForUpdates = function () {
  return ipcRenderer.invoke('update-check');
};
desktopApi.onAppError = function (callback) {
  var handler = function (_e, info) { callback(info); };
  ipcRenderer.on('app-error', handler);
  return function () { ipcRenderer.removeListener('app-error', handler); };
};
desktopApi.getMainLog = function () {
  return ipcRenderer.invoke('get-main-log');
};
desktopApi.openExternal = function (url) {
  return ipcRenderer.invoke('open-external', String(url || ''));
};

contextBridge.exposeInMainWorld('BCHESS_DESKTOP', desktopApi);

// Helper para obtener la ruta del directorio vendor (para workers en Electron)
desktopApi.getVendorPath = function () {
  // En Electron, __dirname apunta al directorio del ejecutable
  // Necesitamos subir un nivel para llegar al directorio 'js/vendor'
  try {
    const path = require('path');
    // El preload está en el directorio del ejecutable, js/vendor está en el mismo nivel
    return path.join(__dirname, 'js', 'vendor', 'stockfish-19-lite-single.js');
  } catch (e) {
    return null;
  }
};

// Indicar que estamos en Electron para aplicar estilos de body
if (typeof document !== 'undefined') {
  document.body.setAttribute('data-desktop', 'true');
}

// Bridge del relay de transmision B3 (canal separado del juego).
contextBridge.exposeInMainWorld('BCHESS_BROADCAST_NATIVE', {
  // Info del relay local (URLs ws/http para compartir con APK y web)
  getRelayInfo: function () {
    return ipcRenderer.invoke('broadcast-relay-info');
  },
  isElectron: true
});

// Bridge for LAN/TCP (host-only architecture)
contextBridge.exposeInMainWorld('BCHESS_LAN', {
  // Host: crea servidor TCP
  host: function (port) {
    return ipcRenderer.invoke('lan-host', port || 5891);
  },
  // Client: conecta a un host
  connect: function (host, port) {
    return ipcRenderer.invoke('lan-connect', host, port || 5891);
  },
  // Enviar mensaje (línea de texto)
  send: function (target, message) {
    // target puede ser 'client' o la dirección del cliente
    return ipcRenderer.invoke('lan-send', target, message);
  },
  // Cerrar servidor y todas las conexiones
  disconnect: function () {
    return ipcRenderer.invoke('lan-disconnect');
  },
  // IPs LAN del equipo (IPv4) para compartir con el rival
  getLocalAddresses: function () {
    return ipcRenderer.invoke('lan-get-addresses');
  },
  // Suscribirse a mensajes/eventos
  onMessage: function (callback) {
    var handler = function (event, payload) {
      callback(payload);
    };
    ipcRenderer.on('lan-message', handler);
    return function () {
      ipcRenderer.removeListener('lan-message', handler);
    };
  },
  onState: function (callback) {
    var handler = function (event, payload) {
      callback(payload);
    };
    ipcRenderer.on('lan-state', handler);
    return function () {
      ipcRenderer.removeListener('lan-state', handler);
    };
  },
  // Detecta si estamos en Electron (no navegador)
  isElectron: true,
  // El puente del auto-updater ahora vive en BCHESS_DESKTOP; se mantiene aquí
  // por compatibilidad con instalaciones anteriores.
  onUpdateAvailable: desktopApi.onUpdateAvailable,
  onUpdateDownloaded: desktopApi.onUpdateDownloaded,
  onUpdateError: desktopApi.onUpdateError,
  onUpdateProgress: desktopApi.onUpdateProgress,
  downloadUpdate: desktopApi.downloadUpdate,
  quitAndInstall: desktopApi.quitAndInstall
});
