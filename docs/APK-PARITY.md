# Guía de paridad: portar las novedades de v2.2.93 a la APK Android

> Instrucciones para aplicar en el repo del APK (`ElalChico/B-Chess`, Kotlin/Android)
> las mismas mejoras hechas en B-Chess Desktop. Están ordenadas por impacto.
> Cada bloque indica **qué cambió**, **por qué** y **qué verificar**.

## 0. Info crucial antes de empezar

- **El motor "lite" no es 3190 Elo.** `stockfish-19-lite-single` tops out around
  1800–2100 real Elo on domestic hardware. UI labels must be honest; for 3000+
  use a full Stockfish or the Lichess Cloud evaluation.
- **Endpoints públicos de Lichess que SÍ funcionan** (sin cuenta ni token):
  - Evaluación: `GET https://lichess.org/api/cloud-eval?fen=<FEN>` → `pvs[0].moves` (el primer UCI es la mejor jugada), `pvs[0].cp`, `pvs[0].mate`, `depth`.
  - Aperturas (partidas reales de maestros): `GET https://explorer.lichess.ovh/masters?fen=<FEN>` → `opening {eco,name}`, `moves[]`, `topGames[]`.
  - Tablebase (≤7 piezas): `GET https://tablebase.lichess.ovh/standard?fen=<FEN>`.
  - Los antiguos `/api/engine-eval` y `/api/opening` **no existen** (404) — no usarlos.
- **Regla de oro del reloj**: descontar el tiempo REAL transcurrido por tick
  (`Date.now()` delta), nunca una cantidad fija por tick.
- **En pacientes de Atom / CPUs de 2 núcleos**: limitar hash del motor (24 MB),
  profundidad máxima (14) y animaciones. En Android, usar el mismo enfoque con
  `Runtime.availableProcessors()`.

---

## 1. Motor de IA estable (sin congelamientos)

**Problema**: el movimiento se calculaba, se programaba con un `delay` y al
aplicarlo el tablero había cambiado → `move()` devolvía null y no se
reprogramaba la IA. La partida se quedaba "pensando" para siempre.

**Cambios**:
1. Al pedir el movimiento, guardar el `FEN` de la posición.
2. Antes de aplicar el movimiento, verificar `tablero.fen() == fenGuardado` y
   que siga siendo el turno de la IA. Si no, **reprogramar** (hasta 3 reintentos).
3. Si aun así no hay movimiento válido, jugar una jugada legal aleatoria
   (nunca dejar la partida bloqueada).
4. Al terminar/reiniciar partida, invalidar la respuesta pendiente con un token
   incremental (`requestToken++`).
5. Cola del motor con **IDs correlativos**: descartar respuestas obsoletas,
   timeout por petición y **reiniciar el Worker** tras un timeout/error.

**Verificar**: jugar 10+ movimientos seguidos con dificultad alta; la IA debe
responder siempre y no quedarse "pensando".

## 2. Fuerza real en dificultad alta

**Problema**: en niveles 8-10 se enviaba `UCI_LimitStrength true` + `UCI_Elo 2600`
al lite, que no llega a esa fuerza — el usuario ganaba fácil en "máxima".

**Cambio**: niveles 8-10 SIN `UCI_LimitStrength` (fuerza completa del motor),
`Skill Level 20` y tiempo de búsqueda real escalado:
- diff 8 ≈ 8 s · diff 9 ≈ 18 s · diff 10 ≈ 35 s (solo `movetime`, sin límite de profundidad).
- En Desktop, niveles 9-10 intentan primero Lichess Cloud y caen al local si no hay datos.

**Verificar**: nivel 10 debe ser notablemente más difícil que antes.

## 3. Selector de motor y análisis

- Añadir preferencia `engineSource`: `local` / `cloud` / `auto` y `engineDepth` (8/12/18/22).
- En Ajustes mostrar el aviso honesto: lite ≈400–2100; cloud ≈3000+.
- Panel de análisis en partida con 3 pestañas:
  - **Evaluación**: cp/mate con color (verde ventaja, rojo desventaja) y mejor jugada.
  - **Apertura**: nombre ECO + jugadas de la base de maestros (solo datos reales).
  - **Finales**: tablebase solo si hay ≤7 piezas.
- El panel debe estar **oculto mientras se juega** y aparecer **al terminar** o en revisión.
- En el modal de fin de partida, añadir un menú expansible con:
  "Evaluación y mejor jugada", "Aperturas jugadas", "Descargar PGN", "Copiar PGN".

## 4. Reloj

**Bug**: el tick descontaba 100 ms fijos aunque el intervalo fuera 1000 ms
(el reloj corría 10× rápido/lento según el caso).

**Cambio**:
```kotlin
val now = System.currentTimeMillis()
val delta = if (lastTick > 0) min(2000L, now - lastTick) else intervalMs
lastTick = now
clocks[side] = max(0L, clocks[side] - delta)
```
- Reiniciar `lastTick` al empezar el reloj y después de cada jugada.
- Al mover, forzar intervalo de 100 ms para que el descuento empiece al instante.

## 5. Premove

- Permitir premove **incluso en jaque** (se valida al ejecutarse).
- Los premoves ya no se cancelan al entrar en jaque.
- **Cancelar toda la cola** al hacer clic fuera del tablero (con aviso).
- Mostrar indicador `Premove: N` cuando hay premoves pendientes.

## 6. Captura al paso

- Asegurar que el FEN conserva el campo `ep` (chess.js/engine lo respetan).
- Al ejecutarse, mostrar una franja diminuta sobre el tablero:
  `Captura al paso · Blancas E4×D5` (desaparece a los ~3 s).
- Verificar: `1.e4 a6 2.e5 d5 3.exd6` debe capturar el peón de d5.

## 7. Modo progresivo visual

- Mostrar `Nivel N` y 6 casillas: las ganadas se rellenan (`filled`).
- Al llegar a 6 se sube de nivel y las casillas se reinician.
- Texto "Faltan N victorias" / "Nivel máximo".

## 8. Sonidos

- Mantener un pool persistente de `MediaPlayer`/`SoundPool` por sonido: crear un
  reproductor nuevo en cada jugada puede ser recolectado antes de sonar.
- Desbloquear el audio con el primer toque del usuario.
- Reiniciar el clip a `0` antes de reproducir (evita solapamientos).
- Aplicar volumen y paquete (GM / clásico) al instante.

## 9. Estilos

- **Relojes**: los 4 estilos comparten el esquema verde pero deben ser
  distinguibles: clásico (borde), relleno (sólido), minimal (línea inferior),
  panel (marco cuadrado).
- **Perfil**: moderno sobrio, sin neones ni brillo, avatar redondo **sin animación**,
  nombre en serif clásico, acentos dorados apagados.
- **Ajustes**: fondo negro puro `#000`.
- **Barra de la ventana (Desktop)**: negra con botones verdes. En Android no aplica;
  en su lugar, usar `WindowInsetsController` con iconos claros sobre fondo oscuro.
- **Rail**: quitar Devs del rail; se accede desde Ajustes → "Herramientas de desarrollador".
- **Fullscreen + tablero completo**: ocultar la barra lateral solo en esa combinación
  (ojo con la especificidad CSS/Compose: la regla con `:has()`/ID gana a la de clases).

## 10. Temas de tablero

18 temas solo de colores (sin imágenes pesadas): Lichess, Madera, Azul, Verde,
Rojo, Oscuro, **Papel, Pergamino, Tinta** (con textura CSS sutil), Mármol,
Torneo, Café, Pizarra, Coral, Menta, Real, Arena, Cielo.

En Android, representar la textura "papel" con un `drawable` vectorial mínimo
o un tinte translúcido repetido (no usar bitmaps grandes).

## 11. Historial e importación

- Al importar un PGN:
  - Extraer el comentario `{ … }` final como anotación.
  - Leer `[TimeControl "300+0"]` para tiempos iniciales e incremento.
  - Deducir el color local comparando `White`/`Black` con el nombre o `@handle`.
  - Mostrar los tiempos por jugada si existen (`[%clk]`).
- En el modal de partida guardada: tu jugada primero si jugaste con negras,
  botón "Analizar con Stockfish", nota del comentario visible.
- El comentario debe guardarse **dentro del PGN** (`{ comentario }`) para que
  viaje al exportarlo y volver a cargarlo en otra PC.

## 12. Transmisión (B3)

- Botón único "Configurar transmisión" en la configuración de la partida que
  abre el panel completo.
- El panel muestra: estado de conexión (verde = EN VIVO), código, contraseña,
  enlace del espectador e **historial de jugadas** transmitidas.
- Opción en Ajustes: "Guardar PGN de transmisión automáticamente" (`&autosave=1`).
- Visor espectador: nuestras piezas, nombres de jugadores, relojes, historial,
  PGN descargable y análisis con Stockfish.

---

## Checklist de verificación sugerido

- [ ] IA responde en 10 movimientos seguidos sin congelarse
- [ ] Nivel 10 claramente más difícil
- [ ] Reloj descuenta en tiempo real (comparar con cronómetro)
- [ ] Premove en jaque funciona y se cancela con clic fuera
- [ ] Captura al paso avisa en franja
- [ ] Casillas de progreso se llenan y reinician
- [ ] Sonidos suenan en ambos paquetes
- [ ] Importar PGN conserva tiempos, color y comentario
- [ ] Panel de análisis oculto en juego y visible al terminar
- [ ] `verify:encoding` equivalente sin caracteres corruptos

---

## 13. Ronda v2.2.94 (novedades nuevas)

Estas son las implementaciones NUEVAS de esta ronda, con lo que hay que hacer
en el APK para mantener la paridad. Están ordenadas por importancia.


1) PIEZAS REALES EN EL SELECTOR DE COLOR
   - En la configuración de partida, los botones "Blancas" y "Negras" ya no
     muestran glifos ASCII (♔/♚): muestran la imagen del rey del set de piezas
     elegido (blanco para Blancas, negro para Negras).
   - En Android: usar el drawable del set activo (rey blanco / rey negro),
     tamaño ~26 dp, sin texto Unicode.
   - Verificar: cambiar de set de piezas y comprobar que el icono del selector
     cambia también.

2) MODO PROGRESIVO
   - El panel se movió a la DERECHA del encabezado de configuración (alineado
     al borde derecho) y ahora es una tarjeta clicable (z-index correcto).
   - La racha ahora se cuenta al TERMINAR la partida, no al guardarla:
     antes solo se actualizaba si el usuario elegía "Guardar partida".
   - Al activar el toggle NO se reinicia la racha.
   - 6 victorias seguidas => sube 1 nivel (máx. 10) y la racha vuelve a 0.
   - En Android: mover el bloque de progreso al final de la fila del hero
     (marginStart = auto / layout_gravity="end"), y actualizar la racha en
     onGameEnd (no en el guardado del historial).

3) RESALTADO DEL ÚLTIMO MOVIMIENTO
   - Corrección: si el historial no da la última jugada (p. ej. tras reanudar),
     se usa la jugada guardada en memoria, así SIEMPRE se resalta.
   - Nueva paleta de color en Ajustes: Amarillo (por defecto), Rojo claro,
     Verde claro, Aqua claro, Azul claro y Violeta claro.
   - En Android: un enum de color de resaltado persistido en preferencias y
     aplicado a las casillas origen/destino; fallback con la última jugada
     registrada en la partida.

4) TEMA OSCURO POR DEFECTO + TEMAS GM-3000
   - El tema "Oscuro" es el predeterminado (antes Lichess).
   - Nuevos temas GM-3000: GM-3000 (verde torneo), Azul, Madera y Noche.
   - En Android: mismas parejas de colores en el catálogo de temas y migración
     de la preferencia si el valor guardado era el default viejo.

5) BARRA DE ACCIONES DE LA PARTIDA SIN SCROLLBAR
   - La fila "Tablas / Deshacer / Rendirse / Nueva / Pantalla completa /
     Tablero completo" ahora se reacomoda en varias líneas (flex-wrap) y no
     muestra barra de desplazamiento horizontal.
   - En Android: usar un ChipGroup/FlowLayout con wrap en vez de un scroll
     horizontal forzado.

6) SELECTOR DE MOTOR DE IA SIN DESBORDES
   - Los botones "Stockfish local / Lichess Cloud / Automático" caben dentro
     de su cuadro (grid de 3 columnas iguales, texto que envuelve).
   - En Android: 3 botones de peso igual en una fila con texto multilínea y
     sin min-width rígido.

7) VALORES POR DEFECTO COHERENTES
   - Velocidad de la IA: "Normal" por defecto (antes "Rápida").
   - Reloj vs IA: 10+0 por defecto (antes 5+0).
   - En Android: cambiar los defaults y migrar solo si el usuario seguía con
     el valor antiguo por defecto.

8) AJUSTES: FIRMA Y "ACERCA DE"
   - Firma del desarrollador en la tarjeta Acerca de:
     "$ firma s4møth_" con cursor parpadeante (monoespaciada, sin neón).
   - En Android: TextView monoespaciado con la firma y, si se quiere, un
     cursor "animado" simple.

9) AVATAR DEL DESARROLLADOR
   - En la pantalla "Acerca del desarrollador" se quitó el marco de cuadro:
     queda SOLO el círculo de la foto (sin borde ni anillo).
   - En Android: ShapeableImageView circular, sin stroke.

10) FONDOS ULTRA NEGROS
   - La tarjeta "Acerca de" y la tarjeta de Perfil usan #000000 puro.
   - En Android: color de fondo #000000 en ambas tarjetas.

11) PANEL DE TRANSMISIÓN REDISEÑADO
   - Al pulsar "Configurar transmisión" se abre SOLO el panel de transmisión
     (overlay a pantalla completa), sin navegar a otra pantalla.
   - Estado de conexión visible con píldora: Desconectado / Conectando /
     Conectado / Error (verde cuando está EN VIVO).
   - Botón "Guardar y continuar": cierra el panel y vuelve a configurar el
     resto de la partida. El botón de setup indica "Transmisión conectada"
     cuando ya está en vivo.
   - Estilo profesional: iconos SVG de línea (torre de emisión, enlace,
     candado, usuario, monitor, ojo, copiar, rejilla...), SIN emojis, sin
     brillos ni neón. Fondo negro, bordes finos, acento dorado.
   - En Android: un DialogFragment/BottomSheet a pantalla completa con el
     mismo panel, iconos vectoriales propios (Material Symbols outline),
     chips de estado y el botón Guardar y continuar al pie.

CHECKLIST DE VERIFICACIÓN EN EL APK
- [ ] Selector Blancas/Negras con imágenes reales del set activo
- [ ] Modo progresivo alineado a la derecha y cuenta al terminar la partida
- [ ] Resaltado de último movimiento siempre visible y con color elegible
- [ ] Tema Oscuro por defecto y temas GM-3000 disponibles
- [ ] Barra de acciones sin scrollbar horizontal
- [ ] Selector de motor sin desbordarse
- [ ] Defaults: IA Normal y reloj 10+0
- [ ] Firma s4møth visible en Ajustes
- [ ] Avatar del desarrollador solo circular
- [ ] Fondos #000000 en Acerca de y Perfil
- [ ] Panel de transmisión exclusivo, con estado Conectado y "Guardar y continuar"

---

## 14. Ronda v2.2.95 (Full Premove y pantalla de Conexión)

### Full Premove (lo más importante)
- **Dos modos**: `GM-200` (marcas rojas clásicas) y `Full Premove` (predeterminado).
  Se eliminan «Atenuado» y «GM-2000».
- **La pieza se mueve de verdad** en la vista mientras esperas tu turno: el clon visual
  aplica tus premoves en orden forzando tu turno entre cada uno.
- **Encadenar**: tras comer, la misma pieza se puede volver a seleccionar (en su casilla
  visual) y seguir premoviendo. Cada premove se ejecuta en un turno tuyo real.
- **Encimar**: si el destino tiene una pieza tuya, la premovida se dibuja encima.
  Si el rival captura la de abajo, tu premove se ejecuta como captura de la pieza rival;
  si no la captura, el premove falla y se limpia la cola.
- **Destinos posibles**: patrón de la pieza ignorando bloqueos (el rival pudo mover),
  incluyendo casillas con pieza propia. La legalidad real se valida al ejecutar.
- **Fin de la cadena**: te comen la pieza, entras en jaque, el premove resulta ilegal
  o cancelas.
- **Cancelar**: clic fuera del tablero limpia cola, selección y marcas; el tablero
  vuelve a la posición normal (sin rojos ni selección).

Pseudocódigo Kotlin sugerido:
```kotlin
data class Premove(val from: Int, val to: Int, val promo: Char? = null)

// Al hacer clic en el tablero cuando toca el rival:
//  - si hay un premove "en construcción", completar destino
//  - si el clic cae en una pieza propia que NO es destino válido, re-seleccionar
//  - si es destino válido (aunque tenga pieza propia), completar (encimar)

// Vista previa: partida sombra
val shadow = game.copy()
shadow.load(flipTurn(game.fen()))       // forzar MI turno
for (pm in premoves) {
    val mv = shadow.move(pm.from, pm.to, pm.promo)
    if (mv != null) shadow.load(flipTurn(shadow.fen()))
    else forcePlace(shadow, pm.from, pm.to) // reemplaza lo que haya en destino
}
```

### Pantalla de Conexión / Transmisión
- El panel de transmisión **ya no vive dentro de la pantalla de Conexión**
  (se veía duplicado y aplastaba los botones). Ahora hay un botón
  «Configurar transmisión» que abre el panel como **overlay a pantalla completa**.
- Al abrir el panel desde Conexión o desde la configuración de partida:
  - Se muestra **solo** el panel (con su encabezado, campos, acciones, estado e historial).
  - La píldora de estado indica **Desconectado / Conectando / Conectado / Error**.
  - «Guardar y continuar» cierra el panel y vuelve a donde estabas.
- Los botones «Crear sala» y «Unirme con código» ahora son más grandes
  (icono 30 dp, título 15 sp, subtítulo 11.5 sp, altura mínima ~128 dp).

Checklist:
- [ ] Premove mueve la pieza realmente y permite encadenar y encimar
- [ ] Dos modos: GM-200 y Full Premove (sin Atenuado ni GM-2000)
- [ ] Cancelar con clic fuera deja el tablero limpio
- [ ] Un solo panel de transmisión (overlay), sin duplicados en Conexión
- [ ] Botones de Conexión ampliados

---

## 15. Ronda v2.2.96 (modo explorar, switch de guardado y limpieza)

### Modo explorar
- Botón **Explorar** en la partida (y en revisión). Al pulsarlo se entra en un
  modo de análisis sobre la posición actual:
  - Se pueden mover las piezas de **AMBOS colores**, respetando el turno y la
    legalidad (una partida sombra independiente).
  - No afecta a la partida real, al motor ni a la red: no se envía nada.
  - Barra sobre el tablero: **Reiniciar** (vuelve a la posición de entrada) y
    **Continuar** (sale y vuelve a la partida).
  - Si el adversario mueve mientras exploras, el modo **NO se cancela**: se
    muestra un aviso "El adversario ya hizo su movimiento".
  - Si la partida termina, también se avisa y la exploración sigue hasta
    pulsar Continuar.
- En Kotlin: guardar `baseFen`, una instancia `Chess` sombra y `lastMove`;
  renderizar el tablero desde la sombra; al entrar/salir restaurar el estado
  normal. La promoción en exploración puede auto-elegir dama.

### Decisión de guardado reversible
- Al pulsar "No guardar esta partida":
  - NO se muestra el campo de comentario (se oculta también su etiqueta).
  - Aparece un **switch "Guardar esta partida"** apagado.
  - Al encenderlo, vuelve el editor con el comentario y el botón de guardar.
- La partida ignorada se conserva en memoria (`revivableGameResult`) hasta
  cerrar el cuadro, para poder arrepentirse.

### Limpieza de marcas de premove
- Al iniciar o terminar partida se eliminan las clases de marca roja del
  tablero, además de limpiar la cola y la selección. Evita que una partida
  nueva empiece con casillas rojas de la anterior (podía pasar si no había
  un repintado después de cancelar).

### Contraste del selector de color
- Fondo de los botones Blancas/Negras con un gris medio (#3f3f44) que contrasta
  con el fondo negro y con la pieza blanca; seleccionado en verde apagado.

Checklist:
- [ ] Explorar permite mover ambos colores con legalidad y no altera la partida
- [ ] Aviso si el adversario mueve sin cancelar la exploración
- [ ] "No guardar" sin campo de comentario y con switch para revertir
- [ ] Sin casillas rojas al empezar una partida nueva
- [ ] Selector de color con fondo contrastado

---

## 16. Ronda v2.2.97 (rail de transmisión y estado del transporte)

### Botón Transmisión en el rail
- Nuevo ítem del rail con icono de emisión que abre el panel de transmisión
  desde cualquier pantalla (configurarlo antes de jugar, revisar el estado, etc.).
- Lleva una luz de estado: **verde** cuando `live == true` (conectado y
  transmitiendo) y **roja** cuando no.
- En el modal "Personalizar barra" aparece como un ítem más.
- En Kotlin: añadir el ítem al `RecyclerView`/rail y un `ImageView`/badge de
  8 dp cuyo tint dependa del estado del BroadcastManager. Migración: si el
  usuario ya tenía una lista guardada sin el ítem, insertarlo una sola vez
  después de "Conexión" (no reinsertarlo si luego lo quita).

### Estado real del transporte (sin resaltado falso)
- El botón P2P/LAN ya NO muestra un borde de "seleccionado" permanente cuando
  no hay conexión. Solo se colorea según el estado real: verde conectado,
  ámbar conectando, rojo error, gris apagado.
- En Kotlin: separar "modo elegido" (qué sección se muestra) de "estado"
  (color del botón); el color solo depende de la conexión.

Checklist:
- [ ] Ítem Transmisión en el rail con luz verde/roja según estado
- [ ] P2P/LAN sin borde de selección falso cuando están desconectados

---

## 17. Ronda v2.2.98 (explorar con arrastre y PGN paralelo, pulido visual)

### Explorar: arrastre y PGN paralelo
- Arrastrar piezas también en exploración (además de tocar/clic):
  en `onDragEnd`, si `exploreActive`, soltar en una casilla legal aplica la jugada.
- Línea de exploración guardada como PGN paralelo:
  `moves: [{san, from, to}]`, `fens: [base...]`, `ply`.
  - Al moverse con `ply < moves.size` se trunca la continuación y se reescribe.
  - El panel de movimientos muestra la línea de exploración; al tocar una
    jugada se salta a ese `fen` y se puede seguir jugando desde ahí.
  - Botón "Copiar PGN" genera un PGN con cabeceras simples.
- La barra de exploración va SOBRE el historial (panel derecho), con fondo
  sólido, no encima del tablero.

### Pulido visual (replicar en Compose)
- Botones sólidos: sin fondos transparentes en acciones, segmentos, chips,
  pestañas y nav.
- Inicio: fondo #000000 con marco blanco (ring interior de 1 dp, sin cambiar
  el tamaño) y ambos botones principales con el mismo estilo.
- Perfil superior: tipografía común (sin mayúsculas ni letter-spacing), avatar
  circular con borde neutro, sin sombras ni glow.
- Acerca de: avatar 200 dp (140 dp en móvil), sin menú contextual ni arrastre
  (no descargable), enlaces con estilo de botón de GitHub, información
  actualizada (motor real + cloud, full premove, explorar, transmisión...).
- Ajustes: la paleta de color del último movimiento va dentro del bloque
  "Último movimiento" con su etiqueta; firma `$ s4møth_` verde sobre negro.
- Selector de color de partida: fondo amarillo (#d9b64a, seleccionado #f0d476)
  con texto oscuro para contrastar con pieza blanca y negra.
- Historial: fondo #000000. Encabezados de gráficas como tarjetas (borde
  izquierdo verde, fondo #0d0e10, título en mayúsculas).
- Acciones de partida con iconos de línea profesionales (Tablas, Deshacer,
  Rendirse, Nueva, Explorar).
- Reservar el espacio del scrollbar en todas las pantallas (scrollbar-gutter)
  para evitar el salto mínimo de tamaño al cambiar de pestaña.

Checklist:
- [ ] Arrastre funciona en exploración
- [ ] PGN paralelo navegable y re-jugable desde cualquier jugada
- [ ] Botones sin transparencias
- [ ] Inicio negro con marco blanco y botones iguales
- [ ] Avatar superior redondo y sin glow
- [ ] Avatar de desarrollador grande y no descargable
- [ ] Paleta del resaltado junto a "Último movimiento"
- [ ] Sin salto de tamaño al cambiar de pestaña

---

## 18. Ronda v2.2.99 (explorar completo y arrastre estable)

### Explorar: reglas completas
- **Nunca comer al rey**: rechazar movimientos cuyo destino tenga un rey
  (`if (dest?.type == 'k') return false`) y filtrar las casillas del rey de los
  destinos legales.
- **Enroque**: se detecta al mover el rey (dos columnas) y también al arrastrar
  la torre a la casilla de enroque (f/d de su fila): se traduce a la jugada del
  rey (e→g / e→c). Si el enroque no es legal, se intenta la jugada normal de
  la torre.
- **Captura al paso**: la partida sombra real de chess.js la resuelve sola al
  seleccionar el peón y su casilla diagonal.

### Full Premove más preciso
- Los destinos ya no marcan la línea entera: **paran en la primera pieza**
  (esa casilla sí es destino: captura o encime). Los peones no atraviesan
  piezas al avanzar.
- **Sin capturar al rey**: la casilla del rey nunca es destino.
- **Enroque**: el rey puede marcar g/c si la torre está en su sitio y no hay
  piezas entre medias (se valida al ejecutar).
- **Captura al paso**: se conserva el campo ep en la posición inicial y al forzar
  una jugada diagonal de peón a casilla vacía se retira el peón capturado.
- Al forzar una jugada, el enroque arrastra la torre.

### Arrastre estable
- Si un `pointermove` llega con `buttons == 0` (se perdió el pointerup), se
  suelta la pieza automáticamente: se elimina el ghost y la clase drag-source.
- Un nuevo arrastre limpia primero el anterior.

### Otros
- **Reloj**: se eliminaron los overrides con `!important` que aplanaban los 4
  estilos; ahora se aplica el estilo elegido en Ajustes.
- **Inicio**: se quitaron los chips inferiores y el indicador de conexión
  (ya existe en el rail).
- **Selector de color**: fondo amarillo ultra oscuro (#221d0d / #3a3012).

Checklist:
- [ ] Explorar: enroque, captura al paso y sin comer al rey
- [ ] Premove: destinos acotados, enroque, ep y sin capturar al rey
- [ ] Arrastre que no se queda pegado al puntero
- [ ] Estilo de reloj aplicado
- [ ] Inicio sin chips ni indicador duplicado

---

## 19. Ronda v2.3.0 (accesos, cuenta regresiva y configuración con partida viva)

### Accesos y botones
- **Tablas** usa el icono de manos saludándose (apretón de manos), no el signo igual.
- **Explorar es un interruptor**: el mismo botón entra y sale; su etiqueta cambia a
  «Salir» mientras exploras. Además de «Continuar» de la barra.
- **Transmisión desde el rail**: abre la pantalla normal `#screen-broadcast` con el
  panel dentro. Desde Conexión se sigue abriendo el overlay (ventana emergente).
  Al salir de la pantalla, el panel vuelve al overlay.
  - En Android: una Activity/Fragment normal desde el ítem del rail; un
    DialogFragment desde Conexión.
- **Selector de color**: piezas de 40 dp y fondo gris azulado sólido (#3c4652,
  seleccionado #4a5a68) con borde dorado.

### Cuenta regresiva y configuración
- **La cuenta regresiva 3-2-1 se aplica a TODAS las partidas, también vs IA**:
  el reloj no corre hasta que termina y el motor no juega hasta entonces.
- **Con una partida viva de fondo**, en la configuración de partida:
  - El botón principal dice «Volver a la partida» (no «Empezar partida»).
  - Aparece «Detener partida» (emergencia): termina la partida en curso sin
    guardarla, limpia reloj/motor/pemoves y permite crear una nueva.
  - En online envía un mensaje END al rival antes de cortar.

Checklist:
- [ ] Icono de tablas con apretón de manos
- [ ] Explorar entra y sale con el mismo botón
- [ ] Transmisión: pantalla normal desde el rail, overlay desde Conexión
- [ ] Piezas del selector de color grandes y con fondo gris azulado
- [ ] Cuenta regresiva antes de la primera jugada (también vs IA)
- [ ] Con partida viva: «Volver a la partida» + «Detener partida»

---

## 20. Ronda v2.3.1 (sonido de error, transporte sólido y panel sin duplicados)

- **Sonido de jugada ilegal**: reproducir el efecto `error` cuando se intenta
  un movimiento inválido: en partida normal (clic o arrastre), en premove y en
  explorar. En Android: `SoundPool.play(errorSoundId)` en el `else` de la
  validación.
- **Transporte P2P/LAN**: sin efecto hover de botón. Fondo sólido y verde
  (#2fd36f) solo cuando el estado es `connected`; el resto del tiempo neutro.
- **Panel de transmisión**: quitar el encabezado interno (icono + título +
  subtítulo) porque se repetía con el de la ventana contenedora. Dejar solo la
  píldora de estado de conexión y las secciones.

Checklist:
- [ ] Suena el error en jugadas ilegales
- [ ] P2P/LAN sólido y verde solo al conectar
- [ ] Panel de transmisión sin título/subtítulo duplicado
