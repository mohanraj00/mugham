# Design

Release: v1.2.0

This guide tells an application author how the look of a kit page stays consistent. A fill gives data only. The page gives the theme, and the kit gives the layout and the visual rules. The [theme guide](theme.md) gives each token and each part. This guide gives the parts that keep a look the same across screens: the theme packs, the gallery and the screenshot check. A section at the end gives the token scales and the composition rules, which follow.

`tests/adaptive-guide.test.mjs` checks each code block of this guide, as it does for the [adaptive screens guide](adaptive.md).

## The design scale

The default theme follows one type scale and one space rhythm (mohanraj00/mugham#280). The [theme guide](theme.md#the-design-scale) gives the values:

- The body text is 14px on a 21px line. Compact density reduces it to 13px on an 18px line.
- The space tokens are 4px, 8px, 12px, 16px, 24px and 32px. Use 8px in a group, 16px between groups and 32px between sections.
- The corners are small and the shadows are light. Edges and space separate the parts of a data screen.
- An empty state, a loading state and an error state use the same tokens as the content. Each state has a title or an accessible label, so it does not depend on a color.

## Theme packs

A theme pack is a style sheet in `src/styles/` that sets the kit tokens to different values. A pack uses only the token names of the kit. It sets the colors in light and dark mode, the corners and the shadows. It sets no type, space or size token, so compact density and the `high-contrast` preset still apply with a pack.

| Pack | File | Look |
|---|---|---|
| Slate | `src/styles/theme-slate.css` | Cool gray grounds, a deep blue accent and square corners, for dense data screens. |
| Harbor | `src/styles/theme-harbor.css` | Green-gray grounds, a teal accent and soft corners, for calm reading screens. |

To use a pack, link it after `tokens.css`. Link only one pack. The later style sheet wins, because the pack rules have the same specificity as the default rules. The `high-contrast` preset keeps its colors with a pack.

`tests/test_theme_packs.py` checks each pack: only known token names, safe values, a light and a dark value for each color, and the contrast pairs in each mode. A fill cannot select a pack or a color. The page selects the pack.

## The gallery

The gallery shows the kit with realistic synthetic data:

- The [component gallery](../../examples/guides/gallery.html) shows each component in the three presets, in light mode and in dark mode.
- The gallery screens in `examples/screens/` are full synthetic screens: the [library desk](../../examples/screens/library-desk.html), the [service status](../../examples/screens/service-status.html) and the [approval queue](../../examples/screens/approval-queue.html). Select a theme pack with the links at the top of a screen.

Open a screen after `python3 tools/serve.py`. Use a gallery screen as the reference when you design a page. If a page needs a look that the gallery does not show, change the theme tokens. Do not add a style to a component.

## The screenshot check

`tools/screens.mjs` opens each gallery screen with the default theme and each pack, in light mode and in dark mode. It saves an image of the full page at a width of 1200 CSS pixels, with reduced motion, the `Etc/UTC` time zone and the `en-US` locale. The repository stores no image.

For a pull request, CI renders the screens of the base commit and of the head commit in the same job, and compares the two sets:

- A pixel is different when one channel changes by more than 24 of 255.
- An image changes when more than 0.1% of its pixels are different, when its size changes, or when the base has no image for it.

If a screen changes, the check fails until the body of the pull request has a section "Look changes" that names each changed screen. Give the reason of the change in that section. The job keeps the images of the base and of the head as the artifact `screens`. The owner accepts the change of the look when the pull request merges. The [theme guide](theme.md#the-screenshot-check) gives the full rules.

To render the screens on your computer, run `make screens`. Compare only two sets from the same computer, because the images depend on the browser and on the fonts of the system.

## Token scales and composition rules

This section follows (mohanraj00/mugham#280). The kit will add these parts, and this guide will give their values and their codes:

- **Token scales.** Each layout and emphasis prop of a fill will select from a fixed scale: gap `s`, `m` or `l`; density `compact` or `comfortable`; emphasis `primary` or `secondary`. A fill will give no pixel value and no color.
- **Composition rules.** The kit will check a small set of rules, for example at most one primary action in each group, heading levels in order, a maximum number of grid columns for each width, and no empty section. The kit will refuse a tree that breaks a rule, with a code for each rule.
- **Responsive default.** A layout part will change to one column below a declared width. A fill will never give a breakpoint.

Until then, a fill has no layout prop. The page sets the layout in code.
