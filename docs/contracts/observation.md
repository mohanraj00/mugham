# UI observation (draft for #399)

This is a proposed host contract. The `observeUI` export is experimental in both the kit module and the one-file entry module. The observer is in `src/observation.js`. It covers the fill validation and the rendering of each element, and the action, receipt and field paths of the elements in [Connected paths](#connected-paths). The browser cases are in `tests/browser/observation.html`, and `tests/browser/observation.mjs` runs the paired comparison.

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

A receipt that the kit makes because the try did not leave the device is not an answer of the service. It gives `action/blocked` and no receipt record. The sources are: no handler takes the action, a full or closed offline queue, a failed write to its store, an action that the send function stopped, and an action that is too old before its first try. If the action is too old after a try, the outcome is unknown to the kit and the record stays `receipt/refused`.

A failure of an earlier try gives no record when a later try is current. An approval queue gives one receipt record for one receipt, not one for each of its controls. A `hold`, `noReceipt` or `cancel` call that changes nothing gives no record and reads no clock.

The dispatch observation checks that its same try is still waiting after the dispatch and the microtasks that the dispatch scheduled. A local refusal during those steps gives no `action/pending` for that try. If an immediate receipt already settled the try, the receipt record gives its outcome. The action duration includes this pending check.

## Connected paths

| Element | Phases |
| --- | --- |
| Each element with a fill | `validation` and `render` of the fill |
| `action-button`, `approval-queue` | `action` and `receipt` |
| `editable-form` | `action`, `receipt` and `update`, `validation` of a submit, and `interaction` of each field |
| `form-card` | `action`, `receipt` and `update`, `validation` of a saved line and of a submit that cannot go out, and `interaction` of each line |
| `data-grid` | `update`, `action` and `receipt` of each sent cell, `validation` of a saved cell, and `interaction` of each cell |
| `upload` | `action` and `receipt` of each file, and `validation` of each selection of files. A file has no field state, so there is no `interaction` |

A field gives an `interaction` record only when its displayed state changes. A field that renders at `base` gives no record, so a mount of a long form does not fill the buffer. A new rendering of a field with a different state gives that state again. The page mark `base-changed` gives one record for each accepted call. In a form card and a grid, a person who closes an editor with Cancel or Escape gives `interaction/canceled`. An attempt to edit a read-only cell, or a line of a pending card, gives `interaction/blocked`.

In a grid, a positive receipt for an earlier value of a cell with a newer change gives `receipt/stale`. A change that a view holds because it is not current ([freshness](freshness.md)) gives `action/blocked` one time.

The calls `update` of a form, a form card and a grid, and `updateValues` of a surface or a mounted element, give one `update` record for each call. `applied` shows that each value applies now. `deferred` shows that one or more values wait for a receipt. When these values apply after the receipt or the cancel, the element gives one more `applied`. `stale` is a late sequence, and `refused` is a call with an error. A choice of the person gives the new field state and no `update` record. A follow-up and a skipped question give no record of their own. Each other element gives only the `validation` and `render` records of its fill.

## Limits

Each observer has a buffer of 64 records, one delivery microtask at a time, and no persistent record store. There are at most 64 deferred dispatch checks per observer. Each check has its own microtask, so it runs after the local refusal of the same dispatch, also with several dispatches in one task. Each deferred check ends on its microtask or is discarded on removal or replacement. A full buffer drops subsequent records until delivery. Removal or replacement drops undelivered records. A record started before removal or replacement cannot go to the new observer. A lookup inspects at most 128 ancestors. A missing callback or a clock failure gives no record. No operation waits for the callback or its promise. A host selects its own retention policy for delivered records.

The duration measures the local operation. For a state change, it measures the update of the display after the kit accepts the change. A host measures the full UI workload independently for the overhead comparison. The comparison of this repository ran 60 pairs of the 12 cases on 2027-01-01, in headless Chrome 159 on a shared Linux computer with a 2.1 GHz processor. The p95 of the workload was 69.7 ms with no observer and 69.0 ms with one (-1.0%). Without the three cases that wait for a timer, it was 18.4 ms and 19.0 ms (+3.3%). The clock of the page has steps of 0.1 ms, so the numbers of one short case show mostly noise. A callback has no authority to admit an action, acknowledge a receipt or change the displayed state.

The release distribution is at the published tag. A normal source change does not keep distribution files in the development tree, as [decision 0015](../decisions/0015-one-file.md#release-location) specifies.
