// Curia native window glass helper.
// Applies Windows' acrylic blur accent to the main window and rounds its outer corners.
// Also performs native maximize/restore/minimize for the transparent custom-caption window:
// Electron's win.maximize() on a frameless transparent window only resizes it to the work area
// without setting WS_MAXIMIZE, so isMaximized() stays false and the caption button turns dead.
// Kept in a tiny standalone executable so the Electron main process needs no native module.
using System;
using System.Globalization;
using System.Runtime.InteropServices;

internal static class CuriaGlassWindow
{
    private const int WCA_ACCENT_POLICY = 19;
    private const int ACCENT_ENABLE_ACRYLICBLURBEHIND = 4;
    private const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
    private const int DWMWA_BORDER_COLOR = 34;
    private const int DWMWCP_ROUND = 2;
    private const int DWMWA_COLOR_NONE = unchecked((int)0xFFFFFFFE);
    private const int SW_MAXIMIZE = 3;
    private const int SW_MINIMIZE = 6;
    private const int SW_RESTORE = 9;

    [StructLayout(LayoutKind.Sequential)]
    private struct AccentPolicy
    {
        public int AccentState;
        public int AccentFlags;
        public uint GradientColor;
        public int AnimationId;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct WindowCompositionAttributeData
    {
        public int Attribute;
        public IntPtr Data;
        public int SizeOfData;
    }

    [DllImport("user32.dll")]
    private static extern int SetWindowCompositionAttribute(IntPtr hwnd, ref WindowCompositionAttributeData data);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hwnd, int command);

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

    private static int Main(string[] args)
    {
        if (args.Length < 1)
        {
            Console.Error.WriteLine("usage: curia-glass-window <hwnd> [maximize|restore|minimize|accent-bgra]");
            return 64;
        }
        ulong raw;
        string text = args[0].Trim();
        NumberStyles style = NumberStyles.Integer;
        if (text.StartsWith("0x", StringComparison.OrdinalIgnoreCase)) { text = text.Substring(2); style = NumberStyles.HexNumber; }
        if (!ulong.TryParse(text, style, CultureInfo.InvariantCulture, out raw))
        {
            Console.Error.WriteLine("invalid hwnd: " + args[0]);
            return 64;
        }
        IntPtr hwnd = new IntPtr(unchecked((long)raw));

        // Native window commands for the custom caption. ShowWindow sets the real WS_MAXIMIZE state,
        // which Electron then reports through isMaximized()/maximize/unmaximize, so the caption icon
        // flips to "restore" and a second click brings the window back to its previous bounds.
        if (args.Length >= 2)
        {
            string command = args[1].Trim().ToLowerInvariant();
            if (command == "maximize" || command == "restore" || command == "minimize")
            {
                int show = command == "maximize" ? SW_MAXIMIZE : command == "restore" ? SW_RESTORE : SW_MINIMIZE;
                ShowWindow(hwnd, show);
                return 0;
            }
        }

        uint tint = 0x40FFFFFF; // white at 25% alpha in 0xAABBGGRR order
        if (args.Length >= 2)
        {
            string tintText = args[1].Trim();
            if (tintText.StartsWith("0x", StringComparison.OrdinalIgnoreCase)) tintText = tintText.Substring(2);
            uint parsed;
            if (uint.TryParse(tintText, NumberStyles.HexNumber, CultureInfo.InvariantCulture, out parsed)) tint = parsed;
        }

        // Acrylic is composed by DWM behind the window's transparent pixels. Unlike Electron's
        // focus-dependent system material, this accent stays active when another app takes focus.
        var accent = new AccentPolicy
        {
            AccentState = ACCENT_ENABLE_ACRYLICBLURBEHIND,
            AccentFlags = 0,
            GradientColor = tint,
            AnimationId = 0
        };
        int accentSize = Marshal.SizeOf(typeof(AccentPolicy));
        IntPtr accentPtr = Marshal.AllocHGlobal(accentSize);
        int accentResult;
        try
        {
            Marshal.StructureToPtr(accent, accentPtr, false);
            var data = new WindowCompositionAttributeData
            {
                Attribute = WCA_ACCENT_POLICY,
                Data = accentPtr,
                SizeOfData = accentSize
            };
            accentResult = SetWindowCompositionAttribute(hwnd, ref data);
        }
        finally
        {
            Marshal.FreeHGlobal(accentPtr);
        }
        if (accentResult == 0)
        {
            Console.Error.WriteLine("SetWindowCompositionAttribute failed");
            return 2;
        }

        // The frameless transparent surface does not get native corners by itself. Ask DWM to
        // round the window and drop the accent-coloured 1px border some themes draw.
        int corner = DWMWCP_ROUND;
        int cornerResult = DwmSetWindowAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, ref corner, sizeof(int));
        int border = DWMWA_COLOR_NONE;
        int borderResult = DwmSetWindowAttribute(hwnd, DWMWA_BORDER_COLOR, ref border, sizeof(int));
        if (cornerResult != 0 || borderResult != 0)
        {
            Console.Error.WriteLine("DWM attributes: corner=" + cornerResult + " border=" + borderResult);
        }
        return 0;
    }
}

