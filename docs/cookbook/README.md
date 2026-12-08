# Prompt cookbook

Use these prompts to make screen data for synthetic applications. Each chapter gives a system prompt, the bounds of the page, sample questions, and example answers. It also shows how to correct a refused answer. See the [adaptive screens guide](../guides/adaptive.md) for the rules of Fill, Arrange, and Compose. If you are new to the kit, do the [tutorial](../../examples/tutorial/README.md) first.

## Use a prompt

1. Copy the full system prompt into the system instruction field of any chat model. In a chat with only a message field, put the prompt at the start of the chat.
2. Send a question from the chapter as the next message.
3. Start the example server from a checkout as the chapter shows. Open the try-it page and paste the JSON answer in **Model output**. Select **Render answer**.
4. If the page refuses the output and shows a correction message, send that message to the model in the same chat. Ask for the full JSON object again. Paste the new answer and render it.

You can also select a question and use **Load sample** to try an example without a model.

## Use an answer in your own page

The one-file kit comes with release 1.3.0. Use the pinned CDN stylesheet and import map with both integrity values from the [include guide](../guides/one-file.md#use-the-one-file-kit). The guide gives the necessary browser versions. You can use these files without a checkout.

Save the [full Library desk page](../../examples/cookbook/own-page.html). The repository file maps `mugham` to the source module. Only the head is different. Replace the two local stylesheets, the import map, and the example frame script with the CDN include.

Import the kit from `mugham` and define its elements.

<!-- source: examples/cookbook/own-page.html -->
```js
import { bindSource, correction, defineComponents, surface } from 'mugham';

defineComponents();
```

Bind the checked rows with `bindSource`. The answer uses the source name and column names to select rows from the application.

<!-- source: examples/cookbook/own-page.html -->
```js
bindSource(desk, 'loans', {
  columns: [
    { name: 'title', type: 'text' },
    { name: 'due', type: 'date' },
    { name: 'status', type: 'enum', values: ['open', 'overdue'] },
  ],
  rows: [
    { title: 'Rain Clocks of Fern Hollow', due: '2026-11-25', status: 'overdue' },
    { title: 'Lantern Seeds of the Salt Marsh', due: '2026-11-20', status: 'overdue' },
    { title: 'Moth Paths under Blue Slate', due: '2026-12-18', status: 'open' },
  ],
});
```

Declare the Compose area and its limits with `surface`. The page gives the actor and keeps the account notice in a fixed region.

<!-- source: examples/cookbook/own-page.html -->
```js
const screen = surface(desk, {
  compose: [{
    name: 'desk-overview', allow: ['stack', 'tabs', 'card', 'table'],
    children: { stack: ['card', 'tabs'], tabs: ['table'] },
    max_depth: 3, max_nodes: 5, width: 'narrow',
    bound: { 'fact.value': ['overdue-count'] },
  }],
  fixed: ['desk-info'],
  sources: { loans: ['title', 'due', 'status'], holds: ['title', 'state'] },
  values: { overdue_count: { label: 'Overdue loans', meaning: 'overdue-count', value: '2' } },
  actor: { type: 'agent', id: 'desk-helper', name: 'Desk helper' },
});
```

Parse the answer as JSON and give it to the kit. If the kit refuses the answer, show its correction message as text.

<!-- source: examples/cookbook/own-page.html -->
```js
function renderAnswer(text) {
  let answer;
  try {
    answer = JSON.parse(text);
  } catch {
    message.textContent = 'The answer is not valid JSON. Give one JSON object.';
    message.hidden = false;
    return;
  }
  const errors = screen.compose(answer);
  message.textContent = correction(errors) || errors[0]?.message || '';
  message.hidden = !message.textContent;
}
```

The page uses the fixed answer to `Show my overdue loans with the earliest due date first.` It shows only Compose answers. A prompt can also give a Fill, for example when it declines a request, or an Arrange answer. The [try-it module](../../examples/cookbook/cookbook.js) shows how to select the level. Call the model on the application server and pass the returned text to `renderAnswer` at run time.

## Products

- Use product facts to explain loans and bind checked account data. [Library desk](01-library-desk.md)
- Ask for confirmation before a departure change. [Trip planner](02-trip-planner.md)
- Show one source as a chart and a table, with two checked totals. [Home energy monitor](03-home-energy.md)
- Group work orders in a wide area and show the parts and schedule. [Field service desk](04-field-service.md)
- Choose between two regions or keep the default view. [Recipe and meal planner](05-meal-planner.md)

## Sample outputs

Each sample output is a written example. Codex with the model gpt-6.2-sol wrote the outputs together with the prompts and the tests on 8 December 2026. No run of a system prompt on a model made them. Thus they show the form of a good answer. For the answers that a model gave, see [One model run](#one-model-run). The examples and the page data are synthetic. The tests check the examples against the current kit contracts.

The tests compare the sample sentences with product facts and binding text. A model can express the same facts in other words.

## One model run

On 8 December 2026, the model gpt-6.2-sol answered the question of each cookbook case one time. Each question had a new Codex session (codex-cli 0.169.0, medium reasoning effort) in an empty folder. The session got the system prompt and the question in one message. It used no tool. The case runner `tools/run_cases.py` scored the raw answers, with no correction and no second try.

| Product | Passed cases | Cases |
|---|---|---|
| Library desk | 7 | 8 |
| Trip planner | 7 | 7 |
| Home energy monitor | 6 | 7 |
| Field service desk | 6 | 7 |
| Recipe and meal planner | 8 | 8 |
| Total | 34 | 37 |

The output check of the try-it page accepted all 37 answers. Each of the three failed cases expects a table that starts with a sort by day or by due date. The question does not name a sort order, and the model gave no sort. If your page needs an order, name it in the question or in the prompt.

The [record of the run](model-run.json) has each raw answer and each result.

This run has limits:

- It is one run of one model. A second run, a different model or a changed contract can give a different result.
- The same model wrote the prompts and the cases.
- Codex adds its own instructions to a session. Codex possibly also read a user instruction file on the computer. That file has rules for file locations and tools, and no text about the kit.
- The cases check the structure, the bindings and some words. They do not check each sentence of an answer.

## Security

The prompt is not a security control. The surface checks the output, and the application checks the authority of the person to read data or use an action.
