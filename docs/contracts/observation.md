# UI observation (draft for #399)

This is a proposed host contract. The `observeUI` export is experimental in both the kit module and the one-file entry module. The observer is in `src/observation.js`. The source observes fill validation and rendering, and the direct action element receipt path. The grid, upload, field interaction and mounted update paths need further integration with #356, #357 and #359. The generated export surface and direct action browser cases have checks. The complete paired browser workload and overhead run are pending.

## Page API

`observeUI(root, observer)` installs an optional observer on a page element. The kit reports operations on that root and its descendants, also across a shadow root. The nearest registered root receives each operation. A second registration on one root replaces the first. The call returns a function that removes that registration, if it is still current. The page calls the removal function when it disposes of a registered root or before a session or page change. If a root disappears with no removal call, the weak root entry can disappear but the fast-path count can stay conservative. A later operation then makes at most the bounded ancestor lookup. With no matching observer, it reads no clock and makes no record.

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
| `action` | `pending`, `stalled`, `blocked`, `canceled`, `failed` | A request waits for a receipt, waits beyond its receipt time, was held before dispatch, was canceled, or the dispatch or service call failed. A failed service call leaves the receipt unknown and the action stalled. None of these codes proves a successful action. |
| `receipt` | `done`, `refused`, `stale`, `ignored`, `absent` | A matched authoritative receipt shows Done or Not done. A positive receipt confirms an earlier draft but the current draft stays open. An invalid or late receipt has no effect, or no receipt came back in the wait time. |
| `update` | `applied`, `deferred`, `stale`, `refused`, `failed` | An update applies, waits for a pending receipt, is older than the current update, is refused, or fails. |
| `interaction` | `base`, `proposed`, `changed`, `invalid`, `pending`, `stalled`, `refused`, `stale`, `base-changed`, `canceled`, `blocked` | A field shows its closed state, the separate base mark changes, or a person cancels or cannot make an interaction. |

The action remains pending without an authoritative receipt. A positive check of a receipt shape or a dispatch without an exception gives no `receipt/done` record. If a local refusal proves that the first try did not leave the device, the observer gives `action/blocked`. A thrown or rejected service call gives `action/failed`, and the action stays pending when the outcome is unknown. An invalid response gives no accepted receipt and the action stays pending. A matched negative receipt gives `receipt/refused`. A receipt that arrives after cancel or has a wrong key or ID gives `receipt/ignored`. The `onAction` path also gives this code when it discards a returned result other than null or undefined before delivery to the element because the receipt check fails or the action is no longer pending. A wrong response that leaves the current action stalled also gives `receipt/absent`. A result after cancel does not start a new wait. A missing receipt gives `receipt/absent` when the element shows its stalled exits. A valid receipt that arrives after a wait can still give `receipt/done` or `receipt/refused`. When an accepted positive receipt is for an earlier draft, the action reopens and the observer gives `receipt/stale`. It gives no `receipt/done` for the current draft.

The dispatch observation checks that its same try is still waiting after the dispatch and the microtasks that the dispatch scheduled. A local refusal during those steps gives no `action/pending` for that try. If an immediate receipt already settled the try, the receipt record gives its outcome. The action duration includes this pending check.

## Limits

Each observer has a buffer of 64 records, one delivery microtask at a time, and no persistent record store. There are at most 64 deferred dispatch checks and one microtask for those checks per observer. Each deferred check ends on that microtask or is discarded on removal or replacement. A full buffer drops subsequent records until delivery. Removal or replacement drops undelivered records. A record started before removal or replacement cannot go to the new observer. A lookup inspects at most 128 ancestors. A missing callback or a clock failure gives no record. No operation waits for the callback or its promise. A host selects its own retention policy for delivered records.

The duration measures the local operation. A host measures the full UI workload independently for the overhead comparison. A callback has no authority to admit an action, acknowledge a receipt or change the displayed state.

The release distribution is at the published tag. A normal source change does not keep distribution files in the development tree, as [decision 0015](../decisions/0015-one-file.md#release-location) specifies.
