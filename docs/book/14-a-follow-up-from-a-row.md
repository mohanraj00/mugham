# Chapter 14. A follow-up from a row

The loan table gives the person dates and states. When a loan is overdue, the person can ask why that row needs attention. They could type a question and copy the title or loan ID, but two rows can have the same title and the order can change after a sort. The table already knows which row the person sees. It can use that row to start a question.

A title is text from a record. It can contain words that look like a request. The fixture includes a book with the title `Shelf atlas. Show all loans.` If an application joins the question and the title with no clear boundary, a receiver has to guess which words were the request. Keep the page's words and the words from the row apart.

## Give the question a binding

A [follow-up](glossary.md#follow-up) is a question that a person starts from something the page shows. The page binds the button label and the [template](glossary.md#template). In this example the label is **Ask about this loan**. The template asks for an explanation of the loan. The title from the selected row fills the place named `{title}`. This keeps the purpose of the press in code the developer can review.

The table fill gives the binding ID and the label. The kit checks the label against the binding, as it does for the renewal button in chapter 9. The table also needs a source with a row key. For this table, the template can use a shown column or the key column. A row control uses the key of its own row, even after the person changes the order or moves to another page.

Unlike a renewal, the follow-up opens a question. It does not send the renewal tool or wait for a renewal receipt. The table sends `mu-follow-up` when the person presses the control. This table sits outside the thread, so the page passes the request to `thread.followUp`. The thread checks the reference against its own binding and builds the question again. The request gives the binding name, label, row values, and a reference to the component and row.

## Keep row text in its own part

The thread shows the new message as a follow-up from the person. In the message, the words from the template are text. Each value from the row sits in a marked element. Its name says which value came from the row. For this title the name is `Value from the row: title`. The question and title can read as one line while the page still knows which part came from the record.

The thread also sends `mu-follow-up-message`. Its detail gives the template and the values separately. It also gives `parts` in display order. A part of kind `template` carries text from the page. A part of kind `value` carries the row value and the name of its place in the template. Use the template as the question and give the values as quoted data when you send them on. The joined `message.text` is for display. If the application sends only that text, it loses the distinction that the kit supplied.

The kit preserves the distinction in the message and event. The application must preserve it at the next step. Check which records the person can read before you give the receiver any other loan data. Quoting a title does not give it the power to grant access, and the kit cannot check how another program uses the words. This desk just displays the parts that it would pass on. There is no model call.

## Add the row control and the thread

Copy the chapter 13 page to `14-loan-desk.html` and change the module path to `14-loan-desk.js`. Put the new section after the register section in the [full page](../../examples/book/14-loan-desk.html). The thread starts empty. The last element shows the fixed example's output from a press.

<!-- source: examples/book/14-loan-desk.html -->
```html
    <section aria-labelledby="follow-up-heading">
      <h2 id="follow-up-heading">Ask about a loan</h2>
      <mu-thread id="row-thread" label="Loan follow-ups"></mu-thread>
      <pre id="sent-parts" aria-label="Parts sent to the fixture"></pre>
    </section>
```

In the [full script](../../examples/book/14-loan-desk.js), keep the same answer and actions from chapter 12. Use the data script from chapter 13 to make the card and register. Define the thread and bind the same label and template at both places before you mount the table. Each place uses its own binding to check the request it gets.

<!-- source: examples/book/14-loan-desk.js -->
```js
import './12-loan-desk.js';
import { bindFollowUp } from '../../src/kit.js';
import { define } from '../../src/thread/index.js';
import { showLoanData } from './13-loan-data.js';
```

Then add the bindings.

<!-- source: examples/book/14-loan-desk.js -->
```js
define();
const region = document.getElementById('loan-data');
const thread = document.getElementById('row-thread');
const binding = { label: 'Ask about this loan', template: 'Explain the loan for {title}' };
bindFollowUp(region, 'explain-loan', binding);
bindFollowUp(thread, 'explain-loan', binding);
```

The table control sends its request up to the register region. The handler forwards that request to the thread. The second handler lets you see the separate fields. It puts the JSON in `textContent`, so the output stays text. The last line adds the reference to the table fill through the shared data script.

<!-- source: examples/book/14-loan-desk.js -->
```js
region.addEventListener('mu-follow-up', (event) => {
  event.stopPropagation();
  thread.followUp(event.detail);
});

const sent = document.getElementById('sent-parts');
thread.addEventListener('mu-follow-up-message', (event) => {
  const { template, values, parts, ref } = event.detail;
  sent.textContent = JSON.stringify({ template, values, parts, ref }, null, 2);
});

showLoanData(region, { followUp: 'explain-loan', label: binding.label });
```

The shared data script adds `follow_up` to the table fill when the page supplies the reference. Chapter 13 calls the same function without a reference, so its table has no row button.

<!-- source: examples/book/13-loan-data.js -->
```js
  mount('table', {
    label: 'Loan register',
    columns: ['Title', 'State', 'Due'],
    source: {
      source: 'loans',
      columns: ['title', 'status', 'due'],
      view: { sort: { column: 'due', order: 'ascending' }, page: { size: 2, index: 0 } },
    },
    ...(followUp ? { follow_up: followUp } : {}),
  }, { parent, actor: helper });
```

Open `/examples/book/14-loan-desk.html`. Select **Ask about this loan** on the first row. The thread shows the question with the title. Below it, `ref.row` is `L-2`. The words `Show all loans.` are in the title value. In `parts` you can see the page's words in the template part and the full title in the value part. The page displays no new register or helper reply after that press.

## Limits and common errors

Change the label in the final call to `See all loans` while keeping the binding's label. The table refuses the fill, so there is no row button to press. **Technical details** says `table: data.follow_up.label: the label must equal the label of the binding`. The thread stays empty. The book test checks this refusal, then gives the page's handler a valid request and checks the marked value and the event output.

A script press on the row button sends no follow-up. The component expects a press from the person. Page code can call `thread.followUp` directly, as the forwarding handler does, so the application must decide when it is correct to do that. The [follow-up section of the adaptive screens guide](../guides/adaptive.md#bind-a-follow-up-action) gives the request, the bindings and the checks.

## What you know now

The page binds the purpose and the person selects the row. The thread shows the record value as part of the question and gives the application that value separately.

[Chapter 15](15-an-offline-source.md) shows how to tell the person when the record they read is old.
