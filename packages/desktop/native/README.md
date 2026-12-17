# Native window glass & caption helper

`curia-glass-window.exe` is a tiny C# executable for the transparent, custom-caption main Curia
window. Its first argument is the window HWND in decimal (or `0x…` hex).

Without a second argument it gives the window its real frosted-glass backdrop:

- `SetWindowCompositionAttribute` with `ACCENT_ENABLE_ACRYLICBLURBEHIND` (blurred desktop behind
  the transparent regions, plus a faint white tint). Unlike Electron's focus-dependent
  `backgroundMaterial`, this accent stays active while another app has focus.
- `DWMWA_WINDOW_CORNER_PREFERENCE = DWMWCP_ROUND` so the frameless window gets native Windows 11
  rounded corners (which also clip the acrylic to the rounded silhouette).
- `DWMWA_BORDER_COLOR = DWMWA_COLOR_NONE` to remove the accent-colored 1px window border.

With a second argument of `maximize`, `restore` or `minimize` it runs
`ShowWindow(SW_MAXIMIZE | SW_RESTORE | SW_MINIMIZE)` instead. Electron's `win.maximize()` on a
frameless transparent window only stretches it over the work area without setting `WS_MAXIMIZE`,
so `isMaximized()` stays false and the custom caption's maximize button stops working after the
first click. Going through Win32 gives Electron the real state: the icon flips to "restore" and a
second click returns the window to its previous bounds.

The Electron main process invokes the helper from `src/main/native-window-glass.ts`: the glass
pass when the main window is created and again before its first show, the window commands from
the caption IPC. If the helper is missing or fails, the app keeps working with the renderer's
CSS-only translucency fallback and Electron's own window controls.

The helper targets Windows 11 22H2+ (build 22621+); older systems use the regular framed window.

## Rebuilding

Compile from Windows (the source is C# 5 compatible and needs no SDK):

```powershell
& "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /optimize+ /target:winexe `
  /out:curia-glass-window.exe curia-glass-window.cs
```

The executable is committed next to its source so Linux-side `electron-vite` builds can include
it unchanged (see `electron-builder.yml` `extraResources`).
