/*
 * B-Chess Desktop Â· Actualizador
 * - Electron: autoUpdater nativo (GitHub Releases).
 * - Abre la pantalla #screen-update con novedades, progreso, error y botÃ³n para reinstalar.
 * - En navegador: misma pantalla para comprobar versiÃ³n local vs Ãºltima versiÃ³n disponible.
 */
window.BCHESS_UPDATE = (function () {
  'use strict';

  // Bridge efectivo: primero BCHESS_DESKTOP, fallback a BCHESS_LAN (compatibilidad)
  function deskBridge() {
    return window.BCHESS_DESKTOP || (window.BCHESS_LAN && window.BCHESS_LAN.isElectron ? window.BCHESS_LAN : null);
  }

  var CURRENT_VERSION = '2.2.86'; // Fallback para navegadores
  var REPO = 'ElalChico/B-Chess-Desktop';
  var CHECK_URL = 'https://api.github.com/repos/' + REPO + '/releases/latest';
  var RELEASES_API_URL = 'https://api.github.com/repos/' + REPO + '/releases?per_page=20';
  var ASSET_PREFIX = 'B-Chess-Desktop-';
  var ASSET_SUFFIX = '-Setup.exe';

  // Registro global: se refleja en TODAS las consolas visibles (actualizaciÃ³n,
  // ajustes) para que el usuario siempre pueda copiar el historial completo.
  var LOG_BUFFER = [];
  var LOG_LIMIT = 400;
  // Filtro por defecto: el usuario pidiÃ³ "deben ser solo errores inocentes".
  var diagLevel = 'errors'; // 'errors' | 'all'
  var updateState = null; // { state, version } del update screen visible

  // VersiÃ³n real instalada (IPC sÃ­ncrono definido en preload.js).
  // Fallback: CURRENT_VERSION de este archivo.
  function installedVersion() {
    var d = deskBridge();
    var v = d && d.version ? String(d.version).replace(/^v/, '').trim() : '';
    return v || CURRENT_VERSION;
  }

  // Notas de la versiÃ³n v2.2.67 (editar en cada release)
  var RELEASE_NOTES = [
    { type: 'feat', text: 'ConexiÃ³n P2P: gato 100% vectorial (SVG) sin fondo ni pÃ­xeles â€” respirando, parpadeando, cola mÃ³vil y orejas vivas; verde/Ã¡mbar/rojo segÃºn estado.' },
    { type: 'feat', text: 'ConexiÃ³n exitosa: GIF del gatito conectando el Wi-Fi sobre fondo negro (#000).' },
    { type: 'feat', text: 'ConexiÃ³n perdida/fallida: GIF del gato con el cable roto sobre fondo negro (#000).' },
    { type: 'fix', text: 'ConexiÃ³n P2P: el overlay se cierra SIEMPRE con el botÃ³n Ã— (o clic), aunque se muestre por otra vÃ­a; botÃ³n de cerrar con icono SVG profesional.' },
    { type: 'feat', text: 'Perfil: botÃ³n IMPORTAR HISTORIAL â€” compatible con B-Chess Desktop/APK/PWA, GM-3000 y GM-2000 (JSON o PGN), con deduplicaciÃ³n y vista previa.' },
    { type: 'feat', text: 'Tarjetas de partidas: botÃ³n de favoritos es un alfiler y el footer indica "vs <rival>".' },
    { type: 'fix', text: 'EstadÃ­sticas: tabla con indicadores propios (pÃ­ldoras V/T/D, winrate coloreado) â€” sin neÃ³n ni brillos, y cero fuentes itÃ¡licas.' },
    { type: 'fix', text: 'Setup: 4 iconos SVG en lugar de emojis; botÃ³n "Configurar IA" en pÃ­ldora de una lÃ­nea; pantalla de setup ya no se cuela sobre Ajustes.' },
    { type: 'feat', text: 'Acerca de: sin neÃ³n en el marco del avatar (scan sutil), alias s4mÃ¸th con animaciÃ³n hack (glitch + flicker).' },
    { type: 'feat', text: 'README con botÃ³n en MAYÃšSCULAS a la versiÃ³n web (GitHub Pages) y notas de importaciÃ³n/favoritos.' },
    { type: 'fix', text: 'Toast de actualizaciÃ³n: al detectar nueva versiÃ³n, sale una notificaciÃ³n flotante (facebook-style) abajo a la derecha; clic lleva a la pantalla de actualizaciÃ³n.' },
    { type: 'fix', text: 'Tars de partidas: el tablerito ya no estÃ¡ tapado; badge y footer ahora son franjas estÃ¡ticas (arriba y abajo del board).' },
    { type: 'fix', text: 'Tars de partidas: el botÃ³n de favoritos es un alfiler, mÃ¡s grande (28px).' },
    { type: 'fix', text: 'Ajustes: tarjeta de Notas de versiÃ³n (card-release) mantiene barra de desplazamiento.' },
    { type: 'fix', text: 'DiagnÃ³stico: consola muestra solo errores inocentes por defecto (URLs y rutas sanitizadas).' },
    { type: 'fix', text: 'DiagnÃ³stico: toggle "Solo errores" en la consola, por pantalla y en Ajustes.' },
    { type: 'fix', text: 'Ajustes: sin barras de desplazamiento en controles; la pantalla entera hace scroll.' },
    { type: 'fix', text: 'Ajustes: el label "Vista previa" y la lista de temas ahora quedan arriba/a la derecha del tablero.' },
    { type: 'fix', text: 'Ajustes: fuente normal de la tarjeta de Privacidad (sin cursiva).' },
    { type: 'fix', text: 'Tarjetas de partidas: badge de derrota mÃ¡s grande, franja negra al lado a lado del tablerito y rojo potente.' },
    { type: 'fix', text: 'Tarjetas de partidas: datos del footer en una franja negra; tableros de derrotas en tono gris apagado.' },
    { type: 'fix', text: 'Perfil: card del perfil con estilo hero e avatares mÃ¡s grandes y hermosos.' },
    { type: 'feat', text: 'Favoritos en tars de partidas: estrella que marca partidas favoritas con notas opcionales.' },
    { type: 'feat', text: 'Favoritos: boton "Guardar en favoritos" al revisar una partida guardada por PGN.' },
    { type: 'fix', text: 'Tars de partidas: badge "Derrota" en franja negra para contraste con su marco rojo.' },
    { type: 'fix', text: 'Ajustes: en la vista previa la lista de temas del tablero queda a la derecha del tablero.' },
    { type: 'fix', text: 'Volumen: indicador visible al lado del slider; aplicaciÃ³n real al moverlo.' },
    { type: 'fix', text: 'Barra lateral: el boton de Ajustes queda en la parte inferior del rail.' },
    { type: 'fix', text: 'Descripciones de grÃ¡ficos: fuentes diferentes y colores por grÃ¡fico.' },
    { type: 'fix', text: 'Avatar del perfil: las fotos ahora se ven en la pantalla de perfil (override HUD solucionado).' },
    { type: 'fix', text: 'Pantalla del juego: botones del panel (status) no se cortan ni se empujan hacia la derecha con textos largos.' },
    { type: 'fix', text: 'Pantalla de actualizaciÃ³n: al descargar, el botÃ³n de reinstalar se mantiene visible ("Reinicia para instalar") y "MÃ¡s tarde" no cierra la pantalla.' },
    { type: 'fix', text: 'Pantalla de actualizaciÃ³n: el panel de Novedades ya queda debajo del botÃ³n de descargar e instalar.' },
    { type: 'fix', text: 'Acerca de: avatar mas grande y eliminado el handle de Facebook/handle mencionado.' },
    { type: 'feat', text: 'Ajustes: mueve Notas de versiÃ³n, Acerca de, ActualizaciÃ³n y Consola de diagnÃ³stico a una base con tarjetas coloreadas debajo de los controles.' },
    { type: 'feat', text: 'DiagnÃ³stico: consola global que captura errores de la interfaz y del proceso principal.' },
    { type: 'feat', text: 'Diagnostico: botones para copiar y descargar el log completo en un archivo de texto.' },
    { type: 'feat', text: 'Actualizaciones: boton "Buscar actualizacion" siempre visible con animacion de busqueda.' },
    { type: 'fix', text: 'Actualizaciones: corregido el error de arranque que impedia detectar versiones nuevas.' },
    { type: 'fix', text: 'Actualizaciones: aviso al iniciar la app y boton para descargar e instalar.' },
    { type: 'fix', text: 'Actualizaciones: progreso de descarga, reinicio automatico y consola de diagnostico funcional.' },
    { type: 'fix', text: 'Actualizaciones: deteccion y descarga usan una sola fuente para evitar fallos al instalar.' },
    { type: 'fix', text: 'Foto de perfil: recorte redondo y guardado visible en perfil y barra superior.' },
    { type: 'fix', text: 'Ajustes: vista previa del tablero al lado derecho de los controles.' },
    { type: 'fix', text: 'Partida vs IA: diseno con flexbox y botones compactos.' },
    { type: 'fix', text: 'Interfaz sin emojis, con animaciones sobrias y estilo profesional.' },
    { type: 'feat', text: 'Sistema de Torneos con emparejamientos automaticos y control de relojes.' },
    { type: 'feat', text: 'Rating Glicko-2 propio con RD y volatilidad, visible en el perfil.' },
    { type: 'feat', text: 'Pestana Favoritos en el historial, con notas opcionales y estilo diferenciado.' },
    { type: 'feat', text: 'Compatibilidad P2P Desktop con el APK mediante Firebase y WebRTC.' },
    { type: 'fix', text: 'Premove: ahora permite defender sobre una pieza propia (si el rival la come, tu pieza queda en esa casilla) y el jaque se calcula sobre la posiciÃ³n visual real.' },
    { type: 'fix', text: 'Pantalla completa + Tablero completo: ya no se mezclan modos; al activar Tablero completo se sale de pantalla completa y el tablero deja de ponerse vertical.' },
    { type: 'fix', text: 'Panel de juego: el botÃ³n "Configurar IA" es ahora un engranaje compacto que no tapa los botones de ocultar panel ni acciones.' },
    { type: 'fix', text: 'Final de partida: al terminar, desaparecen los botones "Tablas" y "Rendirse" (no aplican al revisar historial).' },
    { type: 'feat', text: 'RevisiÃ³n de partidas: mantÃ©n pulsado "Siguiente" para avanzar el historial mÃ¡s rÃ¡pido.' },
    { type: 'fix', text: 'Pmove ilimitado: ahora se pueden hacer tantos premoves como se quiera (sin lÃ­mite de 4-5).' },
    { type: 'fix', text: 'Pmove: se cancela al hacer clic fuera del tablero.' },
    { type: 'fix', text: 'Pmove: se cancela automÃ¡ticamente si el rival te pone en jaque (lichess/chess.com behavior).' },
    { type: 'fix', text: 'Pmove: defensa sobre pieza propia permitida; jaque calculado sobre posiciÃ³n visual real.' },
    { type: 'fix', text: 'Salir de revisiÃ³n: vuelve a la pestaÃ±a del perfil que se estaba viendo (Partidas/Favoritos/EstadÃ­sticas).' },
    { type: 'fix', text: 'BotÃ³n "Configurar IA" (engranaje) movido al panel de botones abajo; botÃ³n "Ocultar panel" ahora visible.' },
    { type: 'fix', text: 'SVG del engranaje corregido (path vÃ¡lido, sin errores de renderizado).' },
    { type: 'feat', text: 'BotÃ³n de reproducciÃ³n automÃ¡tica: ahora se convierte en pausa al reproducir (icono de dos barras).' },
    { type: 'feat', text: 'Estilo de reloj: nueva opciÃ³n en ajustes (Borde / Relleno) con vista previa; en modo Relleno el reloj se pinta de verde en tu turno y rojo al agotarse el tiempo, con letras negras.' },
    { type: 'fix', text: 'Botones mÃ¡s grandes en toda la app para mejor usabilidad tÃ¡ctil y de escritorio.' },
    { type: 'fix', text: 'Perfil superior sin brillos ni neones (estilo plano y profesional).' },
    { type: 'fix', text: 'Alias s4mÃ¸th mÃ¡s grande y verde lima, sin brillo ni animaciÃ³n.' },
    { type: 'fix', text: 'About reescrito: la funciÃ³n principal es P2P/LAN; la IA es opciÃ³n secundaria para practicar.' },
    { type: 'fix', text: 'Ajustes: conjunto de piezas movido al lado derecho junto al tema del tablero.' },
    { type: 'fix', text: 'README reestructurado: info del APK primero, cuadro de versiones (desktop/web/apk) abajo de descargas, IA como opciÃ³n secundaria.' },
    { type: 'fix', text: 'Tablero completo + Pantalla completa: el tablero ahora mantiene la perspectiva cuadrada (lado menor del contenedor), ya no se ensancha ni vertical.' },
    { type: 'fix', text: 'Ajustes: vista previa responsive - preview del tablero y columna de temas se adaptan al ancho disponible.' },
    { type: 'fix', text: 'Ajustes: grid de piezas con contenedor escalable - los botones se adaptan al ancho del panel.' },
    { type: 'fix', 'text': 'Fullscreen+Full-board: side-rail visible a la derecha (no tapa relojes).' },
    { type: 'fix', 'text': 'Perfil: grid de juegos muestra jugadores con colores - ganador en verde, perdedor en rojo.' },
    { type: 'fix', 'text': 'Perfil: footer del grid muestra "Jugador1 vs Jugador2" con colores segÃºn resultado.' },
    { type: 'fix', text: 'Corregida codificaciÃ³n de textos: todos los acentos y caracteres especiales de la app vuelven a verse correctamente.' },
    { type: 'fix', text: 'Ajustes: Conjunto de piezas ahora DEBAJO del tablero (a lo ancho); tema del tablero queda al lado derecho.' },
    { type: 'fix', text: 'Ajustes: tablero de vista previa cuadrado garantizado (170x170, aspect-ratio 1, no se estira).' },
    { type: 'fix', text: 'Barra lateral: tooltips (nombres) solo visibles al pasar el mouse; por defecto solo iconos.' },
    { type: 'fix', text: 'Tablero completo + Pantalla completa: relojes con z-index alto - nunca quedan debajo de la barra lateral ni de otros elementos.' },
    { type: 'feat', text: 'Setup: "Volver" regresa a la partida si entraste con el engranaje; si entraste desde el panel lateral, el botÃ³n no aparece.' },
    { type: 'fix', text: 'Barra lateral: ahora visible en Pantalla completa (es parte esencial del software) y oculta solo en Tablero completo.' },
    { type: 'fix', text: 'Barra lateral: el punto verde de "partida en curso" ya no se pierde al re-renderizar el rail.' },
    { type: 'feat', text: 'Modal de fin de partida: el botÃ³n "Nuevo color" es ahora "Configurar partida" (color, reloj y dificultad).' },
    { type: 'fix', text: 'Cache del navegador/service worker actualizado: la web carga siempre la versiÃ³n nueva sin archivos viejos.' },
    { type: 'fix', text: 'Jugador local ahora siempre aparece DEBAJO del tablero (antes se mostraba arriba en algunas resoluciones).' },
    { type: 'feat', text: '"Tablero completo" solo se activa con "Pantalla completa" activa; el side-rail se oculta en ese modo.' },
    { type: 'feat', text: 'About: alias s4mÃ¸th con animaciÃ³n hacking + verde limÃ³n, sintaxis terminal estilo zsh.' },
    { type: 'feat', text: 'Ajustes rediseÃ±ados: estilo profesional con acentos de color por secciÃ³n, sin neÃ³n.' },
    { type: 'fix', text: 'Tablero preview mÃ¡s grande (230px) y botones de piezas de tamaÃ±o uniforme (92Ã—72px).' },
    { type: 'fix', text: 'SelecciÃ³n de piezas y temas siempre visible con borde azul y fondo destacado.' },
    { type: 'fix', text: 'Auto-updater: solo verifica al abrir la app (no en segundo plano cada 30 min).' },
    { type: 'fix', text: 'Icono del .exe corregido: usa icono.ico en lugar del genÃ©rico de Electron.' },
    { type: 'fix', text: 'Release limpio: solo .exe versionado + latest.yml (sin .blockmap ni duplicados).' },
    { type: 'fix', text: 'BotÃ³n \"Ver Release en GitHub\" en pantalla de actualizaciÃ³n (Ãºnico acceso, sin duplicados).' },
    { type: 'fix', text: 'Contraste mejorado en botones primarios (texto oscuro sobre verde, sin blanco ilegible).' },
    { type: 'fix', text: 'CRÃTICO: corregido error de sintaxis en update.js que impedÃ­a arrancar la app (sin barra lateral, sin imÃ¡genes ni botones).' },
    { type: 'fix', text: 'Restaurados barra lateral, imÃ¡genes y botones funcionales en web y en el .exe.' },
    { type: 'fix', text: 'Consolidados los accesos a GitHub Releases: un solo botÃ³n visible en cada pantalla.' },
    { type: 'feat', text: 'Ajustes rediseÃ±ados con pestaÃ±as "General" y "Para devs".' },
    { type: 'feat', text: 'Nuevos estilos de reloj: ClÃ¡sico, Relleno, Minimal y Panel.' },
    { type: 'feat', text: 'Pantalla "Partida vs IA" con imagen del motor y textos mÃ¡s claros.' },
    { type: 'feat', text: 'Perfil: vista de estadÃ­sticas limpia (solo datos, sin ruido visual).' },
    { type: 'fix', text: 'Colores de acento verdes unificados en toda la interfaz.' },
    { type: 'fix', text: 'Auto-updater: instalador en modo per-machine; ahora pide elevaciÃ³n (UAC) y sÃ­ puede actualizar en Program Files.' },
    { type: 'fix', text: 'Ajustes: cambio de piezas y temas mucho mÃ¡s rÃ¡pido (no recarga las 16 imÃ¡genes en cada clic).' },
    { type: 'feat', text: 'Relojes: verde activo mÃ¡s fuerte y visible.' },
    { type: 'feat', text: 'Perfil: foto de perfil mÃ¡s grande y el ELO de B-Chess visible junto al usuario.' },
    { type: 'feat', text: 'ELO de B-Chess (Glicko-2) real: se crea solo, sube con tus partidas vs IA y no se pierde al cambiar de nombre.' },
    { type: 'fix', text: 'Perfil: las estadÃ­sticas caben en un cuadro compacto en lugar de una tabla ancha.' },
    { type: 'fix', text: 'Partida vs IA: el botÃ³n Â«Empezar partidaÂ» queda siempre visible, sin barra de desplazamiento.' },
    { type: 'fix', text: 'ConexiÃ³n P2P/LAN: verde solo cuando estÃ¡ conectado; Ã¡mbar conectando, rojo error y gris desconectado.' },
    { type: 'fix', text: 'Ajustes: el panel Â«Acerca deÂ» pasa a la pestaÃ±a General (ya no estÃ¡ en Â«Para devsÂ»).' },
    { type: 'fix', text: 'Consola limpia: los mÃ³dulos de rating ya no lanzan errores al cargarse en la web.' },
    { type: 'fix', text: 'Ajustes: el panel Â«Acerca deÂ» queda al final de la configuraciÃ³n, debajo de todo lo demÃ¡s.' },
    { type: 'feat', text: 'Top-bar: misma altura (41px) en todas las pantallas; en Inicio muestra avatar compacto (28px) sin nombre.' },
    { type: 'feat', text: 'Perfil Â» EstadÃ­sticas: cuadro de resumen a la izquierda + nuevo grÃ¡fico Â«Historial de ELO (Glicko-2)Â» a la derecha, con rating y RD por partida.' },
    { type: 'feat', text: 'Crear sala: nuevo botÃ³n Â«Crear sala con QRÂ» que muestra QR en pantalla de espera y auto-inicia la partida al conectar el rival.' },
    { type: 'fix', text: 'CÃ³digo de sala: cuando Â«CÃ³digo automÃ¡ticoÂ» estÃ¡ seleccionado, el campo se deshabilita (no editable).' },
    { type: 'feat', text: 'QR: el invitado escanea el QR del anfitriÃ³n y se conecta automÃ¡ticamente sin escribir cÃ³digo.' },
    { type: 'feat', text: 'Top-bar perfil compacto: avatar 34px + username con fuente gaming (Orbitron), estilo neÃ³n.' },
    { type: 'feat', text: 'ConexiÃ³n: fondo completamente negro en todos los estados (Ã©xito, fallo, conectando).' },
    { type: 'feat', text: 'Crear sala con QR: QR 280px en pantalla de espera, sin textos ni botones extra.' },
    { type: 'fix', text: 'Estados de conexiÃ³n (error/ok/conectando): nuevo estilo app con indicador pulsante y sombras.' },
    { type: 'fix', text: 'QR en crear sala: se elimina secciÃ³n previa; ahora solo aparece en modo "Crear sala con QR".' },
    { type: 'feat', text: 'End-modal: colores por resultado (verde victoria / rojo derrota / Ã¡mbar tablas) y botones con colores diferenciados.' },
    { type: 'fix', text: 'BotÃ³n Reiniciar estadÃ­sticas: estilo de software profesional (fondo oscuro, borde rojo, texto rojo brillante).' },
    { type: 'fix', text: 'Ajustes: todos los bloques .form-block con fondo ultra negro #000000.' },
    { type: 'fix', text: 'Estilo de reloj: efecto visible en los relojes de los tableros (IA y P2P/BT/IP).' },
    { type: 'fix', text: 'Volumen: nuevo estilo del slider con feedback visual y aplicaciÃ³n real.' },
    { type: 'fix', text: 'Premove: botones de activaciÃ³n y estilo revisados y funcionando.' },
    { type: 'fix', text: 'Coordenadas del tablero un poco mÃ¡s grandes.' },
    { type: 'feat', text: 'Tarjeta Privacidad rediseÃ±ada: nuevo estilo y colores, mucho mejor diseÃ±ado.' },
    { type: 'feat', text: 'Lista de jugadas: clic en una jugada salta a esa posiciÃ³n de la partida.' }
  ];

  function registerSW() {
    var isAllowed = location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1';
    if (!isAllowed) return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('service-worker.js').then(function () {}).catch(function () {});
  }

  function compareSemver(a, b) {
    var pa = String(a).split('.').map(function (n) { return parseInt(n, 10) || 0; });
    var pb = String(b).split('.').map(function (n) { return parseInt(n, 10) || 0; });
    for (var i = 0; i < 3; i++) {
      if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
    }
    return 0;
  }

  function checkForUpdate() {
    updateConsole('info', 'Verificando actualizaciones en GitHub...');
    updateConsole('debug', 'URL: ' + CHECK_URL);
    updateConsole('debug', 'VersiÃ³n actual (installedVersion): ' + installedVersion());
    updateConsole('debug', 'VersiÃ³n actual (CURRENT_VERSION fallback): ' + CURRENT_VERSION);
    return fetch(CHECK_URL, { headers: { 'Accept': 'application/vnd.github+json' } })
      .then(function (r) { 
        updateConsole('debug', 'Respuesta HTTP: ' + r.status + ' ' + r.statusText);
        return r.ok ? r.json() : null; 
      })
      .then(function (data) {
        if (!data || !data.tag_name) {
          updateConsole('warn', 'No se encontrÃ³ tag_name en la respuesta');
          updateConsole('debug', 'Respuesta completa: ' + JSON.stringify(data).substring(0, 200));
          return null;
        }
        var latest = String(data.tag_name).replace(/^v/, '');
        var current = installedVersion();
        var available = compareSemver(latest, current) > 0;
        updateConsole('info', 'VersiÃ³n disponible (GitHub): ' + latest);
        updateConsole('info', 'VersiÃ³n instalada: ' + current);
        updateConsole('info', 'Â¿ActualizaciÃ³n disponible? ' + (available ? 'SÃ' : 'NO'));
        updateConsole('debug', 'URL del release: ' + (data.html_url || 'N/A'));
        updateConsole('debug', 'Prerelease: ' + data.prerelease + ', Draft: ' + data.draft);
        if (data.body) {
          updateConsole('debug', 'Release notes: ' + data.body.substring(0, 100) + '...');
        }
        return { latest: latest, available: available, url: data.html_url, notes: (data.body || '').trim() };
      })
      .catch(function (e) { 
        updateConsole('error', 'Error al verificar: ' + (e && e.message ? e.message : e));
        return null; 
      });
  }

  // ===== APK-style check: usar releases API completa para encontrar asset exacto =====
  function checkForUpdateAPKStyle() {
    updateConsole('info', 'Verificando actualizaciones (estilo APK)...');
    updateConsole('debug', 'URL: ' + RELEASES_API_URL);
    return fetch(RELEASES_API_URL, { headers: { 'Accept': 'application/vnd.github+json' } })
      .then(function (r) {
        updateConsole('debug', 'Respuesta HTTP: ' + r.status + ' ' + r.statusText);
        return r.ok ? r.json() : null;
      })
      .then(function (releases) {
        if (!releases || !Array.isArray(releases) || releases.length === 0) {
          updateConsole('warn', 'No se encontraron releases');
          return null;
        }
        var current = installedVersion();
        updateConsole('debug', 'VersiÃ³n instalada: ' + current);
        
        var bestMatch = null;
        var bestVersion = null;
        
        for (var i = 0; i < releases.length; i++) {
          var release = releases[i];
          if (!release || !release.tag_name) continue;
          
          var tagVersion = String(release.tag_name).replace(/^v/, '');
          var isNewer = compareSemver(tagVersion, current) > 0;
          
          updateConsole('debug', 'Release ' + (i+1) + ': ' + tagVersion + ' (newer: ' + isNewer + ') prerelease: ' + release.prerelease + ' draft: ' + release.draft);
          
          if (!isNewer) continue;
          if (release.draft) {
            updateConsole('debug', 'Saltando release draft: ' + tagVersion);
            continue;
          }
          
          // Buscar asset del instalador
          var assets = release.assets || [];
          var assetUrl = null;
          var assetSize = 0;
          
          for (var j = 0; j < assets.length; j++) {
            var asset = assets[j];
            var name = asset.name || '';
            // Buscar: B-Chess-Desktop-2.2.39-Setup.exe
            if (name.startsWith(ASSET_PREFIX) && name.endsWith(ASSET_SUFFIX)) {
              // Usar la API oficial de assets para evitar 302
              assetUrl = 'https://api.github.com/repos/' + REPO + '/releases/assets/' + asset.id;
              assetSize = asset.size || 0;
              updateConsole('info', 'Asset encontrado: ' + name + ' (' + formatBytes(assetSize) + ')');
              break;
            }
          }
          
          if (assetUrl) {
            // Comparar con el mejor encontrado hasta ahora
            if (!bestMatch || compareSemver(tagVersion, bestVersion) > 0) {
              bestMatch = {
                latest: tagVersion,
                available: true,
                url: release.html_url,
                notes: (release.body || '').trim(),
                assetUrl: assetUrl,
                assetSize: assetSize,
                releaseName: release.name || 'Release ' + tagVersion
              };
              bestVersion = tagVersion;
            }
          } else {
            updateConsole('warn', 'Release ' + tagVersion + ' no tiene asset del instalador');
          }
        }
        
        if (bestMatch) {
          updateConsole('info', 'ActualizaciÃ³n disponible: ' + bestMatch.latest);
          updateConsole('info', 'Asset URL: ' + bestMatch.assetUrl);
          return bestMatch;
        }
        
        updateConsole('info', 'No hay actualizaciones disponibles');
        return { latest: current, available: false };
      })
      .catch(function (e) {
        updateConsole('error', 'Error estilo APK: ' + (e && e.message ? e.message : e));
        return null;
      });
  }

  function applyUpdateNow() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (reg && reg.waiting) { reg.waiting.postMessage('skipWaiting'); }
      location.reload();
    });
  }

  function renderReleaseNotes() {
    var hosts = document.querySelectorAll('.update-notes-list');
    if (!hosts.length) return;
    var html = RELEASE_NOTES.map(function (n) {
      var prefix = n.type === 'fix' ? '<strong>CorrecciÃ³n</strong>' : (n.type === 'exp' ? '<strong>Experimental</strong>' : '<strong>Nuevo</strong>');
      return '<div class="update-note-item">' + prefix + ' â€” ' + escapeHtml(n.text) + '</div>';
    }).join('');
    Array.prototype.forEach.call(hosts, function (host) { host.innerHTML = html; });
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function setProgress(pct, transferred, total) {
    var p = Math.max(0, Math.min(100, Number(pct) || 0));
    var pairs = [
      ['update-progress-bar', 'update-progress-percent', 'update-progress-bytes', 'update-progress-status'],
      ['settings-progress-bar', 'settings-progress-percent', 'settings-progress-bytes', 'settings-progress-status']
    ];
    pairs.forEach(function (ids) {
      var bar = document.getElementById(ids[0]);
      var pctEl = document.getElementById(ids[1]);
      var bytesEl = document.getElementById(ids[2]);
      var statusEl = document.getElementById(ids[3]);
      if (bar) bar.style.width = p + '%';
      if (pctEl) pctEl.textContent = Math.round(p) + '%';
      if (bytesEl) bytesEl.textContent = formatBytes(transferred || 0) + ' / ' + formatBytes(total || 0);
      if (statusEl) statusEl.textContent = p >= 100 ? 'Instalandoâ€¦' : 'Descargando desde GitHubâ€¦';
    });
  }

  function formatBytes(bytes) {
    var units = ['B', 'KB', 'MB', 'GB'];
    var i = 0;
    var n = Number(bytes) || 0;
    while (n >= 1024 && i < units.length - 1) { n = n / 1024; i++; }
    return (i === 0 ? n + ' ' : n.toFixed(1) + ' ') + units[i];
  }

  function showUpdateScreen(opts) {
    opts = opts || {};
    updateState = opts;
    var ver = opts.version || CURRENT_VERSION;
    var currentVer = installedVersion();
    renderReleaseNotes();
    var cur = document.getElementById('update-current-version');
    if (cur) cur.textContent = 'v' + currentVer;
    var latest = document.getElementById('update-latest-version');
    if (latest) latest.textContent = 'v' + ver;
    var link = document.getElementById('btn-update-release');
    if (link) link.href = 'https://github.com/ElalChico/B-Chess-Desktop/releases/tag/v' + ver;
    var primary = document.getElementById('btn-update-primary');
    var isDesktop = deskBridge() && deskBridge().isElectron;
    if (primary) {
      primary.classList.add('hidden');
      // Reiniciar estilo cuando ya estÃ© descargada
    }
    var pWrap = document.getElementById('update-progress-wrap');
    var errWrap = document.getElementById('update-error-wrap');
    if (opts.state === 'downloading') {
      if (pWrap) pWrap.classList.remove('hidden');
      if (errWrap) errWrap.classList.add('hidden');
      if (primary) primary.classList.add('hidden');
      setProgress(0, 0, 0);
    } else if (opts.state === 'downloaded') {
      if (pWrap) pWrap.classList.remove('hidden');
      if (errWrap) errWrap.classList.add('hidden');
      if (primary) {
        primary.classList.remove('hidden');
        var label = primary.querySelector('.update-btn-label');
        if (label) label.textContent = 'Reinicia para instalar';
      }
      setProgress(100, 0, 0);
      if (statusElVisible()) statusText('Descarga completada. Reinicia para actualizar.');
    } else if (opts.state === 'error') {
      if (pWrap) pWrap.classList.add('hidden');
      if (errWrap) errWrap.classList.remove('hidden');
      var detail = document.getElementById('update-error-detail');
      if (detail) detail.textContent = opts.message || 'Fallo al descargar. Revisa la conexiÃ³n o intÃ©ntalo de nuevo.';
      if (primary) primary.classList.remove('hidden');
      var label2 = primary ? primary.querySelector('.update-btn-label') : null;
      if (label2) label2.textContent = 'Reintentar ahora';
    } else {
      // Estado inicial: mostrar botÃ³n "Descargar e instalar" (Desktop) o "Descargar Desktop" (Web)
      if (pWrap) pWrap.classList.add('hidden');
      if (errWrap) errWrap.classList.add('hidden');
      if (primary) {
        primary.classList.remove('hidden');
        var label3 = primary.querySelector('.update-btn-label');
        if (label3) {
          if (isDesktop) {
            label3.textContent = 'Descargar e instalar';
            primary.onclick = function() { startInstalling(); };
          } else {
            // Web: mostrar botÃ³n que abre diÃ¡logo con informaciÃ³n
            label3.textContent = 'Ver versiones';
            primary.onclick = function() {
              showWebDownloadDialog(ver);
            };
          }
        }
      }
    }
    if (typeof window.setScreen === 'function') window.setScreen('update');
    else if (window.__setScreen) window.__setScreen('update');
  }

  // DiÃ¡logo para web: muestra opciones de descarga
  function showWebDownloadDialog(latestVer) {
    var ok = confirm('La versiÃ³n web ya estÃ¡ actualizada (v' + latestVer + ').' +
      '\n\nÂ¿Quieres descargar la versiÃ³n Desktop para Windows?\n\n' +
      'Esta es una app independiente que puedes ejecutar offline.' +
      '\n\nPulsa Aceptar para abrir la pÃ¡gina de releases en GitHub.');
    if (ok) {
      window.open('https://github.com/ElalChico/B-Chess-Desktop/releases/latest', '_blank');
    }
  }

  function statusElVisible() { return !!document.getElementById('update-progress-status'); }
  function statusText(t) { var s = document.getElementById('update-progress-status'); if (s) s.textContent = t; }

  function wireButtons() {
    var later = document.getElementById('btn-update-later');
    if (later) later.addEventListener('click', function () {
      // Al descargar, no navegar: el botÃ³n de reinstalar debe quedarse visible.
      if (updateState && updateState.state === 'downloaded') {
        if (later) later.classList.add('hidden');
        statusText('La actualizaciÃ³n estÃ¡ descargada. Usa el botÃ³n de reiniciar para instalarla.');
        return;
      }
      if (typeof window.__setScreen === 'function') window.__setScreen('home');
      else if (typeof window.setScreen === 'function') window.setScreen('home');
    });
    var primary = document.getElementById('btn-update-primary');
    if (primary) primary.addEventListener('click', function () {
      var label = primary.querySelector('.update-btn-label');
      var text = label ? label.textContent.trim() : '';
      var desk = deskBridge();
      // Estado "Reiniciar ahora" ? mostrar "Instalando..." antes de cerrar
      if (desk && desk.isElectron && typeof desk.quitAndInstall === 'function' && (text === 'Reinicia ahora' || text === 'Reinicia para instalar')) {
        startInstalling(label);
      } else if (desk && desk.isElectron && typeof desk.downloadUpdate === 'function') {
        doDownloadFlow();
      } else {
        window.location.href = 'https://github.com/ElalChico/B-Chess-Desktop/releases/latest';
      }
    });
    var retry = document.getElementById('btn-update-retry');
    if (retry) retry.addEventListener('click', function () { doDownloadFlow(); });
    var manual = document.getElementById('btn-update-manual');
    if (manual) manual.addEventListener('click', function () {
      window.open('https://github.com/ElalChico/B-Chess-Desktop/releases/latest', '_blank');
    });
  }

  function doDownloadFlow() {
    updateConsole('info', 'Iniciando flujo de descarga...');
    var desk = deskBridge();
    showUpdateScreen({ state: 'downloading', version: desk && desk.version ? (String(desk.version).replace(/^v/, '') || CURRENT_VERSION) : CURRENT_VERSION });
    var settingsProgress = document.getElementById('settings-progress-wrap');
    if (settingsProgress) settingsProgress.style.display = 'block';
    setProgress(0, 0, 0);
    if (desk && typeof desk.downloadUpdate === 'function') {
      updateConsole('download', 'Llamando desk.downloadUpdate()...');
      try {
        var p = desk.downloadUpdate();
        if (p && typeof p.then === 'function') {
          p.then(function (res) {
            if (res && res.ok === false && !res.already) {
              updateConsole('error', 'No se pudo descargar: ' + (res.message || 'error desconocido'));
              showUpdateScreen({ state: 'error', version: CURRENT_VERSION, message: res.message || 'No se pudo descargar la actualizaciÃ³n.' });
            } else if (res && res.already) {
              updateConsole('info', 'La descarga ya estaba en curso');
            }
          }).catch(function (err) {
            updateConsole('error', 'Error de descarga: ' + (err && err.message ? err.message : err));
            showUpdateScreen({ state: 'error', version: CURRENT_VERSION, message: (err && err.message) || 'No se pudo descargar la actualizaciÃ³n.' });
          });
        }
      } catch (e) {
        updateConsole('error', 'Error al iniciar descarga: ' + (e && e.message ? e.message : e));
        showUpdateScreen({ state: 'error', version: CURRENT_VERSION, message: (e && e.message) || 'No se pudo iniciar la descarga.' });
      }
    } else {
      updateConsole('warn', 'No hay bridge de Electron - descarga no disponible');
    }
  }

  // Estado "Instalandoâ€¦": spinner, barra llena animada e instrucciones antes de cerrar la app
  function startInstalling(label) {
    var desk = deskBridge();
    var primary = document.getElementById('btn-update-primary');
    var later = document.getElementById('btn-update-later');
    var bar = document.getElementById('update-progress-bar');
    var pctEl = document.getElementById('update-progress-percent');
    var bytesEl = document.getElementById('update-progress-bytes');
    var statusEl = document.getElementById('update-progress-status');
    if (later) later.classList.add('hidden');
    if (primary) {
      primary.classList.add('installing');
      primary.setAttribute('aria-disabled', 'true');
      var labelEl = primary.querySelector('.update-btn-label');
      if (labelEl) labelEl.innerHTML = '<span class="spinner"></span>Instalandoâ€¦';
    }
    if (bar) { bar.classList.add('installing'); bar.style.width = '100%'; }
    if (pctEl) pctEl.textContent = '100%';
    if (bytesEl) bytesEl.textContent = '';
    if (statusEl) statusEl.textContent = 'Instalando la actualizaciÃ³n. La app se cerrarÃ¡ y volverÃ¡ a abrir sola.';
    setTimeout(function () {
      try { if (desk && typeof desk.quitAndInstall === 'function') desk.quitAndInstall(); } catch (e) {}
    }, 2600);
  }

  // ---------- Electron: recibir eventos del main process ----------
  function wireElectronUpdater() {
    var desk = window.BCHESS_DESKTOP;
    if (!desk || !desk.isElectron) {
      updateConsole('info', 'No es Electron - usando verificaciÃ³n web');
      return false;
    }
    updateConsole('info', 'Iniciando wireElectronUpdater (Electron detectado)');
    updateConsole('debug', 'VersiÃ³n instalada: ' + (desk.version || 'N/A'));

    desk.onUpdateAvailable && desk.onUpdateAvailable(function (info) {
      var ver = (info && info.version) || CURRENT_VERSION;
      updateConsole('download', 'ActualizaciÃ³n disponible: v' + ver);
      updateConsole('info', 'Toast visible abajo a la derecha; clic para instalar.');
      showUpdateAvailableToast(ver, installedVersion());
      updateSettingsStatus({ available: true, latest: ver });
      setCheckBusy(false, 'VersiÃ³n v' + ver + ' disponible', 'ok');
    });
    desk.onUpdateProgress && desk.onUpdateProgress(function (p) {
      var pct = Number(p && p.percent) || 0;
      updateConsole('download', 'Progreso: ' + Math.round(pct) + '% (' + (p.transferred || 0) + ' / ' + (p.total || 0) + ' bytes, ' + (p.bytesPerSecond || 0) + ' B/s)');
      setProgress(pct, Number(p && p.transferred) || 0, Number(p && p.total) || 0);
    });
    desk.onUpdateDownloaded && desk.onUpdateDownloaded(function (info) {
      updateConsole('install', 'ActualizaciÃ³n descargada: ' + (info && info.version || 'N/A'));
      var ver = (info && info.version) || CURRENT_VERSION;
      showUpdateScreen({ state: 'downloaded', version: ver });
    });
    desk.onUpdateError && desk.onUpdateError(function (err) {
      updateConsole('error', 'Error de actualizaciÃ³n: ' + ((err && err.message) || 'error desconocido'));
      showUpdateScreen({ state: 'error', version: (err && err.version) || CURRENT_VERSION, message: (err && err.message) || 'error desconocido' });
      setCheckBusy(false, 'Error de actualizaciÃ³n', 'error');
    });
    // TambiÃ©n escuchar update-not-available
    desk.onUpdateNotAvailable && desk.onUpdateNotAvailable(function (info) {
      updateConsole('info', 'No hay actualizaciÃ³n disponible (versiÃ³n actual: ' + (info && info.version || 'N/A') + ')');
      updateSettingsStatus({ available: false });
      setCheckBusy(false, 'Sin novedades');
    });
    return true;
  }

  // ---------- Navegador: chequeo periÃ³dico al arrancar ----------
  function wireBrowserAutoCheck() {
    if (typeof window.BCHESS_DESKTOP !== 'undefined' && window.BCHESS_DESKTOP.isElectron) return;
    var t = setTimeout(function () {
      checkForUpdateAPKStyle().then(function (info) {
        if (info && info.available) showUpdateScreen({ state: 'initial', version: info.latest });
      });
    }, 1500);
    return function () { clearTimeout(t); };
  }

  function wireBadge() {
    var badge = document.getElementById('version-badge');
    if (!badge) return;
    var v = installedVersion();
    badge.textContent = 'B-Chess Desktop v' + v;
    badge.classList.add('is-clickable');
    badge.title = 'Ver actualizaciones';
    badge.addEventListener('click', function () {
      window.BCHESS_UPDATE.showUpdateScreen && window.BCHESS_UPDATE.showUpdateScreen({ state: 'initial' });
    });
    // Si hay update disponible, mostrar notificaciÃ³n en el pie (lado izquierdo)
    var desk = deskBridge();
    if (desk && typeof desk.onUpdateAvailable === 'function') {
      desk.onUpdateAvailable(function (info) {
        var latest = String((info && info.version) || '?').replace(/^v/, '');
        if (latest && latest !== installedVersion()) {
          badge.textContent = 'v' + installedVersion() + ' â†’ v' + latest;
          badge.classList.add('update-available');
          badge.title = 'Descargar v' + latest;
          // Mostrar notificaciÃ³n en el pie (lado izquierdo)
          var noticeCard = document.getElementById('update-notice-card');
          var noticeCurrent = document.getElementById('update-notice-current');
          var noticeLatest = document.getElementById('update-notice-latest');
          if (noticeCard) noticeCard.classList.remove('hidden');
          if (noticeCurrent) noticeCurrent.textContent = 'v' + installedVersion();
          if (noticeLatest) noticeLatest.textContent = 'v' + latest;
          showUpdateAvailableToast(latest, installedVersion());
        } else {
          var noticeCard = document.getElementById('update-notice-card');
          if (noticeCard) noticeCard.classList.add('hidden');
        }
      });
    }
    // En Electron la Ãºnica fuente de verdad es electron-updater (eventos del main
    // process). La consulta directa a la API de GitHub se usa solo en el navegador:
    // si las dos fuentes se mezclan, el renderer puede anunciar una versiÃ³n que
    // electron-updater no tiene cacheada y el botÃ³n de descarga falla.
    if (!desk || !desk.isElectron) {
      checkForUpdateAPKStyle().then(function (info) {
        if (info && info.available) {
          var latest = info.latest;
          badge.textContent = 'v' + installedVersion() + ' â†’ v' + latest;
          badge.classList.add('update-available');
          badge.title = 'Descargar v' + latest;
          var noticeCard = document.getElementById('update-notice-card');
          var noticeCurrent = document.getElementById('update-notice-current');
          var noticeLatest = document.getElementById('update-notice-latest');
          if (noticeCard) noticeCard.classList.remove('hidden');
          if (noticeCurrent) noticeCurrent.textContent = 'v' + installedVersion();
          if (noticeLatest) noticeLatest.textContent = 'v' + latest;
          showUpdateAvailableToast(latest, installedVersion());
        }
      });
    }
  }

  // ---------- Chequeo desde Configurciones (llamado desde renderer) ----------
  // Retorna la promesa con info de actualizaciÃ³n para que el renderer pueda mostrarla
  function checkForUpdateFromSettings() {
    var desk = deskBridge();
    if (desk && desk.isElectron && typeof desk.checkForUpdates === 'function') {
      // El resultado llega por los eventos update-available / update-not-available.
      return desk.checkForUpdates().then(function () { return null; });
    }
    return checkForUpdateAPKStyle();
  }

  // Estado visual del botÃ³n "Buscar actualizaciÃ³n": spinner real, brillo
  // animado y texto de estado. Se limpia con el evento que llega del main.
  var checkTimeout = null;
  function setCheckBusy(busy, message, kind) {
    var btn = document.getElementById('btn-check-updates');
    var status = document.getElementById('update-check-status');
    if (btn) {
      btn.classList.toggle('busy', !!busy);
      btn.disabled = !!busy;
      var label = btn.querySelector('.check-label');
      if (label) label.textContent = busy ? 'Buscandoâ€¦' : 'Buscar actualizaciÃ³n';
    }
    if (status) {
      status.className = 'update-check-status' + (busy ? ' busy' : (kind ? ' ' + kind : ''));
      status.textContent = message || (busy ? 'Consultando GitHub' : '');
    }
    if (checkTimeout) { clearTimeout(checkTimeout); checkTimeout = null; }
    if (busy) {
      checkTimeout = setTimeout(function () {
        setCheckBusy(false, 'La bÃºsqueda tardÃ³ demasiado. Revisa tu conexiÃ³n.', 'error');
        updateConsole('warn', 'La bÃºsqueda de actualizaciones superÃ³ el tiempo de espera');
      }, 20000);
    }
  }

  // Mostrar estado en la secciÃ³n de Configurciones
  function updateSettingsStatus(info) {
    var curEl = document.getElementById('update-current-v');
    var latestEl = document.getElementById('update-latest-v');
    var actionsWrap = document.getElementById('update-actions-wrap');
    var progressWrap = document.getElementById('settings-progress-wrap');
    var statusMsg = document.getElementById('update-status-msg');
    
    if (!curEl || !latestEl) return;
    
    // Mostrar versiÃ³n actual
    curEl.textContent = 'v' + installedVersion();
    
    if (info && info.available) {
      latestEl.textContent = 'v' + info.latest;
      // Mostrar acciones de actualizaciÃ³n
      if (actionsWrap) actionsWrap.style.display = 'block';
      if (statusMsg) statusMsg.textContent = 'ActualizaciÃ³n disponible v' + info.latest + ' - Haz clic en "Descargar e instalar"';
      // Ocultar progreso si estaba mostrando
      if (progressWrap) progressWrap.style.display = 'none';
      // Mostrar notificaciÃ³n en el pie (lado izquierdo)
      var noticeCard = document.getElementById('update-notice-card');
      var noticeCurrent = document.getElementById('update-notice-current');
      var noticeLatest = document.getElementById('update-notice-latest');
      if (noticeCard) noticeCard.classList.remove('hidden');
      if (noticeCurrent) noticeCurrent.textContent = 'v' + installedVersion();
      if (noticeLatest) noticeLatest.textContent = 'v' + info.latest;
    } else if (info && !info.available) {
      var curVer = installedVersion();
      latestEl.textContent = 'v' + curVer + ' (Ãºltima)';
      if (actionsWrap) actionsWrap.style.display = 'none';
      if (statusMsg) statusMsg.textContent = 'Ya tienes la Ãºltima versiÃ³n v' + curVer;
      var noticeCard = document.getElementById('update-notice-card');
      if (noticeCard) noticeCard.classList.add('hidden');
    } else {
      // Error o aÃºn comprobando
      latestEl.textContent = 'Checkingâ€¦';
      if (actionsWrap) actionsWrap.style.display = 'none';
      if (statusMsg) statusMsg.textContent = 'No se pudo verificar la actualizaciÃ³n. Revisa tu conexiÃ³n.';
      if (progressWrap) progressWrap.style.display = 'none';
    }
  }

  // Aplicar el estado a la UI de settings
  function applySettingsUpdateState(info) {
    updateSettingsStatus(info);
  }

  // Wire settings update buttons
  function wireSettingsUpdateButtons() {
    var btnCheck = document.getElementById('btn-check-updates');
    var btnUpdateNow = document.getElementById('btn-update-now');
    var btnUpdateLater = document.getElementById('btn-update-later-settings');
    
    if (!btnCheck) return;
    
    btnCheck.addEventListener('click', function () {
      setCheckBusy(true);
      updateConsole('info', 'BÃºsqueda manual de actualizaciones iniciada');
      var latestEl = document.getElementById('update-latest-v');
      if (latestEl) latestEl.textContent = 'Buscandoâ€¦';
      var statusMsg = document.getElementById('update-status-msg');
      if (statusMsg) statusMsg.textContent = 'Consultando el servidor de actualizacionesâ€¦';

      window.BCHESS_UPDATE.checkForUpdateFromSettings().then(function (info) {
        if (!info) return; // En Electron el resultado llega por eventos
        updateSettingsStatus(info);
        setCheckBusy(false, info.available ? ('VersiÃ³n v' + info.latest + ' disponible') : 'Sin novedades', info.available ? 'ok' : '');
      }).catch(function (err) {
        setCheckBusy(false, 'No se pudo consultar', 'error');
        updateConsole('error', 'Error al buscar actualizaciones: ' + (err && err.message ? err.message : err));
        if (statusMsg) statusMsg.textContent = 'Error al verificar actualizaciÃ³n. Revisa el diagnÃ³stico.';
      });
    });
    
    if (btnUpdateNow) {
      btnUpdateNow.addEventListener('click', function () {
        // Trigger the Electron download flow
        var desk = window.BCHESS_UPDATE.deskBridge();
        if (desk && desk.isElectron && typeof desk.downloadUpdate === 'function') {
          window.BCHESS_UPDATE.doDownloadFlow();
        } else {
          // Fallback: abrir releases en navegador
          window.open('https://github.com/ElalChico/B-Chess-Desktop/releases/latest', '_blank');
        }
      });
    }
    
    if (btnUpdateLater) {
      btnUpdateLater.addEventListener('click', function () {
        if (typeof window.__setScreen === 'function') window.__setScreen('settings');
        else if (typeof window.setScreen === 'function') window.setScreen('settings');
      });
    }
    
    // Botones del notice card (pie, lado izquierdo)
    var btnNoticeDownload = document.getElementById('btn-notice-download');
    var btnNoticeNotes = document.getElementById('btn-notice-notes');
    var btnNoticeLater = document.getElementById('btn-notice-later');
    
    if (btnNoticeDownload) {
      btnNoticeDownload.addEventListener('click', function () {
        var desk = window.BCHESS_UPDATE.deskBridge();
        if (desk && desk.isElectron && typeof desk.downloadUpdate === 'function') {
          window.BCHESS_UPDATE.doDownloadFlow();
        } else {
          window.open('https://github.com/ElalChico/B-Chess-Desktop/releases/latest', '_blank');
        }
      });
    }
    if (btnNoticeNotes) {
      btnNoticeNotes.addEventListener('click', function () {
        window.open('https://github.com/ElalChico/B-Chess-Desktop/releases', '_blank');
      });
    }
    if (btnNoticeLater) {
      btnNoticeLater.addEventListener('click', function () {
        var noticeCard = document.getElementById('update-notice-card');
        if (noticeCard) noticeCard.classList.add('hidden');
      });
    }
    
    // BotÃ³n notas de versiÃ³n en settings
    var btnReleaseNotes = document.getElementById('btn-release-notes');
    if (btnReleaseNotes) {
      btnReleaseNotes.addEventListener('click', function () {
        window.open('https://github.com/ElalChico/B-Chess-Desktop/releases', '_blank');
      });
    }
    
    // Botones de la consola
    var btnConsoleClear = document.getElementById('btn-console-clear');
    var btnConsoleCopy = document.getElementById('btn-console-copy');
    var btnConsoleToggle = document.getElementById('btn-console-toggle');
    
    if (btnConsoleClear) {
      btnConsoleClear.addEventListener('click', function() {
        clearConsole();
      });
    }
    if (btnConsoleCopy) {
      btnConsoleCopy.addEventListener('click', function() {
        copyConsole();
      });
    }
    if (btnConsoleToggle) {
      btnConsoleToggle.addEventListener('click', function() {
        var consoleWrap = document.getElementById('update-console-wrap');
        if (consoleWrap) consoleWrap.classList.add('hidden');
      });
    }
    var btnConsoleDownload = document.getElementById('btn-console-download');
    if (btnConsoleDownload) btnConsoleDownload.addEventListener('click', downloadConsole);

    var diagClear = document.getElementById('btn-diagnostics-clear');
    var diagCopy = document.getElementById('btn-diagnostics-copy');
    var diagDownload = document.getElementById('btn-diagnostics-download');
    if (diagClear) diagClear.addEventListener('click', clearConsole);
    if (diagCopy) diagCopy.addEventListener('click', copyConsole);
    if (diagDownload) diagDownload.addEventListener('click', downloadConsole);

    // Wire toggle de nivel (solo errores por defecto)
    ['btn-diag-level-update', 'btn-diag-level-settings'].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.addEventListener('click', function () {
        setDiagLevel(diagLevel === 'errors' ? 'all' : 'errors');
      });
    });
    setDiagLevel(diagLevel);

    // Inicializar consola
    updateConsole('info', 'Consola de diagnÃ³stico inicializada');
    updateConsole('info', 'VersiÃ³n actual: v' + installedVersion());
    updateConsole('info', 'URL de releases: https://github.com/ElalChico/B-Chess-Desktop/releases');
    updateConsole('debug', 'Bridge disponible: ' + (!!deskBridge()));
    if (deskBridge()) {
      updateConsole('debug', 'Es Electron: ' + (!!deskBridge().isElectron));
    }
  }

  // ===== Console Logging para diagnÃ³stico =====
  function consoleEntryHtml(entry) {
    var div = document.createElement('div');
    div.className = 'update-console-line';
    var time = document.createElement('span');
    time.className = 'update-console-time';
    time.textContent = entry.time;
    var level = document.createElement('span');
    level.className = 'update-console-level ' + entry.level;
    level.textContent = entry.level.toUpperCase();
    var msg = document.createElement('span');
    msg.className = 'update-console-msg';
    msg.textContent = entry.msg;
    div.appendChild(time);
    div.appendChild(level);
    div.appendChild(msg);
    return div;
  }

  // Sanitiza una lÃ­nea de log: quita credenciales, rutas y urls largas.
  function sanitizeLine(str) {
    var s = String(str == null ? '' : str);
    s = s.replace(/(?:[A-Za-z]:\\[^\s'"\)\]\}]+|\/Users\/[^\s'"\)\]\}]+|file:\/\/[^\s'"\)\]\}]+)/g, '[ruta]');
    s = s.replace(/https?:\/\/[^\s'"\)\]\}]+/g, '[url]');
    s = s.replace(/[A-Za-z0-9_\-]{22,}/g, '[token]');
    s = s.replace(/\s+/g, ' ').trim();
    return s.slice(0, 140) || '[log]';
  }

  function renderConsole() {
    var nodes = document.querySelectorAll('.update-console');
    if (!nodes.length) return;
    Array.prototype.forEach.call(nodes, function (node) {
      var atBottom = node.scrollHeight - node.scrollTop - node.clientHeight < 40;
      var frag = document.createDocumentFragment();
      LOG_BUFFER.forEach(function (entry) {
        if (diagLevel === 'errors' && entry.level !== 'error') return;
        frag.appendChild(consoleEntryHtml(entry));
      });
      node.innerHTML = '';
      node.appendChild(frag);
      if (atBottom) node.scrollTop = node.scrollHeight;
    });
  }

  function updateConsole(level, msg) {
    var now = new Date();
    var entry = {
      time: now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      level: String(level || 'info'),
      msg: sanitizeLine(msg)
    };
    LOG_BUFFER.push(entry);
    if (LOG_BUFFER.length > LOG_LIMIT) LOG_BUFFER.splice(0, LOG_BUFFER.length - LOG_LIMIT);
    var nodes = document.querySelectorAll('.update-console');
    Array.prototype.forEach.call(nodes, function (node) {
      if (diagLevel === 'errors' && entry.level !== 'error') return;
      var atBottom = node.scrollHeight - node.scrollTop - node.clientHeight < 40;
      node.appendChild(consoleEntryHtml(entry));
      while (node.childElementCount > LOG_LIMIT) node.removeChild(node.firstChild);
      if (atBottom) node.scrollTop = node.scrollHeight;
    });
    console.log('[' + entry.level.toUpperCase() + ']', entry.msg);
  }

  // Alterna el filtro de la consola: 'errors' (solo errores) | 'all' (todo)
  function setDiagLevel(mode) {
    diagLevel = mode === 'all' ? 'all' : 'errors';
    renderConsole();
    var btns = document.querySelectorAll('.diag-level-btn');
    Array.prototype.forEach.call(btns, function (b) {
      if (b) {
        b.classList.toggle('active', diagLevel === 'errors');
        var label = b.querySelector('.diag-level-label');
        if (label) label.textContent = diagLevel === 'errors' ? 'Solo errores' : 'Mostrar todo';
      }
    });
  }


  function getLogText() {
    return LOG_BUFFER.map(function (e) { return e.time + ' [' + e.level.toUpperCase() + '] ' + e.msg; }).join('\n');
  }

  // El log del proceso principal (electron-main.js) se escribe en main.log.
  // Lo incluimos en el informe para que el usuario pueda enviar un solo archivo.
  function buildFullLog() {
    var base = getLogText();
    var desk = deskBridge();
    if (!(desk && desk.isElectron && typeof desk.getMainLog === 'function')) {
      return Promise.resolve(base);
    }
    return desk.getMainLog().then(function (mainLog) {
      if (!mainLog) return base;
      return base + '\n\n===== LOG PRINCIPAL (main.log) =====\n' + mainLog;
    }).catch(function () { return base; });
  }

  function clearConsole() {
    LOG_BUFFER.length = 0;
    renderConsole();
    updateConsole('info', 'Registro limpiado');
  }

  function copyConsole() {
    buildFullLog().then(function (text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          updateConsole('info', 'Log copiado al portapapeles');
          showGlobalToast('Log copiado al portapapeles');
        }).catch(function () { fallbackCopy(text); });
      } else {
        fallbackCopy(text);
      }
    });
  }

  function downloadConsole() {
    buildFullLog().then(function (text) {
      try {
        var stamp = new Date().toISOString().replace(/[:.]/g, '-');
        var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'bchess-diagnostico-' + stamp + '.txt';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        updateConsole('info', 'Log descargado como archivo de texto');
      } catch (e) {
        updateConsole('error', 'No se pudo descargar el log: ' + (e && e.message ? e.message : e));
      }
    });
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      updateConsole('info', 'Log copiado al portapapeles (fallback)');
    } catch (e) {
      updateConsole('error', 'No se pudo copiar: ' + e.message);
    }
    document.body.removeChild(ta);
  }
  
  // Toast flotante de "actualizaciÃ³n disponible" â€” Ã­cono pequeÃ±o, dos lÃ­neas.
  function showUpdateAvailableToast(latest, current) {
    var el = document.getElementById('update-available-toast');
    if (!el) return;
    var versionEl = el.querySelector('.toast-version');
    if (versionEl) versionEl.textContent = 'Nueva versiÃ³n disponible: v' + String(latest).replace(/^v/, '');
    el.classList.remove('hidden');
    var handle = function (e) {
      var close = e.target.closest('.toast-close');
      if (close) {
        e.preventDefault();
        hideUpdateAvailableToast();
        return;
      }
      e.preventDefault();
      if (typeof window.setScreen === 'function') window.setScreen('update');
      else if (window.__setScreen) window.__setScreen('update');
    };
    el._toastHandler = handle;
    el.addEventListener('click', handle);
  }
  function hideUpdateAvailableToast() {
    var el = document.getElementById('update-available-toast');
    if (el) el.classList.add('hidden');
  }

  // Toast global flotante (para avisos post-actualizaciÃ³n)
  function showGlobalToast(msg) {
    var t = document.getElementById('update-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'update-toast';
      t.className = 'update-toast';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(showGlobalToast._t);
    showGlobalToast._t = setTimeout(function () { t.classList.remove('show'); }, 3800);
  }

  // VersiÃ³n vista en el arranque anterior: si cambiÃ³, acabamos de actualizar ? avisar
  function notifyIfUpdated() {
    try {
      var key = 'bchess-last-seen-version';
      var seen = localStorage.getItem(key);
      var cur = installedVersion();
      if (seen && seen !== cur) {
        showGlobalToast('B-Chess Desktop actualizado a v' + cur);
      }
      localStorage.setItem(key, cur);
    } catch (e) {}
  }

  // ===== Captura global de errores (cualquier pantalla de la app) =====
  function wireGlobalErrorCapture() {
    window.addEventListener('error', function (e) {
      if (!e) return;
      var where = e.filename ? (' en ' + e.filename + ':' + (e.lineno || 0)) : '';
      updateConsole('error', 'Error de JavaScript: ' + (e.message || 'desconocido') + where);
    });
    window.addEventListener('unhandledrejection', function (e) {
      var reason = e && e.reason;
      var msg = reason && reason.message ? reason.message : (reason ? String(reason) : 'promesa rechazada');
      updateConsole('error', 'Promesa sin manejar: ' + msg);
    });
    var nativeError = console.error;
    console.error = function () {
      var args = Array.prototype.slice.call(arguments).map(function (a) {
        if (a instanceof Error) return a.message;
        if (typeof a === 'object') { try { return JSON.stringify(a); } catch (e) { return String(a); } }
        return String(a);
      });
      updateConsole('error', args.join(' '));
      nativeError.apply(console, arguments);
    };
    var desk = deskBridge();
    if (desk && desk.isElectron && typeof desk.onAppError === 'function') {
      desk.onAppError(function (info) {
        updateConsole('error', 'Error del proceso principal: ' + ((info && info.message) || 'desconocido'));
      });
    }
  }

  registerSW();
  function boot() {
    renderReleaseNotes(); wireButtons(); wireElectronUpdater(); wireBrowserAutoCheck(); wireBadge(); wireSettingsUpdateButtons(); wireGlobalErrorCapture();
    notifyIfUpdated();
    // Pedir una revisiÃ³n desde el renderer garantiza que los listeners ya estÃ©n
    // registrados cuando llegue update-available (el main tambiÃ©n revisa solo).
    var desk = deskBridge();
    if (desk && desk.isElectron && typeof desk.checkForUpdates === 'function') {
      setTimeout(function () {
        try { desk.checkForUpdates(); } catch (e) {}
      }, 800);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  return {
    CURRENT_VERSION: CURRENT_VERSION,
    checkForUpdate: checkForUpdate,
    applyUpdateNow: applyUpdateNow,
    showUpdateScreen: showUpdateScreen,
    deskBridge: deskBridge,
    doDownloadFlow: doDownloadFlow,
    checkForUpdateFromSettings: checkForUpdateFromSettings,
    setCheckBusy: setCheckBusy,
    getLogText: getLogText,
    copyConsole: copyConsole,
    downloadConsole: downloadConsole,
    setDiagLevel: setDiagLevel
  };
})();
