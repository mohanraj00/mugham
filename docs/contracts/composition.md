# Composition rules, version 1

A model composes a screen from the components that a page permits. These rules keep each valid composition clean, with no designer to correct each screen. The rules have three parts: the token scales of a fill, the composition rules with their codes and the responsive default of the layout parts. The [tree contract](tree.md) gives the levels Fill, Arrange and Compose. [Decision 0014](../decisions/0014-composed-screens.md) gives the reasons.

## Validation error codes

Each fill, contract, Arrange and Compose validation error has one code from this list. The path identifies the location of the error. The message gives details for a person. Use the path and code to compare errors across validators. The code list is part of the stable contract. A minor release can add a code. It keeps the name and meaning of each existing code.

| Code | Condition |
|---|---|
| `child-not-permitted` | The layout part does not permit the child, or the component takes no children. |
| `conflicting-fields` | The fields cannot occur together, or a field needs a related field. |
| `count-mismatch` | A list must match the count of a related list. |
| `description-mismatch` | The description differs from the bound description. |
| `duplicate-value` | An item, name, ID or bound operation occurs more than once. |
| `empty-section` | A section has no content. |
| `fixed-region` | A compose tree names a fixed region of the page. |
| `grid-columns` | A table or grid has too many columns for its region. |
| `heading-order` | A heading skips a level. |
| `invalid-data` | A value is not plain data or looks like an expression. |
| `invalid-format` | The input does not match the required form or order. |
| `invalid-limits` | The bounds, step or order of a range are invalid. |
| `label-mismatch` | The label differs from the bound label. |
| `late-result` | A compose tree is for an older surface or for an earlier session, so the page discards it. |
| `meaning-mismatch` | The meaning of the bound value is not a meaning that the field accepts here. |
| `missing-required` | A field, key, slot or binding is required. |
| `model-text-not-allowed` | The field takes only a value that the page bound, and the fill gives text. |
| `not-allowed-value` | A value is outside the permitted set, or the rules forbid a value here. |
| `one-primary` | A group has more than one primary action. |
| `out-of-range` | A value is outside its bounds or off a permitted step. |
| `page-state` | The page cannot show a valid compose tree now, for example during an open action or before it binds a source. The same tree can be valid later. |
| `recursive-contract` | A contract refers to itself through the catalog. |
| `slot-not-declared` | The fill gives an undeclared slot. |
| `too-deep` | The input exceeds the depth limit. |
| `too-few` | A list or object has too few entries. |
| `too-long` | Text exceeds its length limit. |
| `too-many` | A list or object has too many entries. |
| `too-many-errors` | The validator reached its error limit. |
| `too-short` | Text is blank or has too few characters. |
| `type-mismatch` | A value has the wrong type or object shape. |
| `unknown-action` | The page did not bind the action. |
| `unknown-area` | The page did not declare the compose area. |
| `unknown-binding` | The page did not bind a value with this name. |
| `unknown-column` | The page did not declare the column of the source. |
| `unknown-component` | The catalog has no contract for the component name. |
| `unknown-field` | A field, key or operator is undeclared. |
| `unknown-region` | The page did not declare the region. |
| `unknown-source` | The page did not declare the source. |
| `unknown-version` | The component contract does not accept the requested version. |

The [kit helpers](../../src/kit.md#checkfillvalue--values-bound---) give structured fill errors and correction text. The [conformance set](../../conformance/README.md) records the expected codes.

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
| `one-primary` | A group has one declared primary action at most. | The items of an arrange fill, the full tree of a compose fill and each list of components in a fill. |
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
| Compose | New in release 1.3. `validateCompose` and `surface.compose` apply the four rules to each node, and the rule `one-primary` to the full tree as one group. The optional key `width` of an area gives its declared width. |

A test reads each fill case of the conformance set of release 1.1 and checks that the fill check gives the same errors.

The kit gives the rules in `src/render/rules.js`. The case runner gives the same rules in `tools/composition_rules.py`. The shared cases in `tests/composition-rules.json` keep the two in agreement.

## Responsive default

A layout part shows its children in one column below a width of 30rem. The kit declares this width, and a fill never gives a breakpoint:

- A `stack` with the direction `row` shows its children in one column below 30rem, and each child uses the full width of the column. At 30rem and wider, its children are in one row that wraps.
- A `grid` shows one column below 30rem. At 30rem and wider, it shows as many columns of its `min_column` width as the width permits.

The element reads its own width, so the rule applies to the space of the element, not to the window. A layout part in a narrow side panel of a wide page shows one column.
