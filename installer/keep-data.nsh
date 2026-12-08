; ─────────────────────────────────────────────────────────────────────────────
; B-Chess Desktop — pregunta al desinstalar qué hacer con tus datos guardados.
; Se ejecuta al final de la desinstalación (macro customUnInstall de
; electron-builder). Por defecto los datos (%APPDATA%\B-Chess Desktop) ya se
; conservan (deleteAppDataOnUninstall=false); aquí el usuario elige.
;
; Sí  → conservar la carpeta de datos (historial, perfil, jugadores y copias
;       de seguridad) para cargarlas en otra instalación u otra PC.
; No  → borrar todo junto con el programa.
; ─────────────────────────────────────────────────────────────────────────────

!macro customUnInstall
  Push $0
  MessageBox MB_YESNO|MB_ICONQUESTION "B-Chess Desktop guarda tu historial, perfil, jugadores y copias de seguridad en esta PC.$\r$\n$\r$\n¿Conservarlos para usarlos luego en otra instalación (o en otra PC con tu copia de seguridad)?$\r$\n$\r$\nSí = conservar  ·  No = borrar todo junto con el programa" IDYES bc_keep_data IDNO bc_delete_data
  Goto bc_done_data
  bc_delete_data:
    RMDir /r "$APPDATA\${APP_PRODUCT_FILENAME}"
  bc_keep_data:
  bc_done_data:
  Pop $0
!macroend
