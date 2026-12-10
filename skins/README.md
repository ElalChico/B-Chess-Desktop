# Tienda B-Chess — skins y extensiones en carpetas aparte

Cada skin o extensión nueva vive en **su propia carpeta**, con su manifiesto
instalable (`.bmod.json`, format 1). La Tienda lee el catálogo generado
`js/skills-library.js`; no se edita a mano.

## Crear un skin nuevo

1. Crea la carpeta con el mismo nombre que el `id` (minúsculas, números y guiones):
   `skins/mi-skin/`
2. Dentro, crea `skin.json` copiando la estructura de otro skin de esta carpeta:

```json
{
  "format": 1,
  "id": "mi-skin",
  "name": "Mi skin",
  "version": "1.0.0",
  "type": "skin",
  "author": "B-Chess",
  "description": "Qué cambia, en una frase.",
  "minApp": "2.3.3",
  "css": "/* CSS que se inyecta en la app */"
}
```

- `type`: `skin` | `font` | `feature` | `theme` | `pack`
- `css` y/o `js` (el JS recibe un objeto `api` con ajustes propios y limpieza al desinstalar; ver `js/modules.js`).
- `minApp` / `maxApp` opcionales.

3. Regenera el catálogo y verifica el encoding:

```bash
node scripts/build-store-catalog.js
npm run verify:encoding
```

4. Commitea **la carpeta nueva y** `js/skills-library.js` generado.

## Extensiones (funciones)

Igual, pero en `extensions/<id>/extension.json` (con `"type": "feature"`, por ejemplo).

## Aplicar manualmente (sin Tienda)

El mismo `skin.json`/`extension.json` se puede instalar a mano desde
**Ajustes › Módulos › Instalar módulo (.bmod.json)** o desde la Tienda.
Al desinstalar, la app vuelve a su base sin restos.

## Desplegar SOLO un skin nuevo (sin publicar la app)

La app fusiona al abrir la Tienda el catálogo local (`js/skills-library.js`)
con el **catálogo remoto** `skins-catalog.json` servido por GitHub Pages
(`https://elalchico.github.io/B-Chess-Desktop/skins-catalog.json`, se refresca
como máximo cada hora). Si un skin remoto tiene versión mayor que el local,
gana el remoto; los skins nuevos remotos aparecen sin actualizar la app.

Para publicar un skin nuevo o actualizado:

1. Edita `skins/<id>/skin.json` y sube su `version` (p. ej. `1.0.0` → `1.1.0`).
2. Ejecuta `node scripts/build-store-catalog.js` (regenera el catálogo local
   y `skins-catalog.json`).
3. Commit + push a `main`. GitHub Pages despliega la web (incluye el catálogo
   nuevo) **sin release del EXE/APK**.

Solo hace falta release nueva de la app si el skin usa algo que la app aún no
sabe hacer (nuevos selectores/engranajes): en ese caso súbele el `minApp` en
el manifiesto y publica la app; las versiones viejas lo ignorarán/degradarán.

## Complementos del motor

Lichess Cloud, tablebase y aperturas no son paquetes `.bmod.json`: son los
**complementos** de la biblioteca integrada (se activan en Ajustes ›
Base + Complementos o en la Tienda). Para skins/funciones visuales o extra,
usa las carpetas de arriba.
