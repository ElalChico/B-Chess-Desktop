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

## Complementos del motor

Lichess Cloud, tablebase y aperturas no son paquetes `.bmod.json`: son los
**complementos** de la biblioteca integrada (se activan en Ajustes ›
Base + Complementos o en la Tienda). Para skins/funciones visuales o extra,
usa las carpetas de arriba.
