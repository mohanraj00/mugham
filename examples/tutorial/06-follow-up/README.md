# Step 6. A follow-up from a row

## Goal

Let a person ask about a loan directly from its row.

## Concept

A [follow-up](../../../docs/book/glossary.md#follow-up) is a question a person starts from content on the page. The page sets the words in a [template](../../../docs/book/glossary.md#template). The row supplies the value for each named place in the template. The thread marks the title as a row value so a person can see where those words came from.

Read more in [A follow-up from a row](../../../docs/book/14-a-follow-up-from-a-row.md).

## Code to write

In the module script of `loan-desk.html`, replace the line that imports from `mugham` with this line.

<!-- source: index.html -->
```js
import { bindFollowUp, bindSource, defineThread, mount, onAction } from 'mugham';
```

Add the binding immediately before `mount('table', {`. A follow-up binding applies to the element and the content in it. The table uses the register's binding to check the row control. The thread uses its binding to make the message. The kit checks the **Ask** click and sends `mu-follow-up` only for a person's click. A script call to `click()` sends no follow-up. The listener passes the event details to the thread.

<!-- source: index.html -->
```js
const questionBinding = { label: 'Ask', template: 'Explain the loan for {title}.' };
bindFollowUp(register, 'explain-loan', questionBinding);
bindFollowUp(thread, 'explain-loan', questionBinding);
register.addEventListener('mu-follow-up', (event) => thread.followUp(event.detail));
```

In the table fill, add this line immediately before `label: 'Loan register',`. The ID and label must agree with the binding. The fill asks for a control. The page owns the words of the question.

<!-- source: index.html -->
```js
  follow_up: { followUp: 'explain-loan', label: questionBinding.label },
```

Set the checkpoint button's `data-checkpoint` to `6` and its text to **Check step 6**.

## Expected result

Save and reload. In the register, select **Ask** on the Tide tables row. On a narrow screen, scroll across the table to reach the button. Scroll up to **Loan conversation**. The thread sets the writer to **Person** for each follow-up and uses **Follow-up** as the heading. It shows `Explain the loan for Tide tables.` and marks **Tide tables** as the title from the row. This page sends no reply.

## Break it

In `follow_up`, replace `followUp: 'explain-loan'` with `followUp: 'explain-title'`. Save and reload. The page did not bind that ID, so the kit refuses the table.

```text
This content did not show because it did not match the rules of the application.
Ask for this content again. If the refusal shows again, tell the owner of the application.
```

Open **Technical details**.

```text
table: data.follow_up.followUp: no follow-up has this id above this element
```

Restore the ID, save and reload.

## Checkpoint

Select **Ask** on a row of the current register page. Then select **Check step 6**. The checkpoint asks you to use the row control if the message is missing. After you add a message, it checks the writer, question and marked title. A second check reads the same message.

## Full solution

Compare your page with the [full solution](index.html).

You can now give a row its own question and keep the words of the page distinct from the value of the row.
