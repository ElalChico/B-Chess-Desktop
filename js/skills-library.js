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
    "css": "html { font-size: 106% !important; }\n.text-info, .muted, .form-label, .settings-card-text { font-size: 13px !important; }\n.btn { font-size: 13px !important; }"
  },
  {
    "format": 1,
    "id": "tablero-tranquilo",
    "name": "Tablero tranquilo",
    "version": "1.0.0",
    "type": "skin",
    "author": "B-Chess",
    "description": "Suaviza ligeramente los colores del tablero sin ocultar información.",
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
    "css": "*, *::before, *::after {\n  animation-duration: 0.001ms !important;\n  animation-iteration-count: 1 !important;\n  scroll-behavior: auto !important;\n  transition-duration: 0.001ms !important;\n}"
  }
];
