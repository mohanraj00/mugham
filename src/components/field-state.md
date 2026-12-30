# Field state

Draft contract for #356. The standalone state fixture in `tests/fixtures/field-state.mjs` checks the closed codes. Component integration waits for the release handoff. When the implementation moves into the kit, the queue example must also list its module.

The field state of an editable value is one of these eight states. It is different from the state of its enclosing action. A receipt that applies to an earlier draft does not confirm a newer draft.

| State | Source | Text key and text |
| --- | --- | --- |
| `base` | Fill or accepted receipt | The value with no marker |
| `proposed` | Page | `field.state_proposed`, Not confirmed |
| `changed` | Person | `form.changed`, Changed |
| `invalid` | Local check | `field.state_invalid`, Invalid, with the reason |
| `pending` | Sent request | `action.pending`, Pending |
| `stalled` | Wait for receipt | `action.pending`, Pending, and `action.no_receipt`, No receipt came back. Retry and Cancel stay available. |
| `refused` | Matching receipt with `ok: false` | `action.not_done`, Not done, with the reason |
| `stale` | Page | `field.state_stale`, Not current |

The page can give `base`, `proposed` or `stale`. Only the local edit and action paths give the other states. The fill does not declare a field state or a mark. Unknown states and attempts to mark an action or edit state cause a `TypeError` from the page call and change nothing.

Each component exposes the state in `data-field-state` of the field or cell. The text of a non-base state is in a guardrail part (`changed` in the grid and form card). Its accessible description gives the state and the available reason. The existing status regions give the action and local validation announcements. A page mark gives one announcement if the displayed state or mark changes.

The page state applies when the field has no local edit state. A draft keeps its `changed` or `invalid` state, and a sent value keeps `pending` or `stalled` until a matching receipt or a cancel. A negative receipt keeps `refused` until a new edit or a new fill. A positive receipt acknowledges the sent value and clears its local state. A cancel does not acknowledge the value.

The page can also give the independent mark `base-changed`, with the new typed base value. The component shows the draft and the new base with `field.state_base_changed` (Base changed) and `field.state_now` (Now {value}). The mark is for an existing draft. It does not change the draft, send an action or confirm any value. A base mark clears the page state and mark. A new target, new fill or session change clears page marks. A positive receipt clears the mark for its acknowledged draft.

For the grid, `grid.mark({ row, column }, state, newValue)` addresses an editable cell of the shown fill. The third argument is necessary only for `base-changed`. `newValue` agrees with the type and limits of the cell. A page call for a missing or read-only cell, an invalid value or a mark with no draft causes a `TypeError` and changes nothing. The existing cell `data-state` and the existing Changed, Pending and Not done marker texts stay available.
