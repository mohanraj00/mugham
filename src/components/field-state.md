# Field state

Contract draft for #356. The shared state logic is in `src/components/field-state.js`. The data grid, editable form and form card use it. The shared state has fixture checks. The source browser cases, generated contracts and accessibility checks for the forms are pending.

The field state of an editable value is one of these eight states. It is different from the state of its enclosing action. A receipt that applies to an earlier draft does not confirm a newer draft.

| State | Source | Text key and text |
| --- | --- | --- |
| `base` | Fill or accepted receipt | The value with no marker |
| `proposed` | Page | `field.state_proposed`, Not confirmed |
| `changed` | Person | `form.changed`, Changed |
| `invalid` | Local check | `field.state_invalid`, Invalid, with the reason |
| `pending` | Sent request | `action.pending`, Pending |
| `stalled` | Wait for receipt | `action.pending`, Pending, and `action.no_receipt`, No receipt came back. Retry and Cancel stay available. If the send function does not know the outcome, its reason shows and only Retry is available. |
| `refused` | Matching receipt with `ok: false` | `action.not_done`, Not done, with the reason |
| `stale` | Page | `field.state_stale`, Not current |

The page can give `base`, `proposed` or `stale`. Only the local edit and action paths give the other states. The fill does not declare a field state or a mark. Unknown states and attempts to mark an action or edit state cause a `TypeError` from the page call and change nothing.

Each component exposes the state in `data-field-state` of the field or cell. The text of a non-base state is in a guardrail part (`changed` in the grid, or `field-state` and the existing `changed` marker in the forms). Its accessible description gives the state and the available reason. The existing status regions give the action and local validation announcements. A page mark gives one announcement if the displayed state or mark changes.

The page state applies when the field has no local edit state. A draft keeps its `changed` or `invalid` state, and a sent value keeps `pending` or `stalled` until a matching receipt or a cancel. A negative receipt keeps `refused` until a new edit or a new fill. If the receipt has a field list, only the fields of the list are `refused`, each with its own reason, and the other sent fields stay `changed` ([field refusals](../../docs/contracts/field-refusals.md)). A positive receipt acknowledges the sent value and clears its local state. A cancel does not acknowledge the value.

The page can also give the independent mark `base-changed`, with the new typed base value. The component shows the draft and the new base with `field.state_base_changed` (Base changed) and `field.state_now` (Now {value}). The mark is for an existing draft. It does not change the draft, send an action or confirm any value. A base mark clears the page state and mark. An update of the page ([updates of a mounted form](../../catalog/README.md#updates-of-a-mounted-form)) gives the same mark when it changes the value below a draft, and then the two choices show with it. A page call of `mark` does not remove the mark or the choices of an update. A new target, new fill or session change clears page marks. A positive receipt clears the mark for its acknowledged draft.

For the grid, `grid.mark({ row, column }, state, newValue)` addresses an editable cell of the shown fill. The third argument is necessary only for `base-changed`. `newValue` agrees with the type and limits of the cell. A page call for a missing or read-only cell, an invalid value or a mark with no draft causes a `TypeError` and changes nothing. The existing cell `data-state` and the existing Changed, Pending and Not done marker texts stay available.

An editable form uses `form.mark(name, state, newValue)` on the name of an editable field. The field has the state in `data-field-state` and the guardrail parts `field-state` and `base-changed` show the state and mark next to the control. A receipt confirms the values of the request even if the person already started another edit. The newer draft keeps its state until its own receipt.

A form card uses `card.mark(name, state, newValue)` on the name of an editable line. The line has the state in `data-field-state` and the value button has its accessible description. Its existing `changed` part stays as long as the draft stays. The guardrail part `field-state` gives the state and reason when a different state applies. The separate `base-changed` part gives the new base. An open editor keeps its focus and its draft when the state or mark changes.
