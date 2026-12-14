/*
 * B-Chess Desktop · Actualizador
 * - Electron: autoUpdater nativo (GitHub Releases).
 * - Abre la pantalla #screen-update con novedades, progreso, error y botón para reinstalar.
 * - En navegador: misma pantalla para comprobar versión local vs última versión disponible.
 */
window.BCHESS_UPDATE = (function () {
  'use strict';

  // Bridge efectivo: primero BCHESS_DESKTOP, fallback a BCHESS_LAN (compatibilidad)
  function deskBridge() {
    return window.BCHESS_DESKTOP || (window.BCHESS_LAN && window.BCHESS_LAN.isElectron ? window.BCHESS_LAN : null);
  }

  var CURRENT_VERSION = '2.5.6'; // Fallback para navegadores
  var REPO = 'ElalChico/B-Chess-Desktop';
  var CHECK_URL = 'https://api.github.com' + '/repos/' + REPO + '/releases/latest';
  var RELEASES_API_URL = 'https://api.github.com' + '/repos/' + REPO + '/releases?per_page=20';
  var ASSET_PREFIX = 'B-Chess-Desktop-';
  var ASSET_SUFFIX = '-Setup.exe';

  // Registro global: se refleja en TODAS las consolas visibles (actualización,
  // ajustes) para que el usuario siempre pueda copiar el historial completo.
  var LOG_BUFFER = [];
  var LOG_LIMIT = 400;
  // Filtro por defecto: el usuario pidió "deben ser solo errores inocentes".
  var diagLevel = 'errors'; // 'errors' | 'all'
  var updateState = null; // { state, version } del update screen visible

  // Versión real instalada (IPC síncrono definido en preload.js).
  // Fallback: CURRENT_VERSION de este archivo.
  function installedVersion() {
    var d = deskBridge();
    var v = d && d.version ? String(d.version).replace(/^v/, '').trim() : '';
    return v || CURRENT_VERSION;
  }

  // Notas de la versión v2.2.93 (editar en cada release)
  var RELEASE_NOTES = [
    { type: 'fix', text: 'Motor Stockfish local reparado: el .wasm ahora se carga como blob con MIME correcto; la IA vuelve a jugar y ya no agota su reloj.' },
    { type: 'fix', text: 'Lichess Cloud (evaluación en la nube) con límite de 2,5 s y caché de posiciones no cubiertas: ya no cuelga la jugada.' },
    { type: 'fix', text: 'Premove con piezas deslizantes: alfil, torre y dama calculan bien sus casillas de destino (la raya ya no se corta en la primera casilla vacía).' },
    { type: 'fix', text: 'Soltar un premove ya no se rechaza por la carrera turno/rival: la jugada real se valida siempre con el estado más reciente.' },
    { type: 'feat', text: 'Nuevo ajuste «Cancelar premove»: «Solo la jugada imposible» (descarta solo la jugada que ya no es legal) o «Toda la cola» (cancela lo pendiente). En ambos casos se cancela siempre con jaque o al hacer clic fuera del tablero.' },
    { type: 'fix', text: 'El premove ahora se cancela siempre que tu rey quede en jaque, también contra la IA (antes solo online).' },
    { type: 'fix', text: 'Avatares preset sin marco circular; la selección de avatares ahora queda centrada.' },
    { type: 'fix', text: 'Botón directo «APK para tablet» en la pantalla de actualización.' },
    { type: 'feat', text: 'Transmisión en directo: panel para emitir la partida en curso (relay B3 en el puerto 5892, arranque automático) con insignia EN VIVO y contador de espectadores.' },
    { type: 'feat', text: 'Espectador: visor web incrustado con el tablero, los relojes y las jugadas de la partida remota en solo lectura.' },
    { type: 'feat', text: 'Espectador de ScreenCutRelay: botón "Tablero ScreenCutRelay" reconstruye el tablero a partir del PGN que ScreenCutRelay reconoce por OCR.' },
    { type: 'feat', text: 'Visor web: reconstruye el tablero reproduciendo la lista de jugadas SAN cuando el emisor no envía FEN.' },
    { type: 'fix', text: 'Relay B3: los espectadores que entraban antes que el emisor se quedaban colgados sin recibir el joinAck; ahora el relay reenvía las peticiones pendientes.' },
    { type: 'feat', text: 'Conexión P2P: gato 100% vectorial (SVG) sin fondo ni píxeles — respirando, parpadeando, cola móvil y orejas vivas; verde/ámbar/rojo según estado.' },
    { type: 'feat', text: 'Conexión exitosa: GIF del gatito conectando el Wi-Fi sobre fondo negro (#000).' },
    { type: 'feat', text: 'Conexión perdida/fallida: GIF del gato con el cable roto sobre fondo negro (#000).' },
    { type: 'fix', text: 'Conexión P2P: el overlay se cierra SIEMPRE con el botón × (o clic), aunque se muestre por otra vía; botón de cerrar con icono SVG profesional.' },
    { type: 'feat', text: 'Perfil: botón IMPORTAR HISTORIAL — compatible con B-Chess Desktop/APK/PWA, GM-3000 y GM-2000 (JSON o PGN), con deduplicación y vista previa.' },
    { type: 'feat', text: 'Tarjetas de partidas: botón de favoritos es un alfiler y el footer indica "vs <rival>".' },
    { type: 'fix', text: 'Estadísticas: tabla con indicadores propios (píldoras V/T/D, winrate coloreado) — sin neón ni brillos, y cero fuentes itálicas.' },
    { type: 'fix', text: 'Setup: 4 iconos SVG en lugar de emojis; botón "Configurar IA" en píldora de una línea; pantalla de setup ya no se cuela sobre Ajustes.' },
    { type: 'feat', text: 'Acerca de: sin neón en el marco del avatar (scan sutil), alias s4møth con animación hack (glitch + flicker).' },
    { type: 'feat', text: 'README con botón en MAYÚSCULAS a la versión web (GitHub Pages) y notas de importación/favoritos.' },
    { type: 'fix', text: 'Toast de actualización: al detectar nueva versión, sale una notificación flotante (facebook-style) abajo a la derecha; clic lleva a la pantalla de actualización.' },
    { type: 'fix', text: 'Tars de partidas: el tablerito ya no está tapado; badge y footer ahora son franjas estáticas (arriba y abajo del board).' },
    { type: 'fix', text: 'Tars de partidas: el botón de favoritos es un alfiler, más grande (28px).' },
    { type: 'fix', text: 'Ajustes: tarjeta de Notas de versión (card-release) mantiene barra de desplazamiento.' },
    { type: 'fix', text: 'Diagnóstico: consola muestra solo errores inocentes por defecto (URLs y rutas sanitizadas).' },
    { type: 'fix', text: 'Diagnóstico: toggle "Solo errores" en la consola, por pantalla y en Ajustes.' },
    { type: 'fix', text: 'Ajustes: sin barras de desplazamiento en controles; la pantalla entera hace scroll.' },
    { type: 'fix', text: 'Ajustes: el label "Vista previa" y la lista de temas ahora quedan arriba/a la derecha del tablero.' },
    { type: 'fix', text: 'Ajustes: fuente normal de la tarjeta de Privacidad (sin cursiva).' },
    { type: 'fix', text: 'Tarjetas de partidas: badge de derrota más grande, franja negra al lado a lado del tablerito y rojo potente.' },
    { type: 'fix', text: 'Tarjetas de partidas: datos del footer en una franja negra; tableros de derrotas en tono gris apagado.' },
    { type: 'fix', text: 'Perfil: card del perfil con estilo hero e avatares más grandes y hermosos.' },
    { type: 'feat', text: 'Favoritos en tars de partidas: estrella que marca partidas favoritas con notas opcionales.' },
    { type: 'feat', text: 'Favoritos: boton "Guardar en favoritos" al revisar una partida guardada por PGN.' },
    { type: 'fix', text: 'Tars de partidas: badge "Derrota" en franja negra para contraste con su marco rojo.' },
    { type: 'fix', text: 'Ajustes: en la vista previa la lista de temas del tablero queda a la derecha del tablero.' },
    { type: 'fix', text: 'Volumen: indicador visible al lado del slider; aplicación real al moverlo.' },
    { type: 'fix', text: 'Barra lateral: el boton de Ajustes queda en la parte inferior del rail.' },
    { type: 'fix', text: 'Descripciones de gráficos: fuentes diferentes y colores por gráfico.' },
    { type: 'fix', text: 'Avatar del perfil: las fotos ahora se ven en la pantalla de perfil (override HUD solucionado).' },
    { type: 'fix', text: 'Pantalla del juego: botones del panel (status) no se cortan ni se empujan hacia la derecha con textos largos.' },
    { type: 'fix', text: 'Pantalla de actualización: al descargar, el botón de reinstalar se mantiene visible ("Reinicia para instalar") y "Más tarde" no cierra la pantalla.' },
    { type: 'fix', text: 'Pantalla de actualización: el panel de Novedades ya queda debajo del botón de descargar e instalar.' },
    { type: 'fix', text: 'Acerca de: avatar mas grande y eliminado el handle de Facebook/handle mencionado.' },
    { type: 'feat', text: 'Ajustes: mueve Notas de versión, Acerca de, Actualización y Consola de diagnóstico a una base con tarjetas coloreadas debajo de los controles.' },
    { type: 'feat', text: 'Diagnóstico: consola global que captura errores de la interfaz y del proceso principal.' },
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
    { type: 'fix', text: 'Premove: ahora permite defender sobre una pieza propia (si el rival la come, tu pieza queda en esa casilla) y el jaque se calcula sobre la posición visual real.' },
    { type: 'fix', text: 'Pantalla completa + Tablero completo: ya no se mezclan modos; al activar Tablero completo se sale de pantalla completa y el tablero deja de ponerse vertical.' },
    { type: 'fix', text: 'Panel de juego: el botón "Configurar IA" es ahora un engranaje compacto que no tapa los botones de ocultar panel ni acciones.' },
    { type: 'fix', text: 'Final de partida: al terminar, desaparecen los botones "Tablas" y "Rendirse" (no aplican al revisar historial).' },
    { type: 'feat', text: 'Revisión de partidas: mantén pulsado "Siguiente" para avanzar el historial más rápido.' },
    { type: 'fix', text: 'Pmove ilimitado: ahora se pueden hacer tantos premoves como se quiera (sin límite de 4-5).' },
    { type: 'fix', text: 'Pmove: se cancela al hacer clic fuera del tablero.' },
    { type: 'fix', text: 'Pmove: se cancela automáticamente si el rival te pone en jaque (lichess/chess.com behavior).' },
    { type: 'fix', text: 'Pmove: defensa sobre pieza propia permitida; jaque calculado sobre posición visual real.' },
    { type: 'fix', text: 'Salir de revisión: vuelve a la pestaña del perfil que se estaba viendo (Partidas/Favoritos/Estadísticas).' },
    { type: 'fix', text: 'Botón "Configurar IA" (engranaje) movido al panel de botones abajo; botón "Ocultar panel" ahora visible.' },
    { type: 'fix', text: 'SVG del engranaje corregido (path válido, sin errores de renderizado).' },
    { type: 'feat', text: 'Botón de reproducción automática: ahora se convierte en pausa al reproducir (icono de dos barras).' },
    { type: 'feat', text: 'Estilo de reloj: nueva opción en ajustes (Borde / Relleno) con vista previa; en modo Relleno el reloj se pinta de verde en tu turno y rojo al agotarse el tiempo, con letras negras.' },
    { type: 'fix', text: 'Botones más grandes en toda la app para mejor usabilidad táctil y de escritorio.' },
    { type: 'fix', text: 'Perfil superior sin brillos ni neones (estilo plano y profesional).' },
    { type: 'fix', text: 'Alias s4møth más grande y verde lima, sin brillo ni animación.' },
    { type: 'fix', text: 'About reescrito: la función principal es P2P/LAN; la IA es opción secundaria para practicar.' },
    { type: 'fix', text: 'Ajustes: conjunto de piezas movido al lado derecho junto al tema del tablero.' },
    { type: 'fix', text: 'README reestructurado: info del APK primero, cuadro de versiones (desktop/web/apk) abajo de descargas, IA como opción secundaria.' },
    { type: 'fix', text: 'Tablero completo + Pantalla completa: el tablero ahora mantiene la perspectiva cuadrada (lado menor del contenedor), ya no se ensancha ni vertical.' },
    { type: 'fix', text: 'Ajustes: vista previa responsive - preview del tablero y columna de temas se adaptan al ancho disponible.' },
    { type: 'fix', text: 'Ajustes: grid de piezas con contenedor escalable - los botones se adaptan al ancho del panel.' },
    { type: 'fix', 'text': 'Fullscreen+Full-board: side-rail visible a la derecha (no tapa relojes).' },
    { type: 'fix', 'text': 'Perfil: grid de juegos muestra jugadores con colores - ganador en verde, perdedor en rojo.' },
    { type: 'fix', 'text': 'Perfil: footer del grid muestra "Jugador1 vs Jugador2" con colores según resultado.' },
    { type: 'fix', text: 'Corregida codificación de textos: todos los acentos y caracteres especiales de la app vuelven a verse correctamente.' },
    { type: 'fix', text: 'Ajustes: Conjunto de piezas ahora DEBAJO del tablero (a lo ancho); tema del tablero queda al lado derecho.' },
    { type: 'fix', text: 'Ajustes: tablero de vista previa cuadrado garantizado (170x170, aspect-ratio 1, no se estira).' },
    { type: 'fix', text: 'Barra lateral: tooltips (nombres) solo visibles al pasar el mouse; por defecto solo iconos.' },
    { type: 'fix', text: 'Tablero completo + Pantalla completa: relojes con z-index alto - nunca quedan debajo de la barra lateral ni de otros elementos.' },
    { type: 'feat', text: 'Setup: "Volver" regresa a la partida si entraste con el engranaje; si entraste desde el panel lateral, el botón no aparece.' },
    { type: 'fix', text: 'Barra lateral: ahora visible en Pantalla completa (es parte esencial del software) y oculta solo en Tablero completo.' },
    { type: 'fix', text: 'Barra lateral: el punto verde de "partida en curso" ya no se pierde al re-renderizar el rail.' },
    { type: 'feat', text: 'Modal de fin de partida: el botón "Nuevo color" es ahora "Configurar partida" (color, reloj y dificultad).' },
    { type: 'fix', text: 'Cache del navegador/service worker actualizado: la web carga siempre la versión nueva sin archivos viejos.' },
    { type: 'fix', text: 'Jugador local ahora siempre aparece DEBAJO del tablero (antes se mostraba arriba en algunas resoluciones).' },
    { type: 'feat', text: '"Tablero completo" solo se activa con "Pantalla completa" activa; el side-rail se oculta en ese modo.' },
    { type: 'feat', text: 'About: alias s4møth con animación hacking + verde limón, sintaxis terminal estilo zsh.' },
    { type: 'feat', text: 'Ajustes rediseñados: estilo profesional con acentos de color por sección, sin neón.' },
    { type: 'fix', text: 'Tablero preview más grande (230px) y botones de piezas de tamaño uniforme (92×72px).' },
    { type: 'fix', text: 'Selección de piezas y temas siempre visible con borde azul y fondo destacado.' },
    { type: 'fix', text: 'Auto-updater: solo verifica al abrir la app (no en segundo plano cada 30 min).' },
    { type: 'fix', text: 'Icono del .exe corregido: usa icono.ico en lugar del genérico de Electron.' },
    { type: 'fix', text: 'Release limpio: solo .exe versionado + latest.yml (sin .blockmap ni duplicados).' },
    { type: 'fix', text: 'Botón \"Ver Release en GitHub\" en pantalla de actualización (único acceso, sin duplicados).' },
    { type: 'fix', text: 'Contraste mejorado en botones primarios (texto oscuro sobre verde, sin blanco ilegible).' },
    { type: 'fix', text: 'CRÍTICO: corregido error de sintaxis en update.js que impedía arrancar la app (sin barra lateral, sin imágenes ni botones).' },
    { type: 'fix', text: 'Restaurados barra lateral, imágenes y botones funcionales en web y en el .exe.' },
    { type: 'fix', text: 'Consolidados los accesos a GitHub Releases: un solo botón visible en cada pantalla.' },
    { type: 'feat', text: 'Ajustes rediseñados con pestañas "General" y "Para devs".' },
    { type: 'feat', text: 'Nuevos estilos de reloj: Clásico, Relleno, Minimal y Panel.' },
    { type: 'feat', text: 'Pantalla "Partida vs IA" con imagen del motor y textos más claros.' },
    { type: 'feat', text: 'Perfil: vista de estadísticas limpia (solo datos, sin ruido visual).' },
    { type: 'fix', text: 'Colores de acento verdes unificados en toda la interfaz.' },
    { type: 'fix', text: 'Auto-updater: instalador en modo per-machine; ahora pide elevación (UAC) y sí puede actualizar en Program Files.' },
    { type: 'fix', text: 'Ajustes: cambio de piezas y temas mucho más rápido (no recarga las 16 imágenes en cada clic).' },
    { type: 'feat', text: 'Relojes: verde activo más fuerte y visible.' },
    { type: 'feat', text: 'Perfil: foto de perfil más grande y el ELO de B-Chess visible junto al usuario.' },
    { type: 'feat', text: 'ELO de B-Chess (Glicko-2) real: se crea solo, sube con tus partidas vs IA y no se pierde al cambiar de nombre.' },
    { type: 'fix', text: 'Perfil: las estadísticas caben en un cuadro compacto en lugar de una tabla ancha.' },
    { type: 'fix', text: 'Partida vs IA: el botón «Empezar partida» queda siempre visible, sin barra de desplazamiento.' },
    { type: 'fix', text: 'Conexión P2P/LAN: verde solo cuando está conectado; ámbar conectando, rojo error y gris desconectado.' },
    { type: 'fix', text: 'Ajustes: el panel «Acerca de» pasa a la pestaña General (ya no está en «Para devs»).' },
    { type: 'fix', text: 'Consola limpia: los módulos de rating ya no lanzan errores al cargarse en la web.' },
    { type: 'fix', text: 'Ajustes: el panel «Acerca de» queda al final de la configuración, debajo de todo lo demás.' },
    { type: 'feat', text: 'Top-bar: misma altura (41px) en todas las pantallas; en Inicio muestra avatar compacto (28px) sin nombre.' },
    { type: 'feat', text: 'Perfil » Estadísticas: cuadro de resumen a la izquierda + nuevo gráfico «Historial de ELO (Glicko-2)» a la derecha, con rating y RD por partida.' },
    { type: 'feat', text: 'Crear sala: nuevo botón «Crear sala con QR» que muestra QR en pantalla de espera y auto-inicia la partida al conectar el rival.' },
    { type: 'fix', text: 'Código de sala: cuando «Código automático» está seleccionado, el campo se deshabilita (no editable).' },
    { type: 'feat', text: 'QR: el invitado escanea el QR del anfitrión y se conecta automáticamente sin escribir código.' },
    { type: 'feat', text: 'Top-bar perfil compacto: avatar 34px + username con fuente gaming (Orbitron), estilo neón.' },
    { type: 'feat', text: 'Conexión: fondo completamente negro en todos los estados (éxito, fallo, conectando).' },
    { type: 'feat', text: 'Crear sala con QR: QR 280px en pantalla de espera, sin textos ni botones extra.' },
    { type: 'fix', text: 'Estados de conexión (error/ok/conectando): nuevo estilo app con indicador pulsante y sombras.' },
    { type: 'fix', text: 'QR en crear sala: se elimina sección previa; ahora solo aparece en modo "Crear sala con QR".' },
    { type: 'feat', text: 'End-modal: colores por resultado (verde victoria / rojo derrota / ámbar tablas) y botones con colores diferenciados.' },
    { type: 'fix', text: 'Botón Reiniciar estadísticas: estilo de software profesional (fondo oscuro, borde rojo, texto rojo brillante).' },
    { type: 'fix', text: 'Ajustes: todos los bloques .form-block con fondo ultra negro #000000.' },
    { type: 'fix', text: 'Estilo de reloj: efecto visible en los relojes de los tableros (IA y P2P/BT/IP).' },
    { type: 'fix', text: 'Volumen: nuevo estilo del slider con feedback visual y aplicación real.' },
    { type: 'fix', text: 'Premove: botones de activación y estilo revisados y funcionando.' },
    { type: 'fix', text: 'Coordenadas del tablero un poco más grandes.' },
    { type: 'feat', text: 'Tarjeta Privacidad rediseñada: nuevo estilo y colores, mucho mejor diseñado.' },
    { type: 'feat', text: 'Lista de jugadas: clic en una jugada salta a esa posición de la partida.' }
  ];

  // Versión del Service Worker publicada (debe coincidir con service-worker.js).
  // Sirve para detectar en la tablet/APK (sin SW) que hay una web más nueva.
  var LOCAL_SW_VERSION = 'b-chess-desktop-v2.5.5-2026-12-12-i';
  var REMOTE_WEB_URL = 'https://elalchico.github.io/B-Chess-Desktop/';

  function registerSW() {
    var isAllowed = location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1';
    if (!isAllowed) return;
    if (!('serviceWorker' in navigator)) return;
    var hadController = !!navigator.serviceWorker.controller;
    var reloadedForUpdate = false;
    // Al activarse un SW nuevo, recargar UNA vez para estrenarlo ya.
    // (Sin esto, la pestaña/PWA abierta sigue con el código viejo hasta F5.)
    try {
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (!hadController || reloadedForUpdate) return;
        reloadedForUpdate = true;
        try { sessionStorage.setItem('bchess-sw-reloaded', String(Date.now())); } catch (e) {}
        location.reload();
      });
    } catch (e) {}
    // updateViaCache:'none': el navegador NO sirve service-worker.js desde
    // su caché HTTP (GitHub Pages cachea ~10 min y el chequeo automático
    // puede tardar 24 h). Así, al abrir la página/PWA se baja el SW actual.
    navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' }).then(function (reg) {
      if (reg && reg.waiting) {
        try { reg.waiting.postMessage('skipWaiting'); } catch (e) {}
      }
      if (reg && reg.update) {
        try { reg.update().catch(function () {}); } catch (e) {}
      }
      // Si entramos con un SW esperando (pestaña abierta de antes), activarlo.
      if (reg) {
        try {
          reg.addEventListener('updatefound', function () {
            var nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', function () {
              if (nw.state === 'installed' && reg.waiting) {
                try { reg.waiting.postMessage('skipWaiting'); } catch (e) {}
              }
            });
          });
        } catch (e) {}
      }
    }).catch(function () {});
    // Re-chequear periódicamente y al volver a la app (la tablet puede
    // quedarse abierta días: sin esto nunca vería el SW nuevo).
    try {
      setInterval(function () {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.getRegistration().then(function (r) { if (r && r.update) r.update().catch(function () {}); }).catch(function () {});
        }
      }, 5 * 60 * 1000);
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState !== 'visible' || !('serviceWorker' in navigator)) return;
        navigator.serviceWorker.getRegistration().then(function (r) { if (r && r.update) r.update().catch(function () {}); }).catch(function () {});
      });
    } catch (e) {}
  }

  // Tablet/APK (código local, sin SW): si la web publicada es más nueva que
  // la instalada, avisar con la pantalla de actualización y botón directo a
  // la versión web actual (que a partir de ahí sí se actualiza sola).
  function checkRemoteWebVersion() {
    try {
      if (deskBridge() && deskBridge().isElectron) return;
      var isFile = location.protocol === 'file:';
      var hasSW = ('serviceWorker' in navigator) && !!navigator.serviceWorker.controller;
      var isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
      // APK web de tablet (Capacitor con server.url): ya está sirviendo la web en
      // vivo, que siempre es la última versión. No mostrar pantalla de "nueva
      // versión" (solo aplica a la carga local empaquetada antigua).
      if (isNative && /^https?:$/.test(location.protocol)) return;
      if (!isFile && hasSW && !isNative) return; // con SW activo, se actualiza solo
      fetch(REMOTE_WEB_URL + 'service-worker.js', { cache: 'no-cache' })
        .then(function (r) { if (!r.ok) throw new Error('http'); return r.text(); })
        .then(function (t) {
          var m = t.match(/b-chess-desktop-(v[0-9][^']*)/);
          if (!m) return;
          var remote = 'b-chess-desktop-' + m[1];
          if (remote === LOCAL_SW_VERSION) return;
          try { showUpdateScreen({ state: 'initial', version: CURRENT_VERSION }); } catch (e) {}
          setTimeout(function () {
            var title = document.getElementById('update-hero-title');
            if (title) title.textContent = 'Nueva versión web disponible (' + m[1] + ')';
            var badge = document.getElementById('update-version-badge');
            if (badge) badge.textContent = '(toca el botón para actualizar)';
            var primary = document.getElementById('btn-update-primary');
            if (primary) {
              primary.classList.remove('hidden');
              var lbl = primary.querySelector('.update-btn-label');
              if (lbl) lbl.textContent = 'Abrir versión actualizada';
              primary.onclick = function () { location.href = REMOTE_WEB_URL; };
            }
          }, 80);
        })
        .catch(function () {});
    } catch (e) {}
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
    updateConsole('debug', 'Versión actual (installedVersion): ' + installedVersion());
    updateConsole('debug', 'Versión actual (CURRENT_VERSION fallback): ' + CURRENT_VERSION);
    return fetch(CHECK_URL, { headers: { 'Accept': 'application/vnd.github+json' } })
      .then(function (r) { 
        updateConsole('debug', 'Respuesta HTTP: ' + r.status + ' ' + r.statusText);
        return r.ok ? r.json() : null; 
      })
      .then(function (data) {
        if (!data || !data.tag_name) {
          updateConsole('warn', 'No se encontró tag_name en la respuesta');
          updateConsole('debug', 'Respuesta completa: ' + JSON.stringify(data).substring(0, 200));
          return null;
        }
        var latest = String(data.tag_name).replace(/^v/, '');
        var current = installedVersion();
        var available = compareSemver(latest, current) > 0;
        updateConsole('info', 'Versión disponible (GitHub): ' + latest);
        updateConsole('info', 'Versión instalada: ' + current);
        updateConsole('info', '¿Actualización disponible? ' + (available ? 'SÍ' : 'NO'));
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
        updateConsole('debug', 'Versión instalada: ' + current);
        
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
              assetUrl = 'https://api.github.com' + '/repos/' + REPO + '/releases/assets/' + asset.id;
              assetSize = asset.size || 0;
              updateConsole('info', 'Asset encontrado: ' + name + ' (' + formatBytes(assetSize) + ')');
              break;
            }
          }
          
          if (assetUrl) {
            // Solo ofrecer versiones POSTERIORES a la instalada (evita detectar
            // la misma versión como nueva actualización).
            if (compareSemver(tagVersion, current) <= 0) {
              updateConsole('info', 'Release ' + tagVersion + ' no es posterior a la instalada ' + current);
              continue;
            }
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
          updateConsole('info', 'Actualización disponible: ' + bestMatch.latest);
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
    // Notas agrupadas en cuadros: nuevas implementaciones / experimental / correcciones y mejoras
    var groups = [
      { type: 'feat', title: 'Nuevas implementaciones', items: [] },
      { type: 'exp', title: 'Experimental', items: [] },
      { type: 'fix', title: 'Correcciones y mejoras', items: [] }
    ];
    RELEASE_NOTES.forEach(function (n) {
      var g = n.type === 'fix' ? groups[2] : (n.type === 'exp' ? groups[1] : groups[0]);
      g.items.push(n);
    });
    var inner = groups.filter(function (g) { return g.items.length; }).map(function (g) {
      var items = g.items.map(function (n) {
        return '<div class="update-note-item">' + escapeHtml(n.text) + '</div>';
      }).join('');
      return '<div class="update-notes-group ' + g.type + '">' +
        '<div class="update-notes-group-title">' + g.title + ' (' + g.items.length + ')</div>' +
        '<div class="update-notes-list">' + items + '</div></div>';
    }).join('');
    var html = '<div class="update-notes-groups">' + inner + '</div>';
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
      if (statusEl) statusEl.textContent = p >= 100 ? 'Instalando…' : 'Descargando desde GitHub…';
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
    if (link && ver) link.href = 'https://github.com/' + REPO + '/releases/tag/v' + ver;
    var primary = document.getElementById('btn-update-primary');
    var isDesktop = deskBridge() && deskBridge().isElectron;
    if (primary) {
      primary.classList.add('hidden');
      // Reiniciar estilo cuando ya esté descargada
    }
    var pWrap = document.getElementById('update-progress-wrap');
    var errWrap = document.getElementById('update-error-wrap');
    var hasUpdateAvailable = compareSemver(ver, currentVer) > 0;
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
      if (detail) detail.textContent = opts.message || 'Fallo al descargar. Revisa la conexión o inténtalo de nuevo.';
      if (primary) primary.classList.remove('hidden');
      var label2 = primary ? primary.querySelector('.update-btn-label') : null;
      if (label2) label2.textContent = 'Reintentar ahora';
    } else {
      // Estado inicial: solo mostrar versión actual si hay actualización disponible
      var heroTitle = document.getElementById('update-hero-title');
      if (heroTitle) {
        if (isWeb && hasUpdateAvailable) {
          // Web/Tablet: mostrar versión actual solo si hay actualización disponible
          heroTitle.textContent = 'Versión actual: v' + currentVer + ' (se actualiza sola al recargar)';
        } else if (!isWeb && hasUpdateAvailable) {
          // Desktop: comparar con GitHub
          heroTitle.textContent = 'Una nueva versión está disponible';
        } else if (!isWeb) {
          // Desktop: sin actualización
          heroTitle.textContent = 'Estás en la última versión';
        } else {
          // Web sin actualización: no mostrar mensaje de versión
          heroTitle.textContent = '';
        }
      }
      // Actualizar badge de versión
      var badge = document.getElementById('update-version-badge');
      if (badge) {
        if (isWeb && hasUpdateAvailable) {
          badge.textContent = '(se actualiza sola al recargar)';
          badge.style.display = 'inline-block';
        } else if (!isWeb && hasUpdateAvailable) {
          badge.textContent = '(hay nueva en GitHub)';
          badge.style.display = 'inline-block';
        } else if (!isWeb) {
          badge.textContent = '(última versión)';
          badge.style.display = 'inline-block';
        } else {
          // Web sin actualización: ocultar badge
          badge.style.display = 'none';
        }
      }
      if (primary) {
        if (isWeb && hasUpdateAvailable) {
          // Web/Tablet: mostrar botón de actualizar solo si hay disponible
          primary.classList.remove('hidden');
        } else if (!isWeb && hasUpdateAvailable) {
          primary.classList.remove('hidden');
        } else {
          primary.classList.add('hidden');
        }
        if (primary && primary.classList.contains('update-btn-primary')) {
          var label3 = primary.querySelector('.update-btn-label');
          if (label3) {
            if (hasUpdateAvailable) {
              label3.textContent = 'Descargar e instalar';
              primary.onclick = function() { startInstalling(); };
            } else {
              label3.textContent = 'No hay actualizaciones disponibles';
              primary.onclick = function() { showToast('Ya tienes la versión más reciente'); };
            }
          }
        }
      }
    }
    if (typeof window.setScreen === 'function') window.setScreen('update');
    else if (window.__setScreen) window.__setScreen('update');
  }

  // Diálogo para web: muestra opciones de descarga
  function showWebDownloadDialog(latestVer) {
    var ok = confirm('La versión web se actualiza sola en tiempo real (v' + latestVer + ').\n\n' +
      'No hay nada que descargar: al recargar la página tendrás la última versión.\n\n' +
      '¿Quieres descargar la versión Desktop para Windows (instalador .exe)?\n\n' +
      'Esta es una app independiente que puedes ejecutar offline.' +
      '\n\nPulsa Aceptar para abrir la página de releases en GitHub.');
    if (ok) {
      window.open('https://github.com/ElalChico/B-Chess-Desktop/releases/latest', '_blank');
    }
  }

  function statusElVisible() { return !!document.getElementById('update-progress-status'); }
  function statusText(t) { var s = document.getElementById('update-progress-status'); if (s) s.textContent = t; }

  function wireButtons() {
    var later = document.getElementById('btn-update-later');
    if (later) later.addEventListener('click', function () {
      // Al descargar, no navegar: el botón de reinstalar debe quedarse visible.
      if (updateState && updateState.state === 'downloaded') {
        if (later) later.classList.add('hidden');
        statusText('La actualización está descargada. Usa el botón de reiniciar para instalarla.');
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
              showUpdateScreen({ state: 'error', version: CURRENT_VERSION, message: res.message || 'No se pudo descargar la actualización.' });
            } else if (res && res.already) {
              updateConsole('info', 'La descarga ya estaba en curso');
            }
          }).catch(function (err) {
            updateConsole('error', 'Error de descarga: ' + (err && err.message ? err.message : err));
            showUpdateScreen({ state: 'error', version: CURRENT_VERSION, message: (err && err.message) || 'No se pudo descargar la actualización.' });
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

  // Estado "Instalando…": spinner, barra llena animada e instrucciones antes de cerrar la app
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
      if (labelEl) labelEl.innerHTML = '<span class="spinner"></span>Instalando…';
    }
    if (bar) { bar.classList.add('installing'); bar.style.width = '100%'; }
    if (pctEl) pctEl.textContent = '100%';
    if (bytesEl) bytesEl.textContent = '';
    if (statusEl) statusEl.textContent = 'Instalando la actualización. La app se cerrará y volverá a abrir sola.';
    setTimeout(function () {
      try { if (desk && typeof desk.quitAndInstall === 'function') desk.quitAndInstall(); } catch (e) {}
    }, 2600);
  }

  // ---------- Electron: recibir eventos del main process ----------
  function wireElectronUpdater() {
    var desk = window.BCHESS_DESKTOP;
    if (!desk || !desk.isElectron) {
      updateConsole('info', 'No es Electron - usando verificación web');
      return false;
    }
    updateConsole('info', 'Iniciando wireElectronUpdater (Electron detectado)');
    updateConsole('debug', 'Versión instalada: ' + (desk.version || 'N/A'));

    desk.onUpdateAvailable && desk.onUpdateAvailable(function (info) {
      var ver = (info && info.version) || CURRENT_VERSION;
      var cur = installedVersion();
      if (compareSemver(ver, cur) <= 0) {
        // Misma versión que la instalada: no es una actualización real.
        updateConsole('info', 'update-available con versión igual a la instalada (v' + cur + '); se ignora.');
        updateSettingsStatus({ available: false });
        setCheckBusy(false, 'Sin novedades');
        return;
      }
      updateConsole('download', 'Actualización disponible: v' + ver);
      updateConsole('info', 'Toast visible abajo a la derecha; clic para instalar.');
      showUpdateAvailableToast(ver, installedVersion());
      updateSettingsStatus({ available: true, latest: ver });
      setCheckBusy(false, 'Versión v' + ver + ' disponible', 'ok');
    });
    desk.onUpdateProgress && desk.onUpdateProgress(function (p) {
      var pct = Number(p && p.percent) || 0;
      updateConsole('download', 'Progreso: ' + Math.round(pct) + '% (' + (p.transferred || 0) + ' / ' + (p.total || 0) + ' bytes, ' + (p.bytesPerSecond || 0) + ' B/s)');
      setProgress(pct, Number(p && p.transferred) || 0, Number(p && p.total) || 0);
    });
    desk.onUpdateDownloaded && desk.onUpdateDownloaded(function (info) {
      updateConsole('install', 'Actualización descargada: ' + (info && info.version || 'N/A'));
      var ver = (info && info.version) || CURRENT_VERSION;
      showUpdateScreen({ state: 'downloaded', version: ver });
    });
    desk.onUpdateError && desk.onUpdateError(function (err) {
      updateConsole('error', 'Error de actualización: ' + ((err && err.message) || 'error desconocido'));
      // No arrastrar al usuario a la pantalla de actualización salvo que esté
      // descargando: un fallo de red al arrancar no debe cambiarle de pantalla.
      if (updateState && updateState.state === 'downloading') {
        showUpdateScreen({ state: 'error', version: (err && err.version) || CURRENT_VERSION, message: (err && err.message) || 'error desconocido' });
      }
      updateSettingsStatus(null);
      setCheckBusy(false, 'Error de actualización', 'error');
    });
    // También escuchar update-not-available
    desk.onUpdateNotAvailable && desk.onUpdateNotAvailable(function (info) {
      updateConsole('info', 'No hay actualización disponible (versión actual: ' + (info && info.version || 'N/A') + ')');
      updateSettingsStatus({ available: false });
      setCheckBusy(false, 'Sin novedades');
    });
    return true;
  }

  // ---------- Navegador/APK: chequeo de actualizaciones al arrancar ----------
  // Se ejecuta inmediatamente y también cada vez que el usuario pulsa el chip de versión.
  // En Electron el flujo es distinto (autoUpdater nativo), así que se salta.
  function wireBrowserAutoCheck() {
    if (typeof window.BCHESS_DESKTOP !== 'undefined' && window.BCHESS_DESKTOP.isElectron) return;
    // Ejecutar chequeo inmediatamente al iniciar
    checkForUpdateAPKStyle().then(function (info) {
      if (info && info.available) showUpdateScreen({ state: 'initial', version: info.latest });
    }).catch(function () {});
    // También permitir al usuario refrescar la consulta pulsando el chip de versión
    return function () { /* sin timeout: el chip lo llama directamente */ };
  }

  function wireBadge() {
    var chip = document.getElementById('version-chip');
    var chipText = document.getElementById('version-chip-text');
    var chipDot = document.getElementById('version-chip-dot');
    var chipBtn = document.getElementById('btn-version-check');
    var legacyBadge = document.getElementById('version-badge');
    var v = installedVersion();

    if (chipText) chipText.textContent = 'v' + v;
    if (chipBtn) {
      chipBtn.addEventListener('click', function () {
        // Comprobar primero para no anunciar una actualización que no existe
        checkForUpdateAPKStyle().then(function (info) {
          if (window.BCHESS_UPDATE.showUpdateScreen) {
            window.BCHESS_UPDATE.showUpdateScreen({
              state: 'initial',
              version: info && info.latest ? info.latest : installedVersion()
            });
          }
        }).catch(function () {
          if (window.BCHESS_UPDATE.showUpdateScreen) {
            window.BCHESS_UPDATE.showUpdateScreen({ state: 'initial', version: installedVersion() });
          }
        });
      });
    }

    function setAvailable(latest) {
      if (!latest || compareSemver(latest, v) <= 0) return;
      if (chipText) chipText.textContent = 'v' + v + ' \u2192 v' + latest;
      if (chipDot) chipDot.classList.remove('hidden');
      if (chip) chip.classList.add('update-available');
      if (chipBtn) { chipBtn.textContent = 'Descargar'; chipBtn.title = 'Descargar v' + latest; }
      if (legacyBadge) {
        legacyBadge.textContent = 'v' + v + ' \u2192 v' + latest;
        legacyBadge.classList.add('update-available');
      }
      var noticeCard = document.getElementById('update-notice-card');
      var noticeCurrent = document.getElementById('update-notice-current');
      var noticeLatest = document.getElementById('update-notice-latest');
      if (noticeCard) noticeCard.classList.remove('hidden');
      if (noticeCurrent) noticeCurrent.textContent = 'v' + v;
      if (noticeLatest) noticeLatest.textContent = 'v' + latest;
      showUpdateAvailableToast(latest, v);
    }

    // Electron: la \u00fanica fuente de verdad es electron-updater.
    var desk = deskBridge();
    if (desk && typeof desk.onUpdateAvailable === 'function') {
      desk.onUpdateAvailable(function (info) {
        setAvailable(String((info && info.version) || '').replace(/^v/, ''));
      });
      desk.onUpdateNotAvailable && desk.onUpdateNotAvailable(function () {
        if (chipText) chipText.textContent = 'v' + v;
        if (chipDot) chipDot.classList.add('hidden');
        if (chip) chip.classList.remove('update-available');
        if (chipBtn) { chipBtn.textContent = 'Buscar'; chipBtn.title = 'Buscar actualizaci\u00f3n'; }
        var noticeCard = document.getElementById('update-notice-card');
        if (noticeCard) noticeCard.classList.add('hidden');
      });
    }
    // Navegador: consulta directa a la API de GitHub.
    if (!desk || !desk.isElectron) {
      checkForUpdateAPKStyle().then(function (info) {
        if (info && info.available) setAvailable(info.latest);
      });
    }
  }

  // ---------- Chequeo desde Configurciones (llamado desde renderer) ----------
  // Retorna la promesa con info de actualización para que el renderer pueda mostrarla
  function checkForUpdateFromSettings() {
    var desk = deskBridge();
    if (desk && desk.isElectron && typeof desk.checkForUpdates === 'function') {
      // El resultado llega por los eventos update-available / update-not-available.
      return desk.checkForUpdates().then(function () { return null; });
    }
    return checkForUpdateAPKStyle();
  }

  // Estado visual del botón "Buscar actualización": spinner real, brillo
  // animado y texto de estado. Se limpia con el evento que llega del main.
  var checkTimeout = null;
  function setCheckBusy(busy, message, kind) {
    var btn = document.getElementById('btn-check-updates');
    var status = document.getElementById('update-check-status');
    if (btn) {
      btn.classList.toggle('busy', !!busy);
      btn.disabled = !!busy;
      var label = btn.querySelector('.check-label');
      if (label) label.textContent = busy ? 'Buscando…' : 'Buscar actualización';
    }
    if (status) {
      status.className = 'update-check-status' + (busy ? ' busy' : (kind ? ' ' + kind : ''));
      status.textContent = message || (busy ? 'Consultando GitHub' : '');
    }
    if (checkTimeout) { clearTimeout(checkTimeout); checkTimeout = null; }
    if (busy) {
      checkTimeout = setTimeout(function () {
        setCheckBusy(false, 'La búsqueda tardó demasiado. Revisa tu conexión.', 'error');
        updateConsole('warn', 'La búsqueda de actualizaciones superó el tiempo de espera');
      }, 20000);
    }
  }

  // Mostrar estado en la sección de Configurciones
  // info: { available, latest } | null (sin verificar / error)
  // checking: true para la comprobación inicial (evita el "Checking…" hardcodeado)
  function updateSettingsStatus(info, checking) {
    var curEl = document.getElementById('update-current-v');
    var latestEl = document.getElementById('update-latest-v');
    var arrow = document.getElementById('update-arrow');
    var actionsWrap = document.getElementById('update-actions-wrap');
    var progressWrap = document.getElementById('settings-progress-wrap');
    var statusMsg = document.getElementById('update-status-msg');
    
    if (!curEl || !latestEl) return;
    
    // Mostrar versión actual
    curEl.textContent = 'v' + installedVersion();

    if (checking) {
      if (arrow) arrow.style.display = '';
      latestEl.textContent = 'Comprobando…';
      if (actionsWrap) actionsWrap.style.display = 'none';
      if (statusMsg) statusMsg.textContent = 'Consultando GitHub…';
      if (progressWrap) progressWrap.style.display = 'none';
      return;
    }
    
    if (info && info.available && compareSemver(info.latest, installedVersion()) > 0) {
      if (arrow) arrow.style.display = '';
      latestEl.textContent = 'v' + info.latest;
      // Mostrar acciones de actualización
      if (actionsWrap) actionsWrap.style.display = 'block';
      if (statusMsg) statusMsg.textContent = 'Actualización disponible v' + info.latest + ' - Haz clic en "Descargar e instalar"';
      // Ocultar progreso si estaba mostrando
      if (progressWrap) progressWrap.style.display = 'none';
      // Mostrar notificación en el pie (lado izquierdo)
      var noticeCard = document.getElementById('update-notice-card');
      var noticeCurrent = document.getElementById('update-notice-current');
      var noticeLatest = document.getElementById('update-notice-latest');
      if (noticeCard) noticeCard.classList.remove('hidden');
      if (noticeCurrent) noticeCurrent.textContent = 'v' + installedVersion();
      if (noticeLatest) noticeLatest.textContent = 'v' + info.latest;
    } else if (info) {
      // Sin novedades: la última release ES la versión instalada. Se oculta la
      // flecha para que no parezca que se detectó una actualización igual a la actual.
      var curVer = installedVersion();
      if (arrow) arrow.style.display = 'none';
      latestEl.textContent = 'v' + curVer + ' (actualizada)';
      if (actionsWrap) actionsWrap.style.display = 'none';
      if (statusMsg) statusMsg.textContent = 'Estás en la última versión (v' + curVer + ').';
      var noticeCard2 = document.getElementById('update-notice-card');
      if (noticeCard2) noticeCard2.classList.add('hidden');
    } else {
      // Error o aún sin verificar
      if (arrow) arrow.style.display = '';
      latestEl.textContent = 'Sin verificar';
      if (actionsWrap) actionsWrap.style.display = 'none';
      if (statusMsg) statusMsg.textContent = 'No se pudo verificar la actualización. Revisa tu conexión.';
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
      updateConsole('info', 'Búsqueda manual de actualizaciones iniciada');
      var latestEl = document.getElementById('update-latest-v');
      if (latestEl) latestEl.textContent = 'Buscando…';
      var statusMsg = document.getElementById('update-status-msg');
      if (statusMsg) statusMsg.textContent = 'Consultando el servidor de actualizaciones…';

      window.BCHESS_UPDATE.checkForUpdateFromSettings().then(function (info) {
        if (!info) {
          // En Electron el resultado llega por eventos (available/not-available/error)
          if (deskBridge() && deskBridge().isElectron) return;
          // En navegador: sin info = fallo (red o rate-limit de la API de GitHub)
          updateSettingsStatus(null);
          setCheckBusy(false, 'No se pudo consultar', 'error');
          updateConsole('error', 'La comprobación no devolvió resultados (red o límite de la API de GitHub)');
          return;
        }
        updateSettingsStatus(info);
        setCheckBusy(false, info.available ? ('Versión v' + info.latest + ' disponible') : 'Sin novedades', info.available ? 'ok' : '');
      }).catch(function (err) {
        setCheckBusy(false, 'No se pudo consultar', 'error');
        updateConsole('error', 'Error al buscar actualizaciones: ' + (err && err.message ? err.message : err));
        if (statusMsg) statusMsg.textContent = 'Error al verificar actualización. Revisa el diagnóstico.';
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
    
    // Botón notas de versión en settings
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
    updateConsole('info', 'Consola de diagnóstico inicializada');
    updateConsole('info', 'Versión actual: v' + installedVersion());
    updateConsole('info', 'URL de releases: https://github.com/ElalChico/B-Chess-Desktop/releases');
    updateConsole('debug', 'Bridge disponible: ' + (!!deskBridge()));
    if (deskBridge()) {
      updateConsole('debug', 'Es Electron: ' + (!!deskBridge().isElectron));
    }
  }

  // ===== Console Logging para diagnóstico =====
  function isMultimediaLog(entry) {
    return /^\[multimedia\]/i.test(String(entry && entry.msg || ''));
  }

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

  // Sanitiza una línea de log: quita credenciales, rutas y urls largas.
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
        if (isMultimediaLog(entry)) return;
        if (diagLevel === 'errors' && entry.level !== 'error') return;
        frag.appendChild(consoleEntryHtml(entry));
      });
      node.innerHTML = '';
      node.appendChild(frag);
      if (atBottom) node.scrollTop = node.scrollHeight;
    });
  }

  function updateConsole(level, msg) {
    if (/^\[multimedia\]/i.test(String(msg == null ? '' : msg))) return;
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
    return LOG_BUFFER
      .filter(function (e) { return !isMultimediaLog(e); })
      .map(function (e) { return e.time + ' [' + e.level.toUpperCase() + '] ' + e.msg; }).join('\n');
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
  
  // Toast flotante de "actualización disponible" — ícono pequeño, dos líneas.
  function showUpdateAvailableToast(latest, current) {
    var el = document.getElementById('update-available-toast');
    if (!el) return;
    var versionEl = el.querySelector('.toast-version');
    if (versionEl) versionEl.textContent = 'Nueva versión disponible: v' + String(latest).replace(/^v/, '');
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

  // Toast global flotante (para avisos post-actualización)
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

  // Versión vista en el arranque anterior: si cambió, acabamos de actualizar ? avisar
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
  checkRemoteWebVersion();
  function boot() {
    renderReleaseNotes(); wireButtons(); wireElectronUpdater(); wireBrowserAutoCheck(); wireBadge(); wireSettingsUpdateButtons(); wireGlobalErrorCapture();
    notifyIfUpdated();
    // Estado inicial de la tarjeta "Actualización" de Ajustes: sustituye los
    // valores hardcodeados del HTML por el estado real (comprobando → resultado).
    updateSettingsStatus(null, true);
    if (!(deskBridge() && deskBridge().isElectron)) {
      // En navegador el resultado llega de esta misma consulta a la API de GitHub
      checkForUpdateAPKStyle().then(function (info) {
        updateSettingsStatus(info || null);
        if (info) {
          setCheckBusy(false, info.available ? ('Versión v' + info.latest + ' disponible') : 'Sin novedades', info.available ? 'ok' : '');
        } else {
          setCheckBusy(false, 'No se pudo consultar', 'error');
        }
      });
    }
    // Pedir una revisión desde el renderer garantiza que los listeners ya estén
    // registrados cuando llegue update-available (el main también revisa solo).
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
    setDiagLevel: setDiagLevel,
    log: updateConsole
  };
})();
