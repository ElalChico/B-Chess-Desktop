// qr-payload.js — Parser del QR de emparejamiento bchess://pair
// Idéntico al QrPayload.kt de Android. Mismo formato versionado.

(function (global) {
  'use strict';

  /**
   * @typedef {Object} QrPayload
   * @property {number} version - Versión del payload (1)
   * @property {'bt'|'lan'|'p2p'} transport - Transporte
   * @property {string} name - Nombre visible (opcional)
   * @property {string} mac - MAC Bluetooth 12 hex (bt)
   * @property {string} ip - IPv4 (lan)
   * @property {number} port - Puerto (lan)
   * @property {string} code - Código completo P2P
   * @property {string} short - Código corto 6 dígitos
   * @property {string} k - Reservado para Ed25519
   */

  /** Parsea un texto leído del QR a un QrPayload. */
  function parse(text) {
    var q = String(text || '').trim();
    var lower = q.toLowerCase();

    if (lower.indexOf('bchess://pair') === 0) {
      return parseUri(q);
    }

    // Texto plano: código corto de 6 caracteres → P2P
    if (/^[A-Za-z0-9]{6}$/.test(q)) {
      return make('p2p', { short: q.toUpperCase() });
    }

    // MAC de Bluetooth (12 hex)
    if (/^[0-9a-fA-F]{12}$/.test(q)) {
      return make('bt', { mac: q.toUpperCase() });
    }

    return make('bt');
  }

  function parseUri(uri) {
    var payload = {};
    var qStart = uri.indexOf('?');
    if (qStart >= 0) {
      uri.substring(qStart + 1).split('&').forEach(function (param) {
        var eq = param.indexOf('=');
        if (eq >= 0) {
          var key = param.substring(0, eq).trim().toLowerCase();
          payload[key] = decodeURIComponent(param.substring(eq + 1).trim());
        }
      });
    }

    var t = payload.t || 'bt';
    if (['bt', 'lan', 'p2p'].indexOf(t) < 0) t = 'bt';

    return make(t, {
      version: parseInt(payload.v, 10) || 1,
      name: payload.n || '',
      mac: /^[0-9a-f]{12}$/i.test(payload.m || '') ? payload.m.toUpperCase() : '',
      ip: payload.h || '',
      port: parseInt(payload.p, 10) || 5891,
      code: payload.c || '',
      short: /^[A-Za-z0-9]{6}$/.test(payload.s || '') ? payload.s.toUpperCase() : '',
      k: payload.k || ''
    });
  }

  function make(transport, opts) {
    opts = opts || {};
    return {
      version: opts.version || 1,
      transport: transport,
      name: opts.name || '',
      mac: opts.mac || '',
      ip: opts.ip || '',
      port: opts.port || 5891,
      code: opts.code || '',
      short: opts.short || '',
      k: opts.k || ''
    };
  }

  /** Construye el texto (URI o plano) que debe codificar el QR. */
  function toText(payload) {
    var parts = [];
    if (payload.transport === 'bt') {
      if (payload.mac) parts.push('bchess://pair?v=1&t=bt&m=' + encodeURIComponent(payload.mac));
      else if (payload.name) parts.push('bchess://pair?v=1&t=bt&n=' + encodeURIComponent(payload.name));
    } else if (payload.transport === 'lan') {
      parts.push('bchess://pair?v=1&t=lan&h=' + encodeURIComponent(payload.ip) + '&p=' + payload.port);
    } else if (payload.transport === 'p2p') {
      parts.push('bchess://pair?v=1&t=p2p&c=' + encodeURIComponent(payload.code));
      if (payload.short) parts.push('s=' + encodeURIComponent(payload.short));
    }
    return parts.join('&').replace('&s=', '&s=');
  }

  global.BCHESS_QR_PAYLOAD = {
    parse: parse,
    toText: toText,
    make: make
  };
})(window);
