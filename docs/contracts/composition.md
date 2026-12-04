# Composition rules, version 1

A model composes a screen from the components that a page permits. These rules keep each valid composition clean, with no designer to correct each screen. The rules have three parts: the token scales of a fill, the composition rules with their codes and the responsive default of the layout parts. The [tree contract](tree.md) gives the levels Fill, Arrange and Compose. [Decision 0014](../decisions/0014-composed-screens.md) gives the reasons.

## Token scales

Each layout and emphasis field of a fill selects a value from a fixed scale. A fill gives no pixel value, no color, no style and no breakpoint. The theme gives the value of each step with the kit tokens.

| Field | Scale | Components | Token of each step |
|---|---|---|---|
| `gap` | `small`, `medium`, `large` | `stack`, `grid` | `space.1`, `space.2`, `space.4` |
| `density` | `compact`, `comfortable` | `stack`, `grid` | The compact or the default value of the density tokens |
| `emphasis` | `primary`, `secondary` | `button` | The filled control or the quiet control |

The gap scale keeps its names of release 1.0.0. A short form `s`, `m` or `l` is the same step, but a fill gives the full name.

`density` is new in release 1.2.0, so the contracts of `stack` and `grid` have the version `1.1.0`. The element puts `data-mu-density` on itself. The element and its children then use the density tokens of that value, also in a compact page. With no `density`, the element uses the density of the page. [The theme guide](../guides/theme.md) gives the density tokens.

A test of the kit checks each contract of the catalog: a field with the name `gap`, `density` or `emphasis` is an enum of its scale, and no field has a name for a color, a style, a pixel value or a breakpoint.

## Composition rules

The kit checks four rules. An arrange fill or a Compose tree that breaks a rule is refused. A plain fill keeps the checks of release 1.1, so a fill that was valid stays valid. Each error starts with its path and ends with `(rule <code>)`, for example `items[1]: a group has one primary action at most, and items[0] is the primary action (rule one-primary)`.

| Code | Rule | Where the kit checks it |
|---|---|---|
| `one-primary` | A group has one declared primary action at most. | The items of an arrange fill, the children of a Compose node and each list of components in a fill. |
| `heading-order` | A heading cannot skip a level. The first heading of a rich text has level 1, and each later heading has the level of the heading before it plus 1 at most. | Each `rich-text` fill. |
| `empty-section` | A section has content. A `form-section` has one line or more. A layout part of a Compose tree, `stack` or `grid`, has one child or more. | Each `form-section` fill and each layout part of a tree. |
| `grid-columns` | A table or a data grid has a maximum number of columns for the declared width of its region. | Each `table` and `data-grid` fill in a region with a `width`. |

A declared primary action is a `button` with the emphasis `primary`. The rule does not count a button with no emphasis. The contracts and the bindings of the action elements (`action-button`, `editable-form`, `form-card`, `upload` and `data-grid`) declare no emphasis, so the rule does not count them. A later release can add a declared emphasis to an action binding, and the rule will then count it.

The declared width of a region is `narrow`, `medium` or `wide`:

| Width | Columns of a table or a data grid |
|---|---|
| `narrow` | 3 at most |
| `medium` | 6 at most |
| `wide` | 12 at most |

A region with no width has no column limit. The contract of each component keeps its own limit.

### Where the rules apply

| Level | Scope of the rules |
|---|---|
| Fill | `fillErrors` and `validateFill` keep the checks of release 1.1, because a new rule that refuses a valid fill needs a major release. The page can opt in: `validateComposition(fill, { width })` checks the fill and then the four rules. The `rich-text` element refuses a heading that skips a level since release 1.0, and the rule `heading-order` gives that check its code. |
| Arrange | New in release 1.2. `validateArrange` and `surface.arrange` apply the four rules to each item, and the rule `one-primary` to the items of the region as one group. The optional key `width` of a region gives its declared width. |
| Compose | Draft. The `rules` check of the composition cases applies the four rules to each node of a tree, and the rule `one-primary` to the children of each node. The optional key `width` of the policy gives the declared width. |

A test reads each fill case of the conformance set of release 1.1 and checks that the fill check gives the same errors.

The kit gives the rules in `src/render/rules.js`. The case runner gives the same rules in `tools/composition_rules.py`. The shared cases in `tests/composition-rules.json` keep the two in agreement.

## Responsive default

A layout part shows its children in one column below a width of 30rem. The kit declares this width, and a fill never gives a breakpoint:

- A `stack` with the direction `row` shows its children in one column below 30rem, and each child uses the full width of the column. At 30rem and wider, its children are in one row that wraps.
- A `grid` shows one column below 30rem. At 30rem and wider, it shows as many columns of its `min_column` width as the width permits.

The element reads its own width, so the rule applies to the space of the element, not to the window. A layout part in a narrow side panel of a wide page shows one column.
