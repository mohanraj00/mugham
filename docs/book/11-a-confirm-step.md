# Chapter 11. A confirm step

A person selects **Renew** in the loan desk. That press is enough to send the request in the previous step. Suppose the person opened the desk to check the date, moved through the controls with the keyboard and pressed Renew by mistake. The service can change the return date before the person notices. Canceling the wait at that point cannot undo the request. The person needs a chance to see what will change while the request is still on the page.

## Ask for the decision before sending

A [confirm step](glossary.md#confirm-step) gives the person the proposed change and a choice. The first press opens the step. The next press can accept it or close it. Put the step before any request leaves the page. This is the time when **Cancel** can mean that the desk did not ask the service to do anything.

Use the message to identify the target and the effect of the action. `Are you sure?` asks for a decision but gives the person no details to check. The desk says `Renew Tide tables for 14 more days?` A person can see which book will renew and by how much. The accept label is `Confirm renewal`. It names the action the person is about to send.

The page supplies both texts in the [action binding](glossary.md#action-binding). The same code that fixes the loan ID and tool fixes what the confirm step says. This keeps the question about the renewal in the binding for that loan. The button's fill still gives `Renew` as the label for the first press. The confirm message and accept label belong to the binding.

## Follow the two presses

With the `confirm` option set, the kit opens a group with the message and two controls. It puts [focus](glossary.md#focus) on **Cancel**. You can use the keyboard to move from Cancel to **Confirm renewal**. You can also press Escape while focus is in the group to close it. The kit sends the `mu-action` event only when the person accepts. The handler still uses the service and the receipt rules from chapter 10.

<!-- diagram -->
```text
Person selects Renew
         |
         v
Kit shows the page's confirmation message and focuses Cancel
         |
         +--> Cancel or Escape: close the step, send no request
         |
         +--> Confirm renewal: close the step, show Pending, send the request
```

When a person selects Renew, the kit shows the confirmation message from the page and puts focus on Cancel. Cancel or Escape closes the step without sending a request. Confirm renewal closes the step, shows Pending and sends the request.

You can tell the difference between the `confirm` and `pending` states by asking whether the current request has left the button. During `confirm`, the handler has not run for that request. The person can still decide. During `pending`, the request can already have reached the service. The desk waits for its receipt. Keeping these states separate lets you explain what can still be canceled at each point.

## Add the confirm step to Renew

Copy the chapter 10 files to `11-loan-desk.html` and `11-loan-desk.js`. Change the module path in the [full page](../../examples/book/11-loan-desk.html). Keep the event list so you can see when a request reaches the fixture.

<!-- source: examples/book/11-loan-desk.html -->
```html
  <script type="module" src="11-loan-desk.js"></script>
```

In the [full script](../../examples/book/11-loan-desk.js), add `confirm` to the existing `binding`. Keep `Renew` in the button fill and the outer `label` of the binding. The inner `label` is for the accept control. The handler and receipt fixture stay the same, so you can see the effect of changing the binding alone.

<!-- source: examples/book/11-loan-desk.js -->
```js
  confirm: {
    message: 'Renew Tide tables for 14 more days?',
    label: 'Confirm renewal',
  },
```

Open `/examples/book/11-loan-desk.html` and select **Renew**. You see the question and two controls. While the step is open the event list is empty. Select **Cancel**. The question closes, Renew is ready to use again, and the list stays empty. If you open the step again and press Escape from the group, you get the same result.

A second press on the original Renew control while the group is open does not send the request. The kit waits for the control that accepts the question. If the page changes a bound session, the kit closes the open step. This lets the person stop on the first press and read the question, even if they press the original control twice by mistake.

Open the confirm step once more and select **Confirm renewal**. The list now shows that request 1 reached the service. The fixture still loses the first reply, so the state becomes `Pending: No receipt came back.` Select **Retry** to get the stored receipt. Retry sends another attempt of the renewal that the person already accepted, with the same key. It does not open a new confirm step. When the receipt comes back, the button shows Done.

## Limits and common errors

Do not put `confirm` in the fill. It belongs to the binding. Set the top-level `label` of the binding to `Renew` and set `confirm.label` to `Confirm renewal`. If you change the outer label alone to `Confirm renewal`, the button input still says `Renew`. The element then refuses the same label mismatch that chapter 9 showed.

The confirm step gives the person a choice before sending. The service must still check the loan and the person who requests the operation. It can refuse the request if the loan cannot be renewed. The kit then shows the outcome of that receipt. The [catalog's confirm step](../../catalog/README.md#the-confirm-step) gives the rules for the binding and controls.

## What you know now

The page can ask the person to decide before the first request goes out. Cancel or Escape at that point sends no request. Confirmation sends the bound renewal, and the receipt still determines when the action is Done.

[Chapter 12](12-a-form-with-typed-edits.md) adds a form that records the kind of decision a person made when they changed a loan note.
