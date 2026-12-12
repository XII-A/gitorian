# Windows frame

Run `pnpm verify window-chrome` on Windows. The harness injects cursor samples at Electron's screen boundary. Chromium input drives buttons and Windows hit tests check native dragging.

- Check the 6px resting frame with no extra page scroll. Hover across the top edge and through the revealed drag area. Check joined rounded corners, the hide delay and cancellation on return. Test 0.8× and 1.25× page zoom independently of display scaling.
- Test minimize, maximize, restore and close on the owning window. Tab reveals controls on focus. Hidden controls release native drag bounds. Under reduced motion only opacity changes.
- In a detached reference check the frame and corner captures in both theme fixtures. Its close action leaves the main window open.
- In Workspace check footer dividers and the Hub breadcrumb at 1560px and 1000px, at 1× and 1.25×. Resize with controls open. The drag region must stay clear of the breadcrumb and the right edge must still reveal controls.

Set `GITORIAN_CHROME_TRACE=1` to compare paint, raster and compositor events across three reveal cycles on the same machine. Inspect `reveal-trace.json` and the captured frames.
