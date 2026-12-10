/*
 * Catálogo de la Tienda B-Chess — GENERADO, no editar a mano.
 * Fuente: skins/<id>/skin.json y extensions/<id>/extension.json
 * Regenerar con: node scripts/build-store-catalog.js
 */
window.BCHESS_SKILLS_LIBRARY = [
  {
    "format": 1,
    "id": "alto-contraste",
    "name": "Alto contraste",
    "version": "1.0.0",
    "type": "skin",
    "author": "B-Chess",
    "description": "Refuerza bordes y contraste de controles sin cambiar la lógica.",
    "preview": "assets/img/skins/preview-alto-contraste.jpg",
    "css": ".btn, .settings-card, .setup-card, .form-block, .seg button {\n  border-style: solid !important;\n  border-width: 1px !important;\n  border-color: rgba(255, 255, 255, .45) !important;\n}\n.muted, .text-info { color: rgba(255, 255, 255, .82) !important; }"
  },
  {
    "format": 1,
    "id": "letra-grande",
    "name": "Letra grande",
    "version": "1.0.0",
    "type": "skin",
    "author": "B-Chess",
    "description": "Aumenta ligeramente la letra base sin tocar el tablero.",
    "preview": "assets/img/skins/preview-letra-grande.jpg",
    "css": "html { font-size: 106% !important; }\n.text-info, .muted, .form-label, .settings-card-text { font-size: 13px !important; }\n.btn { font-size: 13px !important; }"
  },
  {
    "format": 1,
    "id": "relojes-arriba-abajo",
    "name": "Relojes arriba y abajo",
    "version": "1.0.0",
    "type": "skin",
    "author": "B-Chess",
    "description": "Modo clásico: reloj y perfil del rival arriba y el tuyo abajo, a lo ancho del tablero (historial a la derecha). Activable también en Ajustes › Relojes y perfiles.",
    "preview": "assets/img/skins/preview-relojes-arriba-abajo.jpg",
    "minApp": "2.5.3",
    "css": "body:not(.full-board) #screen-game.active .game-main{display:flex !important;flex-direction:column !important;align-items:center !important;justify-content:space-between !important;gap:6px !important;width:100% !important}\nbody:not(.full-board) #screen-game.active #card-them,body:not(.full-board) #screen-game.active #card-us{grid-column:auto !important;grid-row:auto !important;order:initial !important;align-self:center !important;max-width:none !important;flex-direction:row !important;align-items:center !important;text-align:left !important;height:auto !important;min-height:44px !important;padding:4px 10px !important;gap:6px !important}\nbody:not(.full-board) #screen-game.active #card-them{order:0 !important}\nbody:not(.full-board) #screen-game.active #card-us{order:2 !important}\nbody:not(.full-board) #screen-game.active .board-column{grid-column:auto !important;grid-row:auto !important;order:1 !important;flex:1 1 auto !important;width:100% !important;height:auto !important}\nbody:not(.full-board) #screen-game.active .player-bar .avatar{width:30px !important;height:30px !important}\nbody:not(.full-board) #screen-game.active .player-bar .clock{font-size:20px !important;padding:4px 10px 4px 22px !important;margin-left:auto !important;width:auto !important}\nbody:not(.full-board) #screen-game.active .player-bar .player-info{text-align:left !important}",
    "js": "document.body.classList.add('clock-stacked');\ntry{document.querySelectorAll('#seg-clock-position button').forEach(function(b){b.classList.toggle('selected',b.getAttribute('data-v')==='stacked');});}catch(e){}\napi.onCleanup(function(){document.body.classList.remove('clock-stacked');try{var s=JSON.parse(localStorage.getItem('bchess-v2-settings')||'{}');s.clockPosition='left';localStorage.setItem('bchess-v2-settings',JSON.stringify(s));document.querySelectorAll('#seg-clock-position button').forEach(function(b){b.classList.toggle('selected',b.getAttribute('data-v')==='left');});}catch(e){}});"
  },
  {
    "format": 1,
    "id": "tablero-tranquilo",
    "name": "Tablero tranquilo",
    "version": "1.0.0",
    "type": "skin",
    "author": "B-Chess",
    "description": "Suaviza ligeramente los colores del tablero sin ocultar información.",
    "preview": "assets/img/skins/preview-tablero-tranquilo.jpg",
    "css": ".board, .game-board, .chessboard { filter: saturate(0.88) contrast(0.96); }"
  },
  {
    "format": 1,
    "id": "movimiento-reducido",
    "name": "Movimiento reducido",
    "version": "1.0.0",
    "type": "feature",
    "author": "B-Chess",
    "description": "Reduce animaciones y transiciones para una interfaz más tranquila.",
    "preview": "assets/img/skins/preview-movimiento-reducido.jpg",
    "css": "*, *::before, *::after {\n  animation-duration: 0.001ms !important;\n  animation-iteration-count: 1 !important;\n  scroll-behavior: auto !important;\n  transition-duration: 0.001ms !important;\n}"
  }
];
