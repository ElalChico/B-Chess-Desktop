# B-Chess Desktop v2.5.5

**Versión única y estable.** Todas las versiones anteriores han sido retiradas.

## Qué trae esta versión

### Motor y partidas
- **Motor Stockfish local reparado**: el `.wasm` se carga como Blob con el MIME correcto; la IA vuelve a jugar y ya no agota su reloj mientras «piensa».
- **Lichess Cloud con freno**: 2,5 s máximo por consulta de evaluación y caché de posiciones no cubiertas; la nube ya no cuelga la jugada.
- **Premove arreglado**: el alfil, la torre y la dama ya calculan bien sus casillas de destino (la raya de deslizamiento ya no moría en la primera casilla vacía).
- **Arrastrar y soltar**: al soltar un premove ya no se rechaza por la carrera turno/rival; la jugada real se valida siempre con el estado más reciente.

### Nuevo ajuste de premove
- **«Cancelar premove»** con dos opciones: **«Solo la jugada imposible»** (descarta solo la jugada que ya no es legal) o **«Toda la cola»** (cancela todo lo pendiente). En ambos casos se cancela siempre con jaque o al hacer clic fuera del tablero.

### Interfaz y pulido
- El premove ahora se cancela siempre que tu rey quede en jaque, también contra la IA (antes solo online).
- Avatares preset sin marco circular; selección de avatares centrada.
- Botón directo **«APK para tablet»** en la pantalla de actualización.
- Motor/IA, avatar y premove: diagnóstico activo (`BCHESS_DEBUG`) en Ajustes → Diagnóstico.

## Formatos

| Formato | Dónde |
|---|---|
| **Windows x64 (instalador)** | este release (`B-Chess-Desktop-2.5.5-Setup.exe`) |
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
