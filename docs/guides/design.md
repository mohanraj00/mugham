# Design

Release: v1.2.1

This guide tells an application author how the look of a kit page stays consistent. A fill gives data only. The page gives the theme, and the kit gives the layout and the visual rules. The [theme guide](theme.md) gives each token and each part. This guide gives the parts that keep a look the same across screens: the theme packs, the gallery, the screenshot check, the token scales and the composition rules.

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
- The gallery screens in `examples/screens/` are full synthetic screens: the [library desk](../../examples/screens/library-desk.html), the [service status](../../examples/screens/service-status.html), the [approval queue](../../examples/screens/approval-queue.html), the [grouped loans](../../examples/screens/grouped-loans.html), the [composed loan](../../examples/screens/composed-loan.html) and the [right-to-left desk](../../examples/screens/rtl-desk.html). A model composes the answer of the composed loan from the layout parts. Select a theme pack with the links at the top of a screen.

Open a screen after `python3 tools/serve.py`. Use a gallery screen as the reference when you design a page. If a page needs a look that the gallery does not show, change the theme tokens. Do not add a style to a component.

## The screenshot check

`tools/screens.mjs` opens each gallery screen with the default theme and each pack, in light mode and in dark mode. It saves an image of the full page at a width of 1200 CSS pixels, with reduced motion, the `Etc/UTC` time zone and the `en-US` locale. The repository stores no image.

For a pull request, CI renders the screens of the base commit and of the head commit in the same job, and compares the two sets:

- A pixel is different when one channel changes by more than 24 of 255.
- An image changes when more than 0.1% of its pixels are different, when its size changes, or when the base has no image for it.

If a screen changes, the check fails until the body of the pull request has a section "Look changes" that names each changed screen. Give the reason of the change in that section. The job keeps the images of the base and of the head as the artifact `screens`. The owner accepts the change of the look when the pull request merges. The [theme guide](theme.md#the-screenshot-check) gives the full rules.

To render the screens on your computer, run `make screens`. Compare only two sets from the same computer, because the images depend on the browser and on the fonts of the system.

## Token scales and composition rules

A model composes a screen from the components that the page permits. The token scales and the composition rules keep each valid composition clean, with no designer to correct each screen. The [composition contract](../contracts/composition.md) gives the full rules.

### Token scales

Each layout and emphasis field of a fill selects a step from a fixed scale. A fill gives no pixel value, no color, no style and no breakpoint. The theme gives the value of each step with the kit tokens.

| Field | Scale | Components | Token of each step |
|---|---|---|---|
| `gap` | `small`, `medium`, `large` | `stack`, `grid` | `space.1`, `space.2`, `space.4` |
| `density` | `compact`, `comfortable` | `stack`, `grid` | The compact or the default value of the density tokens |
| `emphasis` | `primary`, `secondary` | `button` | The filled control or the quiet control |

`density` is new in release 1.2.0, and the `stack` and `grid` contracts have the version `1.1.0`. The element puts `data-mu-density` on itself, so the element and its children use the density tokens of that step. With no `density`, the element uses the density of the page. The [theme guide](theme.md) gives the density tokens.

This `stack` fill selects a step of each scale:

<!-- source: tests/adaptive-guide.test.mjs -->
```json
{
  "component": "stack",
  "version": "1.1.0",
  "data": { "label": "Loan actions", "direction": "row", "gap": "medium", "density": "compact" }
}
```

A fill that gives a pixel value is refused:

<!-- source: tests/adaptive-guide.test.mjs -->
```json
{
  "component": "stack",
  "version": "1.1.0",
  "data": { "label": "Loan actions", "direction": "row", "gap": "12px" }
}
```

<!-- source: tests/adaptive-guide.test.mjs -->
```text
data.gap: must be one of small, medium, large
```

A test of the kit checks each contract of the catalog. A field with the name `gap`, `density` or `emphasis` is an enum of its scale. No field has a name for a color, a style, a pixel value or a breakpoint.

### Composition rules

The kit checks four rules. Each error starts with its path and ends with `(rule <code>)`.

| Code | Rule |
|---|---|
| `one-primary` | A group has one declared primary action at most. A declared primary action is a `button` with the emphasis `primary`. |
| `heading-order` | A heading cannot skip a level. |
| `empty-section` | A `form-section` has one line or more. A `stack` or `grid` of a Compose tree has one child or more. |
| `grid-columns` | A `table` or a `data-grid` has a maximum number of columns for the declared width of its region: `narrow` 3, `medium` 6 and `wide` 12. A region with no width has no column limit. |

The rules apply at each level:

- **Fill.** `validateFill` keeps the checks of release 1.1, so a fill that was valid stays valid. To check the rules, the page calls `validateComposition(fill, { width })`. `width` is the declared width of the part of the page that shows the fill. It is optional.
- **Arrange.** `validateArrange` and `surface.arrange` apply the four rules to each item. They apply `one-primary` to the items of the region as one group. The optional key `width` of a region gives its declared width.
- **Compose.** This level is a draft. The `rules` check of the composition cases applies the four rules to each node of a tree.

In this example, the page shows a table of four columns in a `narrow` part. The fill check accepts the table, but `validateComposition(fill, { width: 'narrow' })` refuses it:

<!-- source: tests/adaptive-guide.test.mjs -->
```json
{
  "width": "narrow",
  "fill": {
    "component": "table",
    "version": "1.0.0",
    "data": { "label": "Loans due this week", "columns": ["Title", "Due", "Fee", "Shelf"], "rows": [] },
    "slots": { "authorship": { "type": "agent", "id": "desk-helper" } }
  }
}
```

<!-- source: tests/adaptive-guide.test.mjs -->
```text
data.columns: a narrow region shows 3 columns at most (rule grid-columns)
```

To show this table, give the region the width `medium` or `wide`, or show fewer columns.

### Responsive default

A layout part shows its children in one column below a width of 30rem. The kit declares this width, and a fill never gives a breakpoint:

- A `stack` with the direction `row` shows its children in one column below 30rem. At 30rem and wider, its children are in one row that wraps.
- A `grid` shows one column below 30rem. At 30rem and wider, it shows as many columns of its `min_column` width as the width permits.

The element reads its own width, not the width of the window. Thus a layout part in a narrow side panel of a wide page shows one column.
