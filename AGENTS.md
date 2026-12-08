# AGENTS.md — B-Chess Desktop

<!-- encoding-allow-mojibake-examples -->

Reglas obligatorias para cualquier agente que trabaje en este repositorio.

## 1. Encoding UTF-8: verificación obligatoria antes de commit, build y release

**Contexto crítico (incidente real ya ocurrido en este repo):**
una conversión automática `UTF-8 → Windows-1252 → UTF-8` aplicada varias veces
sobre archivos ya corregidos **destruyó texto de forma irreversible**. Los
caracteres afectados (`á é í ó ú ñ … — · → ♔ ♚ ✅ ❌ ├ ─ ≈ ●`) se convertirían en
`U+FFFD` o en signos `?` literales. Ninguna conversión posterior los recupera:
hay que restaurarlos desde un commit limpio.

**Regla:** antes de cualquier `git commit`, `npm run build` o publicación de
release, ejecutar:

```bash
npm run verify:encoding
```

El script (`scripts/verify-encoding.js`) falla con código de salida 1 si
encuentra:

- `U+FFFD` (carácter ya perdido)
- secuencias `???` o `?` dentro de palabras (`Navegaci?n`)
- mojibake típicos: `Ã…`, `Â…`, `â€…`, `Å…`, `ã…`
- bytes UTF-8 inválidos (Latin-1 crudo sin convertir)

**Prohibido** reparar el encoding con conversiones encadenadas. Si aparece mojibake:

1. Identificar el último commit con contenido **íntegro** (`git log --oneline`).
2. Restaurar desde ese commit con `git checkout <commit> -- <archivo>`.
3. Revertir la doble codificación **una sola vez** con Windows-1252 (CP1252),
   nunca ISO-8859-1, y verificando con `npm run verify:encoding`.
4. Si hay `U+FFFD` o `?` literales, el carácter está perdido: restaurar desde el
   commit limpio, no "reparar" el archivo roto.

**Al escribir archivos desde PowerShell**, usar
`[System.IO.File]::WriteAllBytes()` / `WriteAllText()` con UTF-8 explícito.
`Out-File`, `>` y `Set-Content` re-codifican y corrompen los bytes.

## 2. Reglas generales

- Responder siempre en español.
- No publicar releases sin `npm run verify:encoding` en verde.
- El versionado vive en `package.json`, `js/update.js` (`CURRENT_VERSION`) y
  `service-worker.js` (`VERSION`). Subir las tres al mismo tiempo.
- **Compilar con `npm run build`** (`scripts/build-win.js`), nunca con
  `npm run build:raw`: `build:raw` deja el `.exe` de la app con el icono por
  defecto de Electron y sin `app-update.yml` con `currentVersion`, lo que
  rompe el icono y el auto-updater.
- Cada release debe llevar estos 4 assets:
  `B-Chess-Desktop-<version>-Setup.exe`, `B-Chess-Desktop-Setup.exe` (alias de
  nombre fijo, sin el versionado; el botón del README apunta a ese),
  `B-Chess-Desktop-<version>-Setup.exe.blockmap` y `latest.yml`.
- `npm run build` limpia `INSTALADOR/` por completo: al terminar deben quedar
  solo los artefactos de la versión actual, nunca installers viejos.
- Al publicar, borrar las releases y los tags anteriores y dejar solo la
  versión actual.

## 3. Nuevas funcionalidades v2.2.90+

### Stockfish + Lichess API (gratis, sin cuenta)
- `js/engine.js` expone ahora:
  - `BCHESS_ENGINE.lichessEval(fen, depth)` — evaluación cloud (profundidad configurable)
  - `BCHESS_ENGINE.lichessOpening(fen)` — info de apertura (ECO, nombre, etc.)
  - `BCHESS_ENGINE.lichessTablebase(fen)` — tablebase de finales
  - `BCHESS_ENGINE.analyzePosition(fen, opts)` — análisis combinado local + Lichess
- El motor lite (`stockfish-19-lite-single`) topa en ~2100 ELO real. La etiqueta "Ultra ≈3190" usa `UCI_Elo: 2600` pero el lite no llega a 3000+.
- Para análisis profundo, usar `BCHESS_ENGINE.analyzePosition(fen, { lichess: true })`.

### Fin de partida: Guardar / No guardar + Anotaciones
- Al terminar una partida aparece modal **¿Guardar la partida?** con:
  - **Guardar** → guarda en historial + anota + actualiza ELO (si vs IA)
  - **No guardar** → NO guarda en historial, NO actualiza ELO
  - **Cancelar** → vuelve al end-modal normal (guarda sin anotación)
- Campo de **anotación** (textarea) opcional, visible en:
  - Historial (icono 💬 en tarjeta, tooltip con texto)
  - Reproducción PGN (barra de playback, texto 💬 ...)
- "Reproducir PGN" siempre carga la partida más reciente (recs[0]).

### Verificación antes de release
- `npm run verify:encoding` (obligatorio)
- `npm run build` (compila con rcedit + icono + app-update.yml)
- `npm run publish` (sube 4 assets, borra releases/tags anteriores)
