# First launch and setup

Run `pnpm verify onboarding` for dismissal and completion from the header. Set `GITORIAN_VERIFY_ONBOARDING_INLINE=1` for inline completion or `GITORIAN_VERIFY_ONBOARDING_REDUCED=1` for reduced motion. The harness simulates external services and the picker, then imports one disposable Git repository through Settings.

1. Start fresh. The checklist replaces the overview. Its decorative preview is inert. Enter writing and return without losing setup.
2. Open Connections and close without authorizing. Progress stays at zero. One GitHub or GitLab account completes the account step. Notion stays optional. Only importing a tracked repository completes the other step.
3. Hide and Show toggle the body. Check keyboard access, collapsed inertness and the separate Dismiss control. Dismiss by keyboard and pointer. Reload, then use Continue setup. Check hover targets, Escape focus return and transfer into Settings without stacked overlays.
4. After dismissal with no tracked repositories, check the single **Connect a repository** prompt. Complete setup from each entry point. Inline completion waits for Settings to close. Confirm the empty fixture shows the [quiet week](weekly-activity.md#quiet-weeks) after loading, reload and disconnect. Remove only the preference from a populated fixture and reload to check migration. Verify the stored preference and tracked repository independently.
5. Inspect the minimum and wide window captures in both themes. Check text contrast, square header actions and checklist spacing. At 200% zoom the preview should hide its project list and the checklist should fit. Inspect the motion trace for intermediate frames without drift, no movement under reduced motion, immediate keyboard dismissal and no replay on reload.

## Disclosure text stability

`pnpm verify onboarding-disclosure` uses an empty journal. Toggle a step and the whole body. Check monotonic travel, heading and text spacing within 0.25 CSS pixels, no scroll drift and stable native glyph captures. Review `disclosure-motion.json` alongside the screenshot. Exact layout and timing checks live in [the setup harness](../../../../tools/onboarding-journey.mjs) and [disclosure harness](../../../../tools/onboarding-disclosure-journey.mjs).
