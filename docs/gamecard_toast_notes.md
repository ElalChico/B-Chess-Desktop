# Notas: Tarjetas de partidas, Toast de actualización, Documentación de automatismos

## Tarjetas de partidas (game-card)

Estructura actual (comprobada): `game-card` → [`game-card-badge`, `game-thumb`, `game-card-footer`].
- Badge: franja negra estática ARRIBA del tablero (`top: 0; left:0; right:0; width: 100%`), para "Derrota" con marco rojo potente.
- Footer: franja negra estática ABAJO del tablero con datos (vs IA/Stockfish/date) + alfiler de favoritos a la derecha.
- El tablerito ya NO está tapado: badge y footer son estáticos, el thumb (board) queda en medio, visible.

## Alfiler de favoritos
- `FAV_STAR_SVG` en `js/profile.js`: ícono pin (crírculo + tallo) — área clickable 26x26px (`.game-card-fav`), activo con `.active` (amarillo).

## Toast de “actualización disponible” (v2.2.57+)
- `#update-available-toast` (fixed bottom-right, z-index 60): NOTIFICA_FLOTANTE tipo facebook. Al detectar update disponible (electron-updater `onUpdateAvailable` o `checkForUpdateAPKStyle`), se muestra; al hacer clic → `window.setScreen('update')` (pantalla de actualización).
- Implementación: `showUpdateAvailableToast(latest, current)` + `hideUpdateAvailableToast()` en `js/update.js`.
- El update screen NO se abre automáticamente; el toast es el puente.

## Documentación del problema original (automatismos)
Ver `docs/autoupdate_notes.md` — diagnóstico de por qué no funcionaba la actualización (desde v2.2.42 hasta v2.2.55) y la estructura correcta del sistema.
