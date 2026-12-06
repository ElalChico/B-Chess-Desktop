# AGENTS.md — B-Chess Desktop

<!-- encoding-allow-mojibake-examples -->

Reglas obligatorias para cualquier agente que trabaje en este repositorio.

## 1. Encoding UTF-8: verificación obligatoria antes de commit, build y release

**Contexto crítico (incidente real ya ocurrido en este repo):**
una conversión automática `UTF-8 → Windows-1252 → UTF-8` aplicada varias veces
sobre archivos ya corregidos **destruyó texto de forma irreversible**. Los
caracteres afectados (`á é í ó ú ñ … — · → ♔ ♚ ✅ ❌ ├ ─ ≈ ●`) se convertirían en
`U+FFFD` o en signos `?` literales. Ninguna conversión posterior los recupera:
hay que restaurarlos desde un commit limpio.

**Regla:** antes de cualquier `git commit`, `npm run build` o publicación de
release, ejecutar:

```bash
npm run verify:encoding
```

El script (`scripts/verify-encoding.js`) falla con código de salida 1 si
encuentra:

- `U+FFFD` (carácter ya perdido)
- secuencias `???` o `?` dentro de palabras (`Navegaci?n`)
- mojibake típicos: `Ã…`, `Â…`, `â€…`, `Å…`, `ã…`
- bytes UTF-8 inválidos (Latin-1 crudo sin convertir)

**Prohibido** reparar el encoding con conversiones encadenadas. Si aparece mojibake:

1. Identificar el último commit con contenido **íntegro** (`git log --oneline`).
2. Restaurar desde ese commit con `git checkout <commit> -- <archivo>`.
3. Revertir la doble codificación **una sola vez** con Windows-1252 (CP1252),
   nunca ISO-8859-1, y verificando con `npm run verify:encoding`.
4. Si hay `U+FFFD` o `?` literales, el carácter está perdido: restaurar desde el
   commit limpio, no "reparar" el archivo roto.

**Al escribir archivos desde PowerShell**, usar
`[System.IO.File]::WriteAllBytes()` / `WriteAllText()` con UTF-8 explícito.
`Out-File`, `>` y `Set-Content` re-codifican y corrompen los bytes.

## 2. Reglas generales

- Responder siempre en español.
- No publicar releases sin `npm run verify:encoding` en verde.
- El versionado vive en `package.json`, `js/update.js` (`CURRENT_VERSION`) y
  `service-worker.js` (`VERSION`). Subir las tres al mismo tiempo.
