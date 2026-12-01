# Alpha input menu integration (v2.1.1)

Updated September 27, 2026 from a BetterDungeon-off Alpha capture and a live inspection of the open See menu. The current action bar is horizontal on desktop and mobile. Older layouts remain supported as fallbacks.

## Beta/Alpha refresh (December 1, 2026, bundle-verified on beta + alpha)

The aria-label contract above is unchanged — `Change input mode`, `Set to '…' mode`, `Submit action`, `Close 'Input Mode' menu`, `#game-text-input`, `#game-text-input-controller`, and `.gameplay-action-input-dock` are all still generated. What changed is the class/glyph layer:

- `.font_body` and `.font_icons` are no longer assigned by gameplay code. The pill and mode-button labels are plain Tailwind spans (`font-aid … capitalize`); the pill's `textContent` also contains its chevron glyph tokens, so mode detection must read the label span (`AIDungeonService.getModeLabelElement()`) or strip `w_…` tokens.
- Icon glyphs still render as `w_<name>` ligature text, now in `<span data-slot="platform-icon-glyph" class="font-icons …">` (`AIDungeonService.getIconGlyphElement()`). The submit button renders sprite slices only — it has no glyph element, so submit-icon detection finds nothing and mode detection relies on the pill label and textarea placeholder.
- No `_btlr-` class exists on the input row; the row carries its radius as an inline style, so the computed-radius walk in `getInputContainer()` is the path that lands, with `#game-text-input-controller` as the final fallback.
- Strip entries are native `<button>` elements and may not carry an explicit `role` attribute; menu entry lookup matches the element as well as `role="button"` / `role="menuitemradio"`.
- There is no `[role="menu"][aria-label="Input mode"]` in this build — the horizontal strip serves all layouts. The See menu's Image/Video radio items carry only the text `Image` / `Video` (no `Generate an image` / `Generate a video` aria-labels), and the strip's See button only gets `aria-label="See"` when the See-menu capability is present.

## Current Alpha layout

| Control | Selector / behavior |
| --- | --- |
| Closed mode pill | `[aria-label="Change input mode"]` |
| Open horizontal strip | Parent of native `[aria-label="Set to 'Do' mode"]`; own computed opacity is `1` |
| Writing modes | Do, Say, Story, Guide: `[role="button"][aria-label="Set to '…' mode"]` |
| Custom writing modes | Try after Do; Command after the last native writing mode, before See |
| Media trigger | `[aria-label="See"][aria-haspopup="menu"]` at the end of the strip |
| Media menu | Portal `[role="menu"][aria-label="See"]`, linked through the trigger's `aria-controls` |
| Media choices | Image and Video `[role="menuitemradio"]`, plus `Customize video…` `[role="menuitem"]` |
| Dismiss | Escape closes the See menu first; the strip's `Close 'Input Mode' menu` button closes the strip |

The `.gameplay-action-input-dock` has `data-mobile="true"` on narrow screens and may carry `aria-hidden="true"` even while the horizontal strip is visible. Check the strip's own opacity and display rather than an ancestor's `aria-hidden` value. The See menu is a separate portal; its Image and Video choices must never be included in the writing-mode list or mistaken for `Customize video…`.

`AIDungeonService` owns discovery and navigation: `getInputModeMenu()`, `getSeeMenuTrigger()`, `getSeeActionMenu()`, `openSeeActionMenu()`, `getGenerateButton()`, and `detectCurrentMode()`. Image and Video hotkeys open the writing strip, then See, then select the matching media choice. They do not submit an action. The collapsed pill changes to Image or Video when a media composer is selected, which drives the input-edge color. Do uses red rather than Video's indigo. The See button blends Image's cyan with Video's indigo into blue, and follows either color when customized.

## Older layouts

The previous wide layout had separate `Generate an image` and `Generate a video` buttons in the strip. The previous compact layout used a portal `[role="menu"][aria-label="Input mode"]` with Write and Create groups. A legacy strip had a See writing-mode button. The service still recognizes these; legacy See hotkey settings migrate to the Image action, and input history falls back to Story when a saved See mode is unavailable.

Compact Radix menus use ArrowDown to open and Escape to dismiss. Their injected Try and Command entries need explicit focus/selection handling because cloned elements are outside Radix's internal collection. The current horizontal strip uses native role buttons and the shared custom-mode insertion path. Opening or dismissing either menu preserves an active Try or Command overlay; choosing another writing mode replaces it. Neither mode submits the input text on selection.

Try's chance controls and Command's style controls float above the input controller. The input-history chip uses the same surface on mobile-width layouts. Mode coloring targets the rounded input row, including while Image or Video composers are open.

## Verification

Run `node tests/run-all.mjs` and `./build.ps1 all`. Check the real Alpha bar and See menu on Chrome, Firefox, and Android before publishing because their DOM can change independently of BetterDungeon.
