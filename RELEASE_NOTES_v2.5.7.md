# B-Chess Desktop v2.5.7

**Versión única y estable.** Todas las versiones anteriores han sido retiradas.

## Qué trae esta versión

### Reproductor multimedia rediseñado
- Player a la izquierda (portada, info «ahora sonando», panel de progreso, transportes ◀ ▶, reinicio de posición, volumen, Portada/Barras, onda, tema, diagnóstico) y lista/pestañas a la derecha (Radio con género, estado y estaciones; consola de audio + playlist).
- Eliminados los duplicados de IDs y bloques muertos (bloque `.media-stations-list`, info/progreso duplicados); cada ID existe una sola vez.
- Corregido el error de sintaxis en `js/app.js` (`createAnalyser`).

### Interfaz y pulido
- Enlaces README corregidos (tag del .exe versionado, APK real) y versiones sincronizadas en package.json, package-lock.json, manifest.json, service-worker.js y js/update.js.

## Formatos
| Formato | Dónde |
|---|---|
| **Windows x64 (instalador)** | este release (`B-Chess-Desktop-2.5.7-Setup.exe`) |
| **Web (navegador)** | https://elalchico.github.io/B-Chess-Desktop/ |
| **APK tablet Android** | este release (wrapper Capacitor con `server.url` a la web en vivo: siempre la última versión al abrir) |
| **APK nativa Android** | otro repo: [`ElalChico/B-Chess`](https://github.com/ElalChico/B-Chess) |

## APK tablet — siempre la última versión
La APK es un contenedor Capacitor que **carga la web publicada en vivo** (`server.url` → https://elalchico.github.io/B-Chess-Desktop/). Cada vez que la abres estás viendo **la versión más reciente**, sin necesidad de reinstalar. Su código web embebido actúa solo como respaldo sin conexión.

## Actualización
- **EXE**: la propia app se actualiza sola (electron-updater) o descarga el instalador.
- **Web/PWA**: se actualiza al abrir o recargar la página.
- **APK tablet**: carga la web publicada en vivo; al abrirla **siempre** ves la versión más reciente (sin reinstalar). Solo hay que actualizar la APK si cambia el contenedor nativo (versión de Android, permisos), no el contenido web.

## Verificación
- `latest.yml`, blockmap y alias de nombre fijo incluidos; `B-Chess-Desktop-Setup.exe` es idéntico byte a byte al instalador versionado.
- El repo conserva **una única release**: esta.
