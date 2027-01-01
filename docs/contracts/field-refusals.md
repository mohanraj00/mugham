# Field refusals (draft for #357)

The receipt of a pending request can give an optional `fields` list when `ok` is `false`. This adds the reason at the field to the existing status of the action. It gives no new receipt success rule. The current key and ID match rules apply before the receipt changes state.

| Member | Rule |
| --- | --- |
| `fields` | A list of 1 to 20 entries, with no repeated field address |
| `field` | The name of a form field of the sent request, or `{ row, column }` for the cell of a grid request |
| `code` | A text in the contract `name` format, with 1 to 40 characters |
| `message` | A text of 1 to 200 code points |

Each entry has these three keys. A grid address has exactly `row` and `column`. The kit compares the two values separately. It does not join them with a separator that a key can contain.

The form name and each grid key have the catalog's short text limit of 40 characters. The lower-level action binding can accept a longer name or key. Such a request keeps the ordinary receipt rules with no field snapshot. A receipt with a field list still requires a complete trusted snapshot.

The allowed addresses come from the submitted editable fields that the person saw. The form uses the names of the fields it sent. The grid uses its sent row and column. A fixed argument, an unsent field, another grid cell and a later edit do not add an address to that request.

An invalid list, an unknown address, a repeated address or a list on a positive receipt causes the receipt to be refused in full. The action keeps its pending state. A receipt without `fields` has the current behavior. The validator in `src/field-refusals.js` copies a valid list and freezes its entries. It gives `undefined` for an omitted list and `null` for a refused list. The direct action path checks the list with the sent addresses and the existing receipt match. A retry keeps the same address snapshot. The action state exposes the checked list as `fieldRefusals`. A receipt with a list and no trusted snapshot is refused. The queue snapshot persists in the proposed record version 3.

The editable form, the form card and the data grid show the list in the same way:

- The field shows `Not done`, the message and then the code as text, for example `Not done: Shelf codes go from A1 to F9. Code: range.` The code has the same form as the code of a refused action in the status. The accessible description of the field has the same text.
- A sent field that the list does not name shows no reason. Its draft stays `changed`. A later receipt with a list replaces the reasons of an earlier one.
- The status of the form or the grid keeps the message of the receipt.
- The focus goes to the first refused field in the order of the form, also if the list has a different order. In a form card, it goes to the value button of the line. In a grid, it goes to the cell.
- A reason applies to the sent draft. If the person edited a field after the send, the field keeps its own state and does not get the focus. If an editor is open in the grid, the focus stays in the editor, because a move of the focus would end the edit.
- A receipt with no list keeps the earlier behavior: each sent field gives the message of the receipt, and the focus does not move.

The transport and queue must carry the list without changing it. A rejected record after a restart must have the same validated list. The queue must validate it against the sent addresses before it accepts the receipt. The queue stores a nonempty sent-address snapshot as local metadata in the proposed record version 3. It checks the address shape and agreement with the arguments before adoption, reattaches the snapshot to the reconstructed request and gives the checked list to the caller. The store keeps the snapshot of the checked request. The service cannot enlarge it. A store that changes a structurally valid snapshot changes the recorded request; the service still owns authorization. Records of versions 1 and 2 cannot acquire a snapshot from the service; a field list on such a request leaves it pending. A rejected record without a live element keeps its checked fields, and the queue entries give them after restart. The existing principal, dismissal and retention rules apply. The record version and its contract need level 1 owner acceptance. A receipt body still has the existing transport byte limit until its contract changes.

Each message and code stays data. The UI observer of #399 can give only its fixed result code, no field address, reason code or message from this list.
