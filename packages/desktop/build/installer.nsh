; Modified for Curia; see MODIFICATIONS.md.
; Hardening for the stock electron-builder NSIS flow (see audit 2026-12-21):
;  - ESTIMATED_SIZE (already set by electron-builder) skips the GetSize -> System::Int64Op call that
;    can crash (0xc0000005) mid-install; guard so we never redefine it.
;  - customInstall re-asserts the registry the silent-upgrade chain reads and drops a success marker,
;    so a half-install (files copied but registry skipped) is healed and detectable.
; Logging is deliberately not enabled here: the cached NSIS 3.0.4.1 build lacks NSIS_CONFIG_LOG, so
; LogSet would abort the build. Use a log-enabled NSIS binary (nsis.customNsisBinary) if logs are needed.
!ifndef ESTIMATED_SIZE
  !define ESTIMATED_SIZE 460000
!endif

!macro customInstall
  WriteRegStr SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation "$INSTDIR"
  WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" DisplayName "${UNINSTALL_DISPLAY_NAME}"
  WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" DisplayVersion "${VERSION}"
  FileOpen $0 "$INSTDIR\install-ok.txt" w
  FileWrite $0 "${VERSION}$\r$\n"
  FileClose $0
!macroend
