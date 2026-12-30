# UI observation (draft for #399)

This is a proposed host contract. The observer is in `src/observation.js`. The source observes fill validation and rendering, and the direct action element receipt path. The grid, upload, field interaction and mounted update paths need further integration with #356, #357 and #359. The local source checks, generated export surface and browser workload have not run.

## Page API

`observeUI(root, observer)` installs an optional observer on a page element. The kit reports operations on that root and its descendants, also across a shadow root. The nearest registered root receives each operation. A second registration on one root replaces the first. The call returns a function that removes that registration, if it is still current. A page can remove its observer before a session or page change.

The observer receives an array of records after the observed operation returns, in completion order. The records and the array are frozen. The callback has no return value that the kit uses. If the callback throws or gives a rejected promise, the operation and its result stay the same. A callback must not change the UI or call the host service. The kit does not report operations that occur synchronously during its call.

## Records

Each record has exactly three keys:

| Key | Content |
| --- | --- |
| `phase` | One of the six phase codes below |
| `code` | One of the result codes of that phase |
| `duration_ms` | The time from the start to the end of the operation, from the monotonic clock, rounded up to a whole millisecond and capped at 60000 |

There is no identifier, timestamp, path, error text, component name, URL, reference, argument, field name, value or element in a record. A host cannot give a custom phase or result code. An unknown phase or code produces no record. The record has no content from the fill, request, receipt, validation errors or application state.

| Phase | Codes | Meaning |
| --- | --- | --- |
| `render` | `rendered`, `refused`, `failed` | The element showed the content, showed a contract refusal, or its render failed. |
| `validation` | `valid`, `invalid`, `failed` | The operation passed its check, returned a refusal, or failed during the check. |
| `action` | `pending`, `stalled`, `blocked`, `canceled`, `failed` | A request waits for a receipt, waits beyond its receipt time, was held before dispatch, was canceled, or failed to send. None of these codes proves a successful action. |
| `receipt` | `done`, `refused`, `ignored`, `absent` | A matched authoritative receipt has `ok: true` or `ok: false`, an invalid or late receipt has no effect, or no receipt came back in the wait time. |
| `update` | `applied`, `deferred`, `stale`, `refused`, `failed` | An update applies, waits for a pending receipt, is older than the current update, is refused, or fails. |
| `interaction` | `base`, `proposed`, `changed`, `invalid`, `pending`, `stalled`, `refused`, `stale`, `base-changed`, `canceled`, `blocked` | A field shows its closed state, the separate base mark changes, or a person cancels or cannot make an interaction. |

The action remains pending without an authoritative receipt. A positive check of a receipt shape or a dispatch without an exception gives no `receipt/done` record. A direct local refusal before dispatch gives `action/blocked`. A matched negative receipt gives `receipt/refused`. A receipt that arrives after cancel or has a wrong key or ID gives `receipt/ignored`. A missing receipt gives `receipt/absent` when the element shows its stalled exits. A valid receipt that arrives after a wait can still give `receipt/done` or `receipt/refused`.

## Limits

Each observer has a buffer of 64 records, one delivery microtask at a time, and no persistent record store. A full buffer drops subsequent records until delivery. Removal or replacement drops undelivered records. A record started before removal or replacement cannot go to the new observer. A lookup inspects at most 128 ancestors. A missing callback or a clock failure gives no record. No operation waits for the callback or its promise. A host selects its own retention policy for delivered records.

The duration measures the local operation. A host measures the full UI workload independently for the overhead comparison. A callback has no authority to admit an action, acknowledge a receipt or change the displayed state.
