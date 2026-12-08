# B-Chess Desktop

<img src="assets/img/logo.png" alt="Logo de B-Chess" width="120" />

> **Proyecto de código abierto (open source)** — bajo licencia MIT. Puedes ver el código, compilarlo tú mismo, reportar errores y aportar mejoras en este repositorio. Sin cuentas, sin rastreo y sin sorpresas: tus datos quedan en tu equipo.

```text
$ b-chess --info
app......... B-Chess Desktop v2.3.1
autor....... Elal Chico (s4møth)
licencia.... MIT · código abierto
plataforma.. Windows (.exe) · Web/PWA
motor....... Stockfish local + Lichess Cloud
red......... P2P (Internet) · LAN solo .exe
datos....... 100% locales en tu equipo
```

**B-Chess**: el mismo motor y las mismas piezas en dos versiones: **APK para Android** (con Bluetooth) y **Desktop para Windows** (esta aplicación). Son la misma app, adaptada a cada plataforma.

> El repositorio del APK (versión móvil con Bluetooth) es [ElalChico/B-Chess](https://github.com/ElalChico/B-Chess).  
> Este repositorio es SOLO la versión PC/Windows.

## Descarga

### Descarga directa (siempre la última versión — v2.3.1)

<a href="https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe"><img src="https://img.shields.io/badge/DESCARGAR%20AHORA-B--Chess--Desktop--Setup.exe-2ea043?style=for-the-badge&logo=windows&logoColor=white&labelColor=106e2a" alt="Descargar ahora" /></a>

[![Última versión](https://img.shields.io/github/v/release/ElalChico/B-Chess-Desktop?style=flat-square)](https://github.com/ElalChico/B-Chess-Desktop/releases/latest)
[![Descargas reales: 45+](https://img.shields.io/badge/Descargas-45%2B-2ea043?style=flat-square)](https://github.com/ElalChico/B-Chess-Desktop/releases)

> **Nota sobre el contador:** GitHub muestra solo `1` descarga porque las releases anteriores (de donde se descargaron **más de 45 usuarios**) se eliminaron al publicar la versión actual. Las descargas reales superan esa cifra; el badge refleja el total histórico.
[![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-blue.svg?style=flat-square)](LICENSE)

### Cuadro de versiones

| Versión | Plataforma | Bluetooth | LAN | P2P | Descarga |
|---------|------------|-----------|-----|-----|----------|
| **B-Chess Desktop** | Windows (.exe) | ❌ No | ✅ Sí | ✅ Sí | [Setup.exe](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe) |
| **B-Chess Web** | Navegador (PWA) | ❌ No | ❌ No | ✅ Sí | [elalchico.github.io/B-Chess-Desktop/](https://elalchico.github.io/B-Chess-Desktop/) |
| **B-Chess APK** | Android (.apk) | ✅ Sí | ✅ Sí | ✅ Sí | [Repo del APK](https://github.com/ElalChico/B-Chess) |

> **La versión web es la versión Desktop adaptada para el navegador** — no es la APK. No tiene acceso a sockets TCP (LAN deshabilitada) ni a Bluetooth (SPP clásico). Para esas funciones usa el .exe de Windows o el APK de Android.

## Novedades en v2.3.1

- **Sonido de jugada ilegal**: al intentar un movimiento inválido (en partida, premove o explorar) suena el efecto de error.
- **Transporte sólido**: el botón P2P/LAN ya no reacciona al pasar el mouse como un botón; se enciende en verde solo cuando la conexión está activa.
- **Panel de transmisión sin repeticiones**: se quitó el encabezado interno duplicado (título/subtítulo/icono); queda la píldora de estado y el título de la ventana que lo contiene.
- **Color basado en ELO**: en la primera partida, el jugador con más ELO empieza con blancas. En partidas posteriores, el color se asigna al azar.

## Novedades en v2.3.0

- **Tablas con icono de manos**: el botón usa el símbolo clásico de apretón de manos.
- **Explorar se apaga con el mismo botón**: el botón pasa a «Salir» y devuelve la partida normal al instante (además de «Continuar»).
- **Transmisión desde el rail**: se abre como pantalla normal (no como ventana emergente). Desde Conexión sigue abriéndose como ventana emergente.
- **Selector de color**: piezas más grandes (40 px) y fondo gris azulado sólido con buen contraste.
- **Cuenta regresiva antes de empezar** (también vs IA): primero el 3-2-1 y recién después la primera jugada con los relojes corriendo.
- **Configuración con partida de fondo**: el botón principal dice «Volver a la partida» en vez de «Empezar partida», y aparece «Detener partida» para finalizarla de emergencia y poder crear una nueva.

## Novedades en v2.2.99

- **Modo explorar completo**: detecta el **enroque** (también arrastrando la torre), la **captura al paso** y **nunca permite comer al rey**.
- **Full Premove más preciso**: los destinos marcan solo lo alcanzable (respetando bloqueos), con enroque y captura al paso, y sin poder capturar al rey.
- **Arrastre arreglado**: las piezas ya no se quedan pegadas al puntero ni casi transparentes si se pierde el evento de soltar.
- **Reloj**: se aplica de verdad el estilo elegido en Ajustes (clásico, relleno, minimal, panel).
- **Selector de color**: fondo amarillo ultra oscuro.
- **Inicio más limpio**: sin los chips inferiores ni el indicador de conexión duplicado (ya está el del rail).

## Novedades en v2.2.98

- **Explorar mejorado**: arrastre natural de piezas (además del clic), **PGN paralelo navegable** (vuelve a cualquier jugada y sigue jugando desde ahí) y botón **Copiar PGN**. La barra ahora aparece sobre el historial con fondo sólido.
- **Botones sólidos**: se eliminó la transparencia de los botones principales (acciones, segmentos, chips, pestañas y nav) para un look de app nativa.
- **Inicio**: fondo ultra negro con marco blanco; «Jugar vs IA» y «Jugar en línea» con el mismo estilo.
- **Perfil superior**: fuente común y avatar redondo sin brillos ni neón.
- **Acerca de**: avatar más grande y protegido contra descarga, enlaces estilo botón de GitHub e información actualizada.
- **Ajustes**: la paleta del resaltado va junto a «Último movimiento» con su etiqueta; la firma es `$ s4møth_` en verde sobre negro.
- **Selector de color** en la configuración con fondo amarillo de contraste.
- **Historial** con fondo negro puro y encabezados de estadísticas como tarjetas de app.
- **Sin saltos de tamaño** al cambiar de pestaña (espacio del scrollbar reservado siempre).

## Novedades en v2.2.97

- **Botón Transmisión en el rail**: acceso directo al panel de configuración desde cualquier pantalla, con **luz verde** cuando la transmisión está conectada y emitiendo, y **roja** cuando no.
- **Conexión P2P sin resaltado falso**: el botón del transporte ya no aparece «seleccionado» cuando no hay conexión; el color refleja solo el estado real (conectado, conectando, error).

## Novedades en v2.2.96

- **Modo explorar**: mueve libremente las piezas de **ambos lados** respetando el turno y la legalidad, como análisis, sin tocar la partida real. «Continuar» vuelve a la partida y «Reiniciar» vuelve a la posición desde la que entraste. Si el adversario mueve mientras exploras, **no se cancela**: solo se avisa.
- **«No guardar» más limpio**: ya no muestra el campo de comentario y añade un **switch para arrepentirse** y guardar la partida después.
- **Marcas de premove limpias**: al iniciar o terminar una partida se borran las casillas rojas que pudieran quedar de una partida anterior.
- **Selector de color con más contraste**: el fondo de los botones Blancas/Negras se distingue del negro de la pantalla y de la pieza blanca.

## Novedades en v2.2.95

- **Full Premove**: la pieza se mueve de verdad mientras esperas tu turno y puedes **encadenar** jugadas con la misma pieza (comer y volver a moverla). Permite **encimar** piezas sobre las tuyas: si el rival come la pieza de abajo, la de arriba come de vuelta. La cadena sigue hasta que te coman, haya jaque o canceles con un clic fuera del tablero.
- **Modos de premove simplificados**: quedan **GM-200** (marcas rojas) y **Full Premove** (predeterminado). Se eliminaron «Atenuado» y «GM-2000».
- **Cancelar premove limpio**: al cancelar desaparecen la cola, las marcas y la selección; el tablero sigue normal.
- **Panel de transmisión sin duplicados**: ya no se muestra dentro de la pantalla de Conexión; se abre solo desde su botón, con estado de conexión y «Guardar y continuar».
- **Pantalla de Conexión**: los botones «Crear sala» / «Unirme con código» son más grandes y el panel de transmisión ya no los aplasta.

## Novedades en v2.2.94

- **Selector de color con piezas reales**: los botones Blancas/Negras muestran el rey del set de piezas elegido, no glifos ASCII.
- **Modo progresivo a la derecha y funcional**: el panel se alinea a la derecha del encabezado y la racha cuenta al terminar la partida, aunque no la guardes.
- **Resaltado del último movimiento**: se pinta siempre (con respaldo del último movimiento) y eliges su color (amarillo por defecto, rojo, verde, aqua, azul o violeta).
- **Tema Oscuro por defecto** y nuevos temas **GM-3000** (verde, azul, madera y noche).
- **Barra de acciones sin scrollbar**: los botones de la partida se reacomodan en varias filas.
- **Selector de motor corregido**: los tres botones caben en su cuadro.
- **Valores por defecto coherentes**: velocidad de la IA «Normal» y reloj 10+0.
- **Ajustes**: firma s4møth, avatar de «Acerca de» solo redondo (sin marco) y fondos ultra negros (#000000) en «Acerca de» y Perfil.
- **Transmisión rediseñada**: al pulsar «Configurar transmisión» se abre solo este panel, con iconos SVG profesionales (sin emojis ni neón), estado de conexión visible («Conectado»), y «Guardar y continuar» vuelve a la configuración de la partida.

## Novedades en v2.2.93

- **Selector de motor de IA**: en Ajustes eliges **Stockfish local** (≈400–2100 Elo real), **Lichess Cloud** (Stockfish de servidor, ≈3000+) o **Automático** (cloud si responde; si no, local). Profundidad de la nube configurable (8/12/18/22).
- **La IA ya no se congela**: cola de peticiones con IDs, timeout por jugada, reinicio del worker tras error y reprogramación si la posición cambió mientras pensaba. Si el motor no responde, juega una jugada legal en vez de bloquear la partida.
- **Panel de análisis en partida**: Evaluación (cp o mate y mejor jugada), Apertura (nombre ECO y jugadas de bases de datos reales de maestros) y Finales (tablebase hasta 7 piezas). Fuente visible: local o Lichess cloud.
- **Aperturas reales**: se consultan en `explorer.lichess.ovh/masters` (partidas de maestros), nunca posiciones inventadas.
- **Relojes distinguibles**: los 4 estilos (clásico, relleno, minimal y panel) comparten el esquema verde pero cada uno tiene su forma propia, en el tablero y en la vista previa.
- **Captura al paso**: al ejecutarse aparece una franja diminuta con "Captura al paso · Blancas e4×d5".
- **Premove siempre disponible**: ya no se cancela en jaque; se valida al ejecutarse y se muestra un indicador "Premove: N".
- **Modo progresivo visual**: 6 casillas que se consumen con cada victoria, nivel actual y victorias que faltan para subir.
- **Devs sale del rail**: ahora se abre desde Ajustes («Herramientas de desarrollador»).
- **Perfil sobrio**: avatar redondo sin animación, marco clásico tenue, tipografía serif en el nombre y acentos dorados apagados (sin neones).
- **Barra de ventana en Electron**: negra con botones verdes, integrada con el tema.
- **Sonidos reparados**: pool persistente de audio y desbloqueo con el primer gesto; volumen y paquete se aplican al instante.
- **Visor de transmisión (espectador)**: rutas corregidas, nuestras piezas de ajedrez, logo de la app y tema oscuro de B-Chess; muestra nombres, relojes e historial.
- **Pantalla de conexión con más aire**: separadores y botones principales más grandes.
- **UI con look de app nativa (estilo Rust)**: modal de fin de partida y botones sólidos sin transparencias, esquinas suaves, sin gradientes "web".
- **Indicador de resultado en los relojes**: al terminar la partida se muestra "Victoria" / "Derrota" / "Tablas" bajo cada reloj.
- **Pantalla completa + Tablero completo**: el rail se oculta solo con la combinación de ambos modos (antes tapaba reloj y perfiles); en "Tablero completo" se puede salir con el botón X.
- **Historial**: vista compacta con nombres completos; badges de victoria/derrota en verde/rojo intensos; pie de tarjeta con colores por resultado.
- **Ajustes**: sección Devs con pestaña propia, tarjeta de seguridad más compacta y tarjeta de Mantenimiento (limpiar caché, exportar datos, restablecer preferencias).
- **Deshacer jugada vs IA** (opcional, desactivado por defecto; se activa en Ajustes): botón que revierte tu última jugada y la respuesta de la IA.
- **Optimizado para CPUs modestas** (Atom o 2 núcleos): menos efectos visuales, Hash reducido y profundidad acotada del motor para mantener fluidez.
- **En passant** compatible en capturas al paso (FEN con campo ep respetado), con aviso en franja al ejecutarse.


## Características

| Área | Característica | Estado |
|------|----------------|--------|
| **Juego** | vs IA (Stockfish local) | ✅ |
| | IA en la nube (Lichess Cloud, ≈3000+) | ✅ |
| | Selector de motor: local / cloud / automático | ✅ |
| | Dificultad 1–10 (fuerza real, sin topes falsos) | ✅ |
| | Modo progresivo (6 victorias suben nivel) con casillas | ✅ |
| | Deshacer jugada (opcional, vs IA) | ✅ |
| | Premove ilimitado (también en jaque, se cancela con clic fuera) | ✅ |
| | Captura al paso con aviso en franja | ✅ |
| **Multijugador** | P2P por Internet (WebRTC, código de 6) | ✅ |
| | LAN por TCP (solo .exe) | ✅ |
| | Torneos por rondas | ✅ |
| **Transmisión** | Emitir partida (protocolo B3) | ✅ |
| | Ver transmisión (espectador) | ✅ |
| | Historial de jugadas en el panel | ✅ |
| | Visor con nuestras piezas y análisis SF | ✅ |
| | Compatible ScreenCutRelay (OCR) | ✅ |
| **Análisis** | Evaluación Stockfish local | ✅ |
| | Evaluación Lichess Cloud | ✅ |
| | Aperturas desde base de datos real de maestros | ✅ |
| | Tablebase en finales ≤7 piezas | ✅ |
| | Panel solo al terminar la partida | ✅ |
| | Menú de análisis en el modal final | ✅ |
| **Perfil** | ELO Glicko-2 | ✅ |
| | Historial con vistas e importación (tiempos y color propio) | ✅ |
| | Favoritos con nota | ✅ |
| | Gráficos de estadísticas | ✅ |
| **Interfaz** | 22 temas de tablero (incluye papel, GM-3000 y clásicos) | ✅ |
| | 16 set de piezas | ✅ |
| | 4 estilos de reloj | ✅ |
| | Sonidos GM / Clásico | ✅ |
| | Optimización para CPU modestas (Atom) | ✅ |

## 📸 Capturas de la app

A continuación, las pantallas más importantes y qué puedes hacer en cada una.

### 1. Inicio — acceso rápido

![Inicio de B-Chess](docs/screenshots/01-inicio.png)

Pantalla de bienvenida con el logo sin fondo ni rotación, acceso directo a **Jugar vs IA** (Stockfish) y **Jugar en línea** (P2P). Abajo, los chips informativos y el estado de conexión con la versión instalada.

### 2. Configurar partida vs IA — modo progresivo

![Configuración vs IA](docs/screenshots/02-setup-ia.png)

Elige color, reloj, dificultad (niveles 1–10) y velocidad de la IA. Arriba, el panel del **modo progresivo**: 6 casillas que se consumen por victoria; al completarlas subes un peldaño y empiezan de nuevo. La racha se muestra en vivo bajo el control de dificultad.

### 3. Perfil — estadísticas y progreso

![Perfil del jugador](docs/screenshots/03-perfil.png)

Avatar redondo sin animación, @handle, badge **PROGRESIVO**, ELO B-Chess (Glicko-2) y tus partidas en vistas **Tarjetas / Compacta / Lista**. Incluye importación de historial, favoritos y estadísticas gráficas.

### 4. Ajustes — tablero y relojes

![Ajustes generales](docs/screenshots/04-ajustes.png)

Vista previa en vivo del tablero (22 temas y 16 sets de piezas), sonido, premove, coordenadas, estilo de reloj (clásico, relleno, minimal y panel), movimientos legales, indicación de jaque, deshacer, autoguardado de PGN y privacidad P2P. La pestaña **Devs** añade update, diagnóstico, mantenimiento, seguridad y notas de versión.

### 5. Historial — importar partidas

![Historial de partidas](docs/screenshots/05-historial.png)

Guarda cada partida con PGN, miniaturas, tiempos y anotaciones. Filtros **Todas / vs IA / En línea**. El botón **Importar historial** abre un selector: todas, solo del torneo, marcadas con casillas o solo vs IA.

### 6. Conexión y transmisión en vivo

![Conexión y transmisión en vivo](docs/screenshots/06-conexion-transmision.png)

Elige **P2P** (Internet, código de 6 caracteres) o **LAN** (IP:puerto, solo .exe). El panel **Transmisión en vivo** emite tu partida por WebSocket independiente (Relay `ws://127.0.0.1:5892`), con código, contraseña opcional, historial de jugadas, visor de espectador y compatibilidad con **ScreenCutRelay**.

### 7. Partida — tablero y relojes

![Partida vs Stockfish](docs/screenshots/07-partida.png)

Tablero con perspectiva cuadrada, relojes que descuentan en tiempo real, lista de movimientos en SAN, panel de análisis (solo al terminar), controles de **Tablas / Deshacer / Rendirse / Nueva**, pantalla completa y panel de movimientos colapsable.

## PRUÉBALO AHORA EN EL NAVEGADOR (versión web)

<a href="https://elalchico.github.io/B-Chess-Desktop/"><img src="https://img.shields.io/badge/PRU%C3%89BALO%20AHORA%20EN%20EL%20NAVEGADOR-WEB%20P2P-1f6feb?style=for-the-badge&logo=githubpages&logoColor=white&labelColor=1552c9" alt="Pruébalo ahora en el navegador" /></a>

**[PRUÉBALO AHORA EN EL NAVEGADOR — B-CHESS DESKTOP WEB](https://elalchico.github.io/B-Chess-Desktop/)**

La versión web (GitHub Pages/PWA) se actualiza sola con cada push a este repositorio. Funciona en Chrome y Edge, se instala como app propia y guarda el historial en el navegador (localStorage).

> **Qué funciona en el navegador:** **P2P (Internet)** — salas de 6 caracteres por WebRTC, compatible PC↔PC y PC↔APK. **LAN (IP:puerto) NO funciona en el navegador** (los navegadores no exponen sockets TCP crudos; en la web el botón aparece como «Solo en .exe») y **Bluetooth no existe en la web** (el APK sí lo tiene). Para jugar en red local usa la [descarga de escritorio (.exe)](#descarga) de arriba o el [APK de Android](https://github.com/ElalChico/B-Chess) para Bluetooth.

## Qué es

B-Chess es una aplicación para jugar ajedrez principalmente **por P2P (Internet) y LAN (red local)**. También puedes practicar contra la IA (Stockfish) como opción secundaria.

- **En línea P2P** — salas de 6 caracteres, conexión directa dispositivo↔dispositivo vía WebRTC, compatible con el APK móvil (mismo protocolo `v:2`). **Funciona también en la versión web**.
- **LAN / Red local** — juega PC↔PC y PC↔APK por **TCP directo** (puerto 5891), sin Internet. El anfitrión ve su IP local con un toque; el invitado solo introduce `IP:puerto`. **Solo en la app de escritorio (.exe), no en la versión web.**
- **VS IA** — motor **Stockfish** adaptado con fuerza ajustable (~400–3190 Elo, 10 niveles). Opción secundaria para practicar.
- **Torneos** — partidas individuales o por rondas con colores alternados y marcador.
- **Historial local** — PGN + miniaturas + estadísticas gráficas (resumen, flujo, aperturas, progreso, resultados por color) con gráficos grandes en tarjetas iguales.
- **Premove** — encadena jugadas por adelantado como en Lichess. **Ilimitado** (sin límite de 4-5 jugadas), se cancela al hacer clic fuera del tablero y se cancela automáticamente si el rival te deja en jaque. **Full Premove** mueve la pieza de verdad, permite comer y volver a mover la misma pieza y encimar sobre piezas propias; **GM-200** es el modo clásico con marcas rojas.
- **Relojes** con autoridad del anfitrión y sincronización por red.
- **Privacidad en línea** — eliges qué compartes con el rival: foto, identidad (@handle/nombre), estadísticas G/E/P e historial de partidas. Todo viene activado por defecto.
- **Tu app, siempre al día** — tus partidas, ajustes y perfil se conservan entre versiones.
- **Icono Stockfish** propio como avatar del rival vs IA; fotos y usernames en tablero y fin de partida.
- **Historial** con vistas Tarjetas / Compacta / Lista.
- **Importar historial** desde B-Chess Desktop / APK / PWA, **GM-3000** y **GM-2000** (JSON o PGN, con archivo, pegado o nuestro formato) y **duplicados detectados**.
- **Favoritos con nota** — marca partidas con alfiner y añade una nota propia desde un modal.
- **Conexión P2P con gato vectorial** — animación SVG fluida (respira, parpadea, cola móvil), sin píxeles ni fondo, en verde/ámbar/rojo según el estado. GIF del gatito Wi-Fi en conexión exitosa y gato con cable roto en conexión perdida (fondo negro).
- **Panel de movimientos colapsable** para dar todo el ancho al tablero.
- **Pantalla completa / Tablero completo**: el tablero mantiene siempre la perspectiva cuadrada (lado menor del contenedor), sin deformarse.
- **Perfil HUD** — rediseño serio tipo juego: avatar octogonal, estadísticas estilo HUD.
- **Botón "Configurar IA"** — engranaje compacto que no tapa los otros botones del panel.
- **Reproducción automática**: el botón play se convierte en pausa al reproducir.
- **Estilo de reloj**: nuevo modo "Relleno" en ajustes — el reloj se pinta de verde en tu turno y rojo al agotarse el tiempo, con letras negras (modo "Borde" clásico disponible).
- **Al finalizar la partida**, desaparecen los botones "Tablas" y "Rendirse" (no aplican al revisar historial).
- **Revisión de partidas**: mantén pulsado "Siguiente" para avanzar el historial más rápido; al salir de la revisión vuelves a la pestaña del perfil que estabas viendo.
- **ELO B-Chess (Glicko-2) real en Perfil** — rating inicial 1200, sube/baja con partidas vs IA y P2P, no se pierde al cambiar nombre (id estable `local_player` + migración automática).
- **Top-bar 41px fijo** en todas las pantallas; en Inicio muestra avatar compacto 34px + username con fuente gaming (Orbitron) y glow neón.
- **Crear sala con QR** — nuevo botón que muestra QR 280px en pantalla de espera; el rival escanea y **se conecta automáticamente** (sin escribir código).
- **Código automático deshabilitado** — en "Crear sala", el switch "Código automático" deshabilita el input (placeholder: "Código se genera al crear la sala").
- **Conexión: fondo negro total** — todos los estados (éxito, fallo, conectando) usan `#000` puro, inmersión total.
- **Estados de conexión app-style** — indicador circular pulsante (rojo/verde/ámbar) + sombras coloreadas + transiciones suaves.
- **QR solo en modo "Crear sala con QR"** — antes no aparece nada; evita que el invitado escanee sala inexistente.

## 📡 Transmisión en directo y espectador (B3)

> La partida en curso se puede **emitir** y, a la vez, B-Chess Desktop puede **ver** la
> partida que emita otra app (APK, otro PC o **ScreenCutRelay**). El canal de
> transmisión es **independiente**: no interfiere con el juego, el reloj ni el motor.

- **Protocolo B3** — un JSON por línea con discriminador `type` (`start`, `move`, `clock`, `snapshot`, `end`, `join`, `joinAck`, `leave`, `status`, `ping`, `pong`, `error`). Endpoint: `/broadcast/{código}?role=broadcaster|spectator`.
- **Relay incluido** — arranca solo con la app de escritorio (puerto **5892**, escuchando en `0.0.0.0`) o por separado con `node relay-server.js --port 5892 --host 0.0.0.0`. Sin dependencias: el WebSocket (RFC 6455) está implementado a mano.
- **Emitir** — panel 📡 → *Iniciar transmisión*. Aparece la insignia **EN VIVO · N espectadores**.
- **Ver** — botón *Ver transmisión* (visor web incrustado, tablero y relojes en solo lectura) o `http://<IP-del-relay>:5892/spectator?stream=<CÓDIGO>` en cualquier navegador (acepta `&password=` y `&token=`).
- **ScreenCutRelay** — botón *Ver ScreenCutRelay* (su web) y *Tablero ScreenCutRelay* (nuestro visor reconstruyendo el tablero a partir del PGN que ScreenCutRelay reconoce por OCR).
- **Compatibilidad** — `APK ↔ APK` · `APK → Web` · `APK → EXE` · `EXE ↔ EXE` · `EXE → APK` · `EXE → Web` · `ScreenCutRelay → APK/EXE/Web`.

> ℹ️ Si el emisor solo envía las jugadas en **SAN** (notación algebraica, como hace
> ScreenCutRelay), el visor reconstruye el tablero reproduciendo esa lista sobre la
> posición inicial.

## Instalación

### Opción A — Instalador nativo para Windows (recomendada)

1. Descarga el instalador con el botón de arriba o desde **[Releases · B-Chess Desktop](https://github.com/ElalChico/B-Chess-Desktop/releases/latest)**.
2. Ejecuta `B-Chess-Desktop-Setup.exe`. Se crea en el menú Inicio con su icono.
3. **Actualizaciones automáticas:** al instalarse, la app comprueba automáticamente los releases de este repo; cuando se publica una versión nueva, la app la descarga e instala **sin desinstalar** — tu historial, avatar y ajustes se conservan. Las actualizaciones usan un `blockmap` (descarga solo lo que cambia).

> **Nota:** para partidas por LAN / PC↔APK debes usar la Opción A (la PWA en el navegador no tiene acceso a sockets TCP). **Bluetooth no está disponible en escritorio ni en la web** — el APK de Android sí incluye Bluetooth (SPP clásico). Para Bluetooth, usa el [APK de Android](https://github.com/ElalChico/B-Chess).

### Opción B — PWA en el navegador

1. Abre **https://elalchico.github.io/B-Chess-Desktop/** en Chrome o Edge.
2. Pulsa el icono **Instalar B-Chess Desktop** en la barra.
3. Se instala como una app propia y se actualiza sola al abrirla (service worker).

> **Qué funciona en la versión web (Opción B):** **solo P2P (Internet)**. Los navegadores no pueden abrir sockets TCP crudos, así que **LAN está deshabilitada** en la versión web (el botón aparece atenuado como «Solo en .exe»). Bluetooth no existe. **Si quieres jugar en red local, usa la [Opción A — instalador .exe](https://github.com/ElalChico/B-Chess-Desktop/releases/latest).**

## Desarrollo

```bash
python -m http.server 8090   # abre http://127.0.0.1:8090/
npm install
npm start                    # abre la app Electron de escritorio
npm run build                # genera dist/B-Chess-Desktop-Setup.exe
npm run release              # build + publica release en GitHub (requiere GH_TOKEN)
```

## Conexión: modos disponibles

| Modo | Web (GitHub Pages) | .exe (Electron) | APK (Android) | Descripción |
|------|--------------------|-----------------|-------------|-------------|
| **P2P (Internet)** | ✅ Funciona | ✅ Funciona | ✅ Funciona | Código de 6 caracteres, WebRTC + Firebase signaling. Compatible PC↔PC y PC↔APK. |
| **LAN (IP Local)** | ❌ Deshabilitada | ✅ Funciona | ✅ Funciona | TCP directo puerto 5891. Compatible PC↔PC y PC↔APK. Requiere red local. |
| **Bluetooth** | ❌ No existe | ❌ No existe | ✅ Sí (SPP clásico) | Web Bluetooth API solo soporta BLE (no SPP clásico). |

> El .exe conserva LAN; la versión web (GitHub Pages/PWA) solo ofrece P2P. LAN en la web está **deshabilitada a propósito** (los navegadores no exponen sockets TCP).

## Licencia

MIT — Hecho por Elal Chico.
