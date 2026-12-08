# B-Chess Desktop

[![Versión](https://img.shields.io/github/v/release/ElalChico/B-Chess-Desktop)](https://github.com/ElalChico/B-Chess-Desktop/releases/latest)

**B-Chess Desktop v2.3.3** — ajedrez para escritorio (Electron): partidas contra la IA (Stockfish), P2P en línea, LAN, torneos (Round Robin, Single/Double Elimination, Suizo), espectador multi-tablón, perfil con trofeos reales, historial, PGN, multimedia y actualizaciones automáticas.

Versión web (GitHub Pages): https://elalchico.github.io/B-Chess-Desktop/

---

## Descarga directa

| Botón | Enlace | Descripción |
|-------|--------|-------------|
| **Directo estable** | [B-Chess-Desktop-Setup.exe](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe) | Instalador siempre apuntando a la última versión; el nombre nunca cambia. |
| **Directo versionado** | [B-Chess-Desktop-2.3.3-Setup.exe](https://github.com/ElalChico/B-Chess-Desktop/releases/download/v2.3.3/B-Chess-Desktop-2.3.3-Setup.exe) | Instalador de la versión v2.3.3 exacta. |
| **Release (página)** | [releases/latest](https://github.com/ElalChico/B-Chess-Desktop/releases/latest) | Página de la release con todos los archivos. |
| **Release concreta** | [releases/tag/v2.3.3](https://github.com/ElalChico/B-Chess-Desktop/releases/tag/v2.3.3) | Página de la versión v2.3.3. |

<p>
  <a href="https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe"><img alt="Descargar B-Chess Desktop" src="https://img.shields.io/badge/Descargar-B--Chess%20Desktop-blue?style=for-the-badge"></a>
</p>

### Assets de la release v2.3.3

1. `B-Chess-Desktop-2.3.3-Setup.exe` — instalador Windows x64 (NSIS), nombre versionado.
2. `B-Chess-Desktop-Setup.exe` — alias de nombre fijo, idéntico byte a byte; es el que usan los botones permanentes.
3. `B-Chess-Desktop-2.3.3-Setup.exe.blockmap` — mapa para actualizaciones delta de electron-updater.
4. `latest.yml` — manifiesto de actualización automática (versión, sha512, tamaño, URL del instalador).

Requisitos: Windows 10/11 x64.

---

## Funcionalidades

### Juego
- Partidas contra la IA (Stockfish integrado, niveles) o entre humanos.
- Modos de conexión: P2P (WebRTC + Firebase, código de 6 caracteres), LAN (TCP puerto 5891, solo escritorio), Bluetooth solo en APK/Android.
- Relojes, ritmos, premove, movimientos legales, jaque, deshacer, PGN, autoguardado.
- Menú contextual del tablero (clic derecho): cancelar premoves, copiar FEN/PGN/FEN URL, girar, voltear, analizar, herramientas.
- Chat flotante arrastrable en pantalla completa + tablero completo.
- Temas (22) y sets de piezas (16); fondo negro puro (`#000000`) en configuración.

### Torneos
- Tipos: Round Robin, Single Elimination, Double Elimination, Suizo.
- Participantes sincronizados, añadir en lote, drag & drop, seeding, rondas, llave visual, progresión automática.
- Espectador multi-tablón estilo Lichess; transmisión continua; rotación 180°; vista individual.

### Perfil
- Estadísticas, ELO B-Chess (Glicko-2), historial con PGN y anotaciones, importación/exportación, favoritos, gráficas.
- **Trofeos reales**: 16 trofeos con rareza; se evalúan contra estadísticas y partidas reales (`localStorage.bchess-v2-trophies`); no hay simulación. Se comprueban al terminar cada partida. Ejemplos: primera partida, primera victoria, 10/50 victorias, mate, 10 mates, blitz, clásica, online, torneo, sin errores, maratón, constante, director.
- Insignia B-CHESS: 100+ partidas + 60+ días distintos.
- Carpetas por género en la playlist musical; progreso, portada, auto-skip, minirreproductor arrastrable, radio en vivo (solo emisoras activas), mix por género.

### Multimedia
- Radio, playlist YouTube, minirreproductor con memoria de posición, volumen, controles, barras de progreso/tiempo.

### Actualización
- electron-updater con `latest.yml`, instalador versionado + alias estable; app-update.yml en recursos; verificación de versión; releases solo con la versión actual + versión `stable` si existe.

---

## Capturas reales

### 1. Inicio

![Inicio de B-Chess](docs/screenshots/01-inicio.png)

Pantalla de bienvenida, acceso rápido a **Jugar vs IA** (Stockfish) y **Jugar en línea** (P2P), chips informativos, estado de conexión y versión instalada.

### 2. Configurar partida vs IA

![Configuración vs IA](docs/screenshots/02-setup-ia.png)

Color, reloj, dificultad (niveles 1–10), velocidad de la IA; modo progresivo; dificultad en vivo.

### 3. Perfil

![Perfil del jugador](docs/screenshots/03-perfil.png)

@handle, ELO B-Chess, insignia B-CHESS, trofeos reales con rareza, contador "X de Y ganados", importación, favoritos, gráficas (resumen, flujo, aperturas, progreso, color).

### 4. Ajustes

![Ajustes generales](docs/screenshots/04-ajustes.png)

Fondo negro puro (`#000000`); vista previa en vivo; temas y piezas; sonido; premove; coordenadas; estilo de reloj; movimientos legales; indicación de jaque; deshacer; autoguardado PGN; privacidad P2P; pestaña Devs (update, diagnóstico, mantenimiento, seguridad, notas de versión).

### 5. Historial

![Historial de partidas](docs/screenshots/05-historial.png)

PGN, miniaturas, tiempos, anotaciones; filtros Todas / vs IA / En línea; importar historial (todas, torneo, marcadas, vs IA); compatible con B-Chess Desktop, APK/PWA, GM-3000, GM-2000.

### 6. Conexión y transmisión

![Conexión y transmisión](docs/screenshots/06-conexion-transmision.png)

P2P con código de 6 caracteres; transmisión; sala multi-tablero; conexión LAN/P2P.

### 7. Partida

![Partida](docs/screenshots/07-partida.png)

Tablero con relojes, movimientos, panel de análisis, chat, menú contextual.

---

## Desarrollo

```bash
npm install
npm start                 # abrir la app Electron
python -m http.server 8090   # versión web local: http://127.0.0.1:8090/
```

### Verificación obligatoria antes de commit / build / release

```bash
npm run verify:encoding
```

Falla si encuentra `U+FFFD`, secuencias de `?` repetidos, `?` dentro de palabras, mojibake típico o UTF-8 inválido.

### Build (Windows x64)

```bash
npm run verify:encoding
npm run build      # nunca build:raw
```

`npm run build` (`scripts/build-win.js`) limpia `INSTALADOR/`, compila con electron-builder + NSIS, incrusta icono y metadatos con rcedit, escribe `app-update.yml`, y genera en `INSTALADOR/`:

- `B-Chess-Desktop-<version>-Setup.exe`
- `B-Chess-Desktop-Setup.exe` (alias de nombre fijo, idéntico byte a byte)
- `B-Chess-Desktop-<version>-Setup.exe.blockmap`
- `latest.yml`

### Publicar release

```bash
npm run verify:encoding
npm run build
npm run publish    # scripts/publish-release.js
```

`npm run publish` verifica encoding + versión coherente (`package.json`, `package-lock.json`, `js/update.js`, `service-worker.js`), verifica los 4 assets, sube con `--clobber`, crea/actualiza `v<version>`, marca latest, borra releases y tags anteriores (conservando `stable` si existe) y verifica el resultado. Release body y README incluyen botones de descarga.

### Firma de código opcional

No hay claves ni certificados en el repo. Si dispones de un PFX de una CA confiable:

```powershell
$env:WIN_CSC_LINK = 'C:\ruta\certificado.pfx'
$env:WIN_CSC_KEY_PASSWORD = '<password>'   # no escribir contraseñas reales en el repo
$env:CSC_KEY_PASSWORD = $env:WIN_CSC_KEY_PASSWORD
npm run verify:encoding
npm run build
```

Con `WIN_CSC_LINK` o `CSC_LINK`, `scripts/build-win.js` activa `win.signAndEditExecutable` + `win.signExecutable`; la contraseña se lee de `WIN_CSC_KEY_PASSWORD` o `CSC_KEY_PASSWORD`. Sin certificado, el build queda sin firmar.

Sin pagar ni registrarse puedes crear un certificado **self-signed** local (`New-SelfSignedCertificate -Type CodeSigningCert`, `signtool`, `certmgr`, `certutil`) y firmar en tu PC, pero **no da confianza pública**: no evita SmartScreen en otros equipos ni verifica identidad ante Windows. Para firma pública confiable se necesita un certificado Code Signing de una CA confiada (hay proveedores gratuitos para proyectos open-source que requieren registro + verificación; no se usa aquí) o una CA corporativa/propia incluida en la cadena de confianza. No se paga ningún certificado.

### Versionado

Sincronizar siempre en el mismo cambio:

- `package.json` -> `version`
- `package-lock.json` -> `version` + `packages[""].version`
- `js/update.js` -> `CURRENT_VERSION`
- `service-worker.js` -> `VERSION`

Versión actual: **2.3.3** (tag `v2.3.3`).

### Web (GitHub Pages)

Página servida desde `main`. Versión actual desplegada: **v2.3.3**. URL: https://elalchico.github.io/B-Chess-Desktop/

---

## Licencia

MIT — Hecho por Elal Chico.
