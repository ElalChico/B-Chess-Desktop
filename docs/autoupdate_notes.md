# Sistema de actualizaciones — análisis del problema (B-Chess Desktop)

Documentación del problema que se presentó de actualización no funcionando y
de la solución implementada. Basado en los logs de la app instalada y en el
registro de errores globales del actual (`CONSOLA DE DIAGNÓSTICO` → Copiar log).

## Diagnóstico por qué no funcionaba la actualización

### 1. `js/update.js` llamaba `renderWarnings()` — función que no existía
En `boot()`:
```js
function boot() {
  renderReleaseNotes(); renderWarnings(); wireButtons(); ...
}
```
`renderWarnings` no existe en ningún archivo del proyecto. El `ReferenceError`
abortaba el arranque del actualizador: ningún listener (`update-available`,
`update-downloaded`, botones, badge) se registraba. → **Se quita la llamada.**

### 2. Dos fuentes de verdad distintas
- `checkForUpdateAPKStyle()`: consulta la API de GitHub (`/releases?per_page=20`)
  y encuentra el asset `.exe` directo. Esa versión (2.2.47/2.2.51) no aparecía
  en `latest.yml` ni era compatible con la descarga de electron-updater.
- `electron-updater`: usa `latest.yml` + `app-update.yml` (feed de GitHub).
- Si el renderer anunciaba una versión que electron-updater no tenía, el botón
  "Descargar e instalar" fallaba ("No update available").
→ **Solución:** en Electron, una sola fuente de verdad: los eventos de
  `BCHESS_DESKTOP` (`onUpdateAvailable`, `onUpdateProgress`,
  `onUpdateDownloaded`, `onUpdateError`, `onUpdateNotAvailable`). La consulta
  directa a la API de GitHub queda solo para el navegador (`wireBrowserAutoCheck`).

### 3. Descarga automática innecesaria
`wireElectronUpdater()` descargaba AUTOMÁTICAMENTE al recibir
`update-available` (`desk.downloadUpdate()`), así que el botón "Reinicia ahora"
nunca se veía a menos que el usuario esperara a la descarga.
→ **Solución:** quitar la auto-descarga; esperar al clic del usuario.

### 4. El release v2.2.48 quedó en DRAFT
`gh release view v2.2.48` mostraba `isDraft: true`. El endpoint
`/releases/latest` ignora drafts, y `/releases` sin token tampoco los devuelve.
→ **Solución:** publicar el release: `gh release edit v2.2.53 --draft=false --latest`.

### 5. Novedad del diagnóstico (v2.2.53+)
- Consola global (`updateConsole`): captura `window.onerror`,
  `unhandledrejection`, `console.error` envuelto y `app-error` del proceso main.
- Log del proceso main (`main.log`) integrado en Copiar/Descargar log.
- Filtro "Solo errores": por defecto muestra errores únicamente.
- Sanitización (`sanitizeLine`): URLs → `[url]`, rutas absolutas → `[ruta]`,
  tokens largos → `[token]`, recorte a 140 caracteres. Así no se puede usar la
  consola para descubrir credenciales, IPs internas, rutas locales ni exploits.

### 6. Estructura correcta de una actualización que funciona
1. **Electron main**: `setupAutoUpdater()` + IPC (`update-download`,
   `update-quit-and-install`, `update-check`) + handlers de eventos.
2. **Resources**: `app-update.yml` (provider github + owner/repo +
   `updaterCacheDirName`) y `latest.yml` (versión + asset + sha512).
3. **Renderer**: `wireElectronUpdater()` → eventos →
   `showUpdateScreen(downloading/downloaded/error)` → clic en
   "Descargar e instalar" → `doDownloadFlow()` → progreso → "Reinicia ahora" →
   `quitAndInstall()`.
4. **GitHub**: release publicado (no draft) con assets + `latest.yml`.

---

## Versiones conocidas del bug (para referencia)
| Versión | Problema |
|---|---|
| 2.2.42 | Bridge roto: `update.js` buscaba updater en `BCHESS_DESKTOP`, pero estaba expuesto en `BCHESS_LAN` → sin aviso ni descarga. |
| 2.2.46 | `app-update.yml`sin `currentVersion`; check APK-style, download bajo electron-updater → chocaban. |
| 2.2.47 | Release `v2.2.48` publicado como draft → `/releases/latest` lo ignoraba. |
| 2.2.48 | `boot()` llamaba `renderWarnings()` → `ReferenceError` abortaba todo. |
| 2.2.49 | Consola buena, pero capturaba logs útiles sin limitar seguridad. |
