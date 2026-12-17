const fs = require('fs');
const regPath = 'C:\\Users\\elalc\\.config\\opencode\\dashboard\\registry.json';
const r = JSON.parse(fs.readFileSync(regPath, 'utf8').replace(/^\uFEFF/, ''));
const key = 'd:/archivos/elalc_backup_priority/b-chess-desktop';
const e = r.projects[key];
const add = ' Fix tablero centrado en fullscreen: board-column en grid-column 2 (era 1) en fullscreen full-board para centrar el tablero; también en #screen-game.active. Tablero ahora centrado correctamente en modo tablero completo.';
if (!String(e.notes || '').includes('tablero centrado')) e.notes = String(e.notes || '') + add;
fs.writeFileSync(regPath, JSON.stringify(r, null, 2) + '\n', 'utf8');
console.log('nota tablero en registry:', String(e.notes).includes('tablero centrado'));

const logPath = 'C:\\Users\\elalc\\.config\\opencode\\logs\\CREATE-b-chess-desktop.md';
fs.appendFileSync(logPath, [
  '',
  '## 2026-12-16 — Fix tablero centrado en fullscreen (tablero completo)',
  '',
  '- **Problema:** En modo tablero completo (fullscreen + full-board), el tablero aparecía desplazado hacia la derecha, pegado al borde derecho, dejando espacio vacío a la izquierda.',
  '- **Causa:** El `.board-column` tenía `grid-column: 1` en el modo `fullscreen.full-board`, pero el `.game-main` usa `grid-template-columns: 146px 747px` (dos columnas: 146px para relojes + 747px para el tablero). El tablero debe estar en la columna 2 (747px), no en la 1 (146px).',
  '- **Fix:** Cambiado `grid-column: 1` a `grid-column: 2` en dos lugares:',
  '  - `body.fullscreen.full-board .board-column` (línea 3171)',
  '  - `#screen-game.active .board-column` (línea 8060)',
  '- **Verificación:** Verificado en vivo: tablero centrado perfectamente en modo tablero completo.',
  '- **Commits:** 48f6f79 (fix layout panel 298px) + commit actual (fix tablero centrado).',
  ''
].join('\n'), 'utf8');
console.log('log actualizado');