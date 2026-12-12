# Arc accessibility

- Use native links for destinations and buttons for actions. Give icon-only controls specific names. Label inputs visibly. Link settings switches to their title and description with `aria-labelledby` and `aria-describedby`.
- Preserve landmarks, ordered headings, list and table semantics. Give meaningful images alt text and hide purely decorative art from assistive technology.
- Preserve the keyboard ring from [foundation.css](../../../src/renderer/components/arc/foundation.css). Use `--focus-outline-offset` to prevent clipping. Radix items share hover and `data-highlighted` styling. Keep pointer focus free of a second ring.
- Check Tab order, Enter and Space. Use one Tab stop with internal arrow navigation for composite controls. Preserve native editing keys. Provide a keyboard path for dragging and gestures. Check Escape, initial focus and restoration for overlays.
- Associate actionable errors with their fields. Announce asynchronous status politely, use alerts for blocking failures and mark busy regions while preserving focus. Pair colors with labels or icons.
- Check text contrast of 4.5:1, large text and meaningful control graphics at 3:1, across both themes. Check focus and clipping at the window minimum and with zoom. Test reduced motion. Confirm names, structure and current state in the accessibility tree.
