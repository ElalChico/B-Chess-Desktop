/*
 * B-Chess - Relay de transmision B3 standalone.
 *
 * Arranca el relay en cualquier PC para que APK, web y escritorio puedan
 * ver la misma transmision:
 *
 *   node relay-server.js                 -> puerto 5892
 *   node relay-server.js --port 6000     -> otro puerto
 *   node relay-server.js --token clave   -> exige token en la URL
 *
 * Muestra las URLs para compartirlas con los espectadores.
 */
'use strict';

const path = require('path');
const { BroadcastRelay } = require('./js/broadcast-relay.js');

function parseArgs(argv) {
  const args = { port: 5892, token: null, host: '0.0.0.0' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) args.port = parseInt(argv[++i], 10) || args.port;
    else if (arg === '--token' && argv[i + 1]) args.token = argv[++i];
    else if (arg === '--host' && argv[i + 1]) args.host = argv[++i];
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const relay = new BroadcastRelay({
  port: args.port,
  host: args.host,
  token: args.token,
  staticRoot: path.resolve(__dirname),
  onLog: (msg) => console.log('[relay] ' + msg)
});

relay
  .start()
  .then(() => {
    console.log('');
    console.log('  B-Chess relay de transmision (protocolo B3)');
    console.log('  ------------------------------------------------');
    console.log('  Pagina de espectadores: ' + relay.httpUrls()[0] + '/spectator?stream=CODIGO');
    console.log('  Endpoints WebSocket:    ' + relay.localUrls().join('  '));
    if (args.token) console.log('  Token requerido:        ' + args.token);
    console.log('');
    console.log('  Ctrl+C para detener.');
  })
  .catch((err) => {
    console.error('[relay] No se pudo arrancar: ' + (err && err.message ? err.message : err));
    process.exit(1);
  });

process.on('SIGINT', () => {
  relay.stop().then(() => process.exit(0));
});
process.on('SIGTERM', () => {
  relay.stop().then(() => process.exit(0));
});
