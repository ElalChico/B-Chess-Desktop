# B-Chess Desktop

**B-Chess**: el mismo motor y las mismas piezas en dos versiones: **APK para Android** (con Bluetooth) y **Desktop para Windows** (esta aplicaciÃ³n). Son la misma app, adaptada a cada plataforma.

> El repositorio del APK (versiÃ³n mÃ³vil con Bluetooth) es [ElalChico/B-Chess](https://github.com/ElalChico/B-Chess).  
> Este repositorio es SOLO la versiÃ³n PC/Windows.

## Descarga

### Descarga directa (siempre la Ãºltima versiÃ³n)

<a href="https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe"><img src="https://img.shields.io/badge/DESCARGAR%20AHORA-B--Chess--Desktop--Setup.exe-2ea043?style=for-the-badge&logo=windows&logoColor=white&labelColor=106e2a" alt="Descargar ahora" /></a>

[![Descargar B-Chess Desktop](https://img.shields.io/badge/Descargar-B--Chess--Desktop--Setup.exe-2ea043?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe)

**Descarga directa â†’** [**B-Chess-Desktop-Setup.exe**](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe) (siempre apunta a la Ãºltima versiÃ³n â€” ahora **v2.2.68**)

[![Ãšltima versiÃ³n](https://img.shields.io/github/v/release/ElalChico/B-Chess-Desktop?style=flat-square)](https://github.com/ElalChico/B-Chess-Desktop/releases/latest)
[![Descargas](https://img.shields.io/github/downloads/ElalChico/B-Chess-Desktop/total?style=flat-square)](https://github.com/ElalChico/B-Chess-Desktop/releases)
[![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-blue.svg?style=flat-square)](LICENSE)

### Cuadro de versiones

| VersiÃ³n | Plataforma | Bluetooth | LAN | P2P | Descarga |
|---------|------------|-----------|-----|-----|----------|
| **B-Chess Desktop** | Windows (.exe) | âŒ No | âœ… SÃ­ | âœ… SÃ­ | [Setup.exe](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe) |
| **B-Chess Web** | Navegador (PWA) | âŒ No | âŒ No | âœ… SÃ­ | [elalchico.github.io/B-Chess-Desktop/](https://elalchico.github.io/B-Chess-Desktop/) |
| **B-Chess APK** | Android (.apk) | âœ… SÃ­ | âœ… SÃ­ | âœ… SÃ­ | [Repo del APK](https://github.com/ElalChico/B-Chess) |

> **La versiÃ³n web es la versiÃ³n Desktop adaptada para el navegador** â€” no es la APK. No tiene acceso a sockets TCP (LAN deshabilitada) ni a Bluetooth (SPP clÃ¡sico). Para esas funciones usa el .exe de Windows o el APK de Android.

## PRUÃ‰BALO AHORA EN EL NAVEGADOR (versiÃ³n web)

<a href="https://elalchico.github.io/B-Chess-Desktop/"><img src="https://img.shields.io/badge/PRU%C3%89BALO%20AHORA%20EN%20EL%20NAVEGADOR-WEB%20P2P-1f6feb?style=for-the-badge&logo=githubpages&logoColor=white&labelColor=1552c9" alt="PruÃ©balo ahora en el navegador" /></a>

**[PRUÃ‰BALO AHORA EN EL NAVEGADOR â€” B-CHESS DESKTOP WEB](https://elalchico.github.io/B-Chess-Desktop/)**

La versiÃ³n web (GitHub Pages/PWA) se actualiza sola con cada push a este repositorio. Funciona en Chrome y Edge, se instala como app propia y guarda el historial en el navegador (localStorage).

> **QuÃ© funciona en el navegador:** **P2P (Internet)** â€” salas de 6 caracteres por WebRTC, compatible PCâ†”PC y PCâ†”APK. **LAN (IP:puerto) NO funciona en el navegador** (los navegadores no exponen sockets TCP crudos; en la web el botÃ³n aparece como Â«Solo en .exeÂ») y **Bluetooth no existe en la web** (el APK sÃ­ lo tiene). Para jugar en red local usa la [descarga de escritorio (.exe)](#descarga) de arriba o el [APK de Android](https://github.com/ElalChico/B-Chess) para Bluetooth.

## QuÃ© es

B-Chess es una aplicaciÃ³n para jugar ajedrez principalmente **por P2P (Internet) y LAN (red local)**. TambiÃ©n puedes practicar contra la IA (Stockfish) como opciÃ³n secundaria.

- **En lÃ­nea P2P** â€” salas de 6 caracteres, conexiÃ³n directa dispositivoâ†”dispositivo vÃ­a WebRTC, compatible con el APK mÃ³vil (mismo protocolo `v:2`). **Funciona tambiÃ©n en la versiÃ³n web**.
- **LAN / Red local** â€” juega PCâ†”PC y PCâ†”APK por **TCP directo** (puerto 5891), sin Internet. El anfitriÃ³n ve su IP local con un toque; el invitado solo introduce `IP:puerto`. **Solo en la app de escritorio (.exe), no en la versiÃ³n web.**
- **VS IA** â€” motor **Stockfish** adaptado con fuerza ajustable (~400â€“3190 Elo, 10 niveles). OpciÃ³n secundaria para practicar.
- **Torneos** â€” partidas individuales o por rondas con colores alternados y marcador.
- **Historial local** â€” PGN + miniaturas + estadÃ­sticas grÃ¡ficas (resumen, flujo, aperturas, progreso, resultados por color) con grÃ¡ficos grandes en tarjetas iguales.
- **Premove** â€” encadena jugadas por adelantado como en Lichess. **Ilimitado** (sin lÃ­mite de 4-5 jugadas), se cancela al hacer clic fuera del tablero y se cancela automÃ¡ticamente si el rival te deja en jaque. Permite defensa sobre pieza propia.
- **Relojes** con autoridad del anfitriÃ³n y sincronizaciÃ³n por red.
- **Privacidad en lÃ­nea** â€” eliges quÃ© compartes con el rival: foto, identidad (@handle/nombre), estadÃ­sticas G/E/P e historial de partidas. Todo viene activado por defecto.
- **Actualizaciones automÃ¡ticas** â€” como en el APK: la app comprueba cada release y se actualiza sola, **reemplazando la instalaciÃ³n anterior** (sin copias viejas ocupando espacio).
- **Icono Stockfish** propio como avatar del rival vs IA; fotos y usernames en tablero y fin de partida.
- **Historial** con vistas Tarjetas / Compacta / Lista.
- **Importar historial** desde B-Chess Desktop / APK / PWA, **GM-3000** y **GM-2000** (JSON o PGN, con archivo, pegado o nuestro formato) y **duplicados detectados**.
- **Favoritos con nota** â€” marca partidas con alfiner y aÃ±ade una nota propia desde un modal.
- **ConexiÃ³n P2P con gato vectorial** â€” animaciÃ³n SVG fluida (respira, parpadea, cola mÃ³vil), sin pÃ­xeles ni fondo, en verde/Ã¡mbar/rojo segÃºn el estado. GIF del gatito Wi-Fi en conexiÃ³n exitosa y gato con cable roto en conexiÃ³n perdida (fondo negro).
- **Panel de movimientos colapsable** para dar todo el ancho al tablero.
- **Pantalla completa / Tablero completo**: el tablero mantiene siempre la perspectiva cuadrada (lado menor del contenedor), sin deformarse.
- **Perfil HUD** â€” rediseÃ±o serio tipo juego: avatar octogonal, estadÃ­sticas estilo HUD.
- **BotÃ³n "Configurar IA"** â€” engranaje compacto que no tapa los otros botones del panel.
- **ReproducciÃ³n automÃ¡tica**: el botÃ³n play se convierte en pausa al reproducir.
- **Estilo de reloj**: nuevo modo "Relleno" en ajustes â€” el reloj se pinta de verde en tu turno y rojo al agotarse el tiempo, con letras negras (modo "Borde" clÃ¡sico disponible).
- **Al finalizar la partida**, desaparecen los botones "Tablas" y "Rendirse" (no aplican al revisar historial).
- **RevisiÃ³n de partidas**: mantÃ©n pulsado "Siguiente" para avanzar el historial mÃ¡s rÃ¡pido; al salir de la revisiÃ³n vuelves a la pestaÃ±a del perfil que estabas viendo.

## InstalaciÃ³n

### OpciÃ³n A â€” Instalador nativo para Windows (recomendada)

1. Descarga el instalador con el botÃ³n de arriba o desde **[Releases Â· B-Chess Desktop](https://github.com/ElalChico/B-Chess-Desktop/releases/latest)**.
2. Ejecuta `B-Chess-Desktop-Setup.exe`. Se crea en el menÃº Inicio con su icono.
3. **Actualizaciones automÃ¡ticas:** al instalarse, la app comprueba automÃ¡ticamente los releases de este repo; cuando se publica una versiÃ³n nueva, la app la descarga e instala **sin desinstalar** â€” tu historial, avatar y ajustes se conservan. Las actualizaciones usan un `blockmap` (descarga solo lo que cambia).

> **Nota:** para partidas por LAN / PCâ†”APK debes usar la OpciÃ³n A (la PWA en el navegador no tiene acceso a sockets TCP). **Bluetooth no estÃ¡ disponible en escritorio ni en la web** â€” el APK de Android sÃ­ incluye Bluetooth (SPP clÃ¡sico). Para Bluetooth, usa el [APK de Android](https://github.com/ElalChico/B-Chess).

### OpciÃ³n B â€” PWA en el navegador

1. Abre **https://elalchico.github.io/B-Chess-Desktop/** en Chrome o Edge.
2. Pulsa el icono **Instalar B-Chess Desktop** en la barra.
3. Se instala como una app propia y se actualiza sola al abrirla (service worker).

> **QuÃ© funciona en la versiÃ³n web (OpciÃ³n B):** **solo P2P (Internet)**. Los navegadores no pueden abrir sockets TCP crudos, asÃ­ que **LAN estÃ¡ deshabilitada** en la versiÃ³n web (el botÃ³n aparece atenuado como Â«Solo en .exeÂ»). Bluetooth no existe. **Si quieres jugar en red local, usa la [OpciÃ³n A â€” instalador .exe](https://github.com/ElalChico/B-Chess-Desktop/releases/latest).**

## Desarrollo

```bash
python -m http.server 8090   # abre http://127.0.0.1:8090/
npm install
npm start                    # abre la app Electron de escritorio
npm run build                # genera dist/B-Chess-Desktop-Setup.exe
npm run release              # build + publica release en GitHub (requiere GH_TOKEN)
```

## ConexiÃ³n: modos disponibles

| Modo | Web (GitHub Pages) | .exe (Electron) | APK (Android) | DescripciÃ³n |
|------|--------------------|-----------------|-------------|-------------|
| **P2P (Internet)** | âœ… Funciona | âœ… Funciona | âœ… Funciona | CÃ³digo de 6 caracteres, WebRTC + Firebase signaling. Compatible PCâ†”PC y PCâ†”APK. |
| **LAN (IP Local)** | âŒ Deshabilitada | âœ… Funciona | âœ… Funciona | TCP directo puerto 5891. Compatible PCâ†”PC y PCâ†”APK. Requiere red local. |
| **Bluetooth** | âŒ No existe | âŒ No existe | âœ… SÃ­ (SPP clÃ¡sico) | Web Bluetooth API solo soporta BLE (no SPP clÃ¡sico). |

> El .exe conserva LAN; la versiÃ³n web (GitHub Pages/PWA) solo ofrece P2P. LAN en la web estÃ¡ **deshabilitada a propÃ³sito** (los navegadores no exponen sockets TCP).

## Licencia

MIT â€” Hecho por Elal Chico.
