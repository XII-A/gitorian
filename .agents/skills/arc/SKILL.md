---
name: arc
description: Build or review Gitorian renderer UI with the installed Arc components, tokens, motion and keyboard conventions.
---

# Arc in Gitorian

Start with the [renderer conventions](../../../docs/frontend.md). Check [installed components](../../../src/renderer/components/arc/) and an existing caller before adding a dependency. The checkout includes local props and keyboard behavior.

## Choose and compose

| Intent | Component |
| --- | --- |
| Switch views of one panel or change entire panels | SegmentedControl for views, Tabs for panels |
| Select one option, multiple options or a searchable value | RadioGroup or Select, Checkbox, Combobox |
| Toggle a setting | Switch with a linked label and description |
| Disclose information | Accordion, ExpandableCard or Popover |
| Present actions or require a decision | DropdownMenu or Dialog |
| Confirm a destructive action | ConfirmMorph with a consequence-named action |
| Show an empty or pending region | EmptyState or Skeleton with stable dimensions |

Compose through public props and slots. Keep styles on the owning wrapper. Pass the actual operation promise to asynchronous controls so busy, success and retry states stay accurate. Keep destructive actions deliberate and preserve input on failure.

If the checkout lacks a suitable item, check the [Arc catalog](https://uiarc.dev/llms.txt) and its documented props. The [registry config](../../../components.json) maps `@uiarc`. Install only needed items, review generated changes and preserve local extensions, foundation and [license](../../../src/renderer/components/arc/LICENSE). Pro items require entitlement. Never reconstruct Pro source.

## Style and motion

- Use [foundation.css](../../../src/renderer/components/arc/foundation.css) for semantic colors, focus, type, spacing and radii. Keep accents meaningful, pair status colors with labels and reserve shadows for floating surfaces. Prefer a single aligned surface to nested cards.
- Use sentence case, regular or medium weight and a single clear primary action. Name the object of an action when ambiguous. Keep labels readable with long repository names and changing counts.
- Import [motionTokens](../../../src/renderer/components/arc/motion-tokens.ts) directly. Use smooth for panels and values, snappy for press feedback and morph for shared highlights. Animate transform and opacity. Reserve space or animate size when the change itself matters. Keep popup anchors stable.
- Use stable keys, reversible transitions and a reduced-motion path that keeps feedback and focus without travel. Avoid replay on unrelated snapshot updates.

## Review

Check [accessibility](accessibility.md) and the [affected desktop journey](../verify-gitorian/features/README.md). Exercise keyboard and pointer paths, focus return, constrained panels, zoom, long values, reduced motion, and loading, empty, error and success states. Run focused checks under the [coding standards](../../../CODING_STANDARDS.md).
