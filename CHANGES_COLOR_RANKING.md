# Cambios: Asignación de color basada en ranking

## Descripción
Implementación de la funcionalidad para asignar el color de la primera partida basándose en el ELO del jugador, y asignar colores aleatoriamente en partidas posteriores.

## Requisitos
1. **Primera partida**: El jugador con más ELO empieza con blancas
2. **Partidas siguientes**: El color se asigna al azar

## Cambios realizados

### 1. Estado global `S` (js/app.js)
- `onlineLastHostColor`: cambiado de `'w'` a `null` para detectar la primera partida
- `remoteRating`: nuevo campo para almacenar el rating del invitado
- `firstGameColor`: nuevo campo para marcar que se asignó el color de la primera partida

### 2. Nueva función `getPlayerRating()` (js/app.js)
```javascript
function getPlayerRating() {
  try {
    var R = window.BCHESS_RATING;
    var P = window.BCHESS_PROFILE;
    if (!R || !P) return 1500;
    var userId = P.getLocalPlayerId();
    if (!userId) return 1500;
    var info = R.getPlayerInfo(userId);
    return info ? info.rating : 1500;
  } catch (e) { return 1500; }
}
```

### 3. Mensaje `HELLO` actualizado (js/app.js)
- El invitado envía su rating al conectarse
- El host recibe el rating en `S.remoteRating`

### 4. Función `sendOnlineStart` modificada (js/app.js)
- Primera partida: compara `localRating` con `remoteRating`
- El jugador con más ELO empieza con blancas
- Si no hay rating disponible, el host empieza con blancas por defecto

### 5. Función `startOnlineRematch` modificada (js/app.js)
- Para torneos: primera partida por rating, siguientes al azar
- Para revanchas normales: parte 2 siempre al azar

### 6. Función `startOnlineGameFromWaitQr` modificada (js/app.js)
- Usa la misma lógica que `sendOnlineStart` para determinar el color

### 7. Límite en `connectNet` (js/app.js)
- `S.onlineLastHostColor` se inicializa en `null` en lugar de `'w'`

## Comunicación

### Flujo P2P (Firebase)
1. Host crea sala, `onlineLastHostColor = null`
2. Invitado se conecta, envía `HELLO` con su rating
3. Host recibe `HELLO`, guarda `remoteRating`
4. Host pulsa "Empezar partida"
5. `sendOnlineStart()` compara ratings y asigna color

### Flujo LAN
- El rating no se envía (limitación temporal)
- El host empieza con blancas por defecto en la primera partida

## Límites y consideraciones
- Si el invitado no tiene rating, el host empieza con blancas
- Si el host no tiene rating, se usa 1500 como valor por defecto
- Para el LAN, se necesitaría modificar el protocolo para enviar el rating

## Archivos modificados
- `js/app.js`: lógica principal de asignación de color
- `js/profile.js`: (sin cambios, solo referencia)