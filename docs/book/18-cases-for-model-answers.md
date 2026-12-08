# Chapter 18. Cases for model answers

The loan desk can accept one answer and refuse another. The developer can see the result by opening chapter 17 and pressing each button. When the policy or contract changes, the developer needs to check the same answers against the same question again. A visual check helps with the page, but it takes a separate check to tell which rule an answer broke or which required part it left out.

For example, a tree may be a valid arrangement of one card and one table and still omit the due column. The kit can decide whether the tree fits the page. The developer must decide what a useful answer to this question contains. Record that decision in a case so that the two checks can run together.

## Set the checks before you score an answer

A [case](glossary.md#case) gives a question, a level of control, a policy, the available binding information and a list of checks. This desk asks for the due dates and an open loan count. The policy permits the same stack, card and table that the page permits. The case also requires an answer to name the open count and both source columns. The case can fail an answer that uses only permitted fields but leaves out information the question needs.

The [case runner](glossary.md#case-runner) reads the case and starts the command you give it. It sends the question, level, policy and binding information to the command on standard input. The command gives one JSON value on standard output. The request omits the checks, any example answer and the tool names of action bindings. The command can return a saved answer, as in this lesson. The runner does not need a model.

The Compose check in the runner calls `validateCompose` from the kit in the same checkout. It can check the contract and the declaration without the browser. The runner gives that check a placeholder for each bound value, because the output names the binding. The case does not carry the displayed figure or any register rows. Other checks count components or look for the declared binding names and columns. The runner cannot confirm whether the page's source returned rows or whether a person found a real button.

## Use the case with two fixed outputs

Keep the same question and checks for both answers. In the [case file](../../examples/book/18-cases/loan-answer.json), the `policy.areas` list matches the Compose areas of chapter 17. The `bindings` object gives the count label and meaning and the list of columns. This is the binding information the command needs to write the answer. The seven checks include both the kit's tree check and the case's requirements.

<!-- source: examples/book/18-cases/loan-answer.json -->
```json
{
  "case": 1,
  "name": "loan-answer",
  "level": "compose",
  "prompt": "Which dates are the loans due, and how many loans are open?",
  "policy": {
    "areas": [{
      "name": "loan-answer",
      "allow": ["stack", "card", "table"],
      "children": { "stack": ["card", "table"] },
      "max_depth": 2,
      "max_nodes": 3,
      "width": "narrow",
      "bound": { "fact.value": ["open-count"] }
    }],
    "fixed": ["source-note"]
  },
  "bindings": {
    "values": {
      "open_count": { "label": "Open loans", "meaning": "open-count", "unit": "loans", "subject": "This desk" }
    },
    "sources": { "loans": { "columns": ["title", "due"] } }
  },
  "checks": [
    { "check": "kit-compose" },
    { "check": "format" },
    { "check": "policy" },
    { "check": "bindings" },
    { "check": "rules" },
    { "check": "values", "require": ["open_count"] },
    { "check": "sources", "require": { "loans": ["title", "due"] } }
  ]
}
```

Start `18-fixed-answer.mjs` with this import so the command can read the request from standard input.

<!-- source: examples/book/18-fixed-answer.mjs -->
```js
import { readFileSync } from 'node:fs';
```

Copy the two JSON imports for `accepted` and `refused` from the chapter 17 page script, then read the request. The command argument selects one of those trees. It writes that tree as JSON and does no other work. This keeps the answer fixed while you compare the results of the checks.

<!-- source: examples/book/18-fixed-answer.mjs -->
```js
const request = JSON.parse(readFileSync(0, 'utf8'));
const variant = process.argv[2];
if (request.case !== 'loan-answer' || request.output !== 'compose' || !['accepted', 'refused'].includes(variant)) {
  throw new Error('Expected the loan-answer case and an accepted or refused fixture.');
}
process.stdout.write(JSON.stringify(variant === 'accepted' ? accepted : refused));
```

Run these [commands](../../examples/book/18-case-commands.txt) from the repository root. The first uses the accepted tree. The second uses the refused tree. Both point to the folder with the same case. The runner writes the report on standard output.

<!-- source: examples/book/18-case-commands.txt -->
```sh
python3 -B tools/run_cases.py --cases examples/book/18-cases --command "node examples/book/18-fixed-answer.mjs accepted"
python3 -B tools/run_cases.py --cases examples/book/18-cases --command "node examples/book/18-fixed-answer.mjs refused"
```

The first run passes the case and all seven checks and exits with code 0. The second run fails the case and exits with code 1. Its format, policy, layout rules and bound value checks pass. The kit and bindings checks report the undeclared column. The kit also reports the missing card title. The source check says `the tree does not show the column due of loans`. That line tells you what the question needed in addition to what the page permits.

## Read the scores next to the answer

A [case score](glossary.md#case-score) is the fraction of scored cases that pass. A [check score](glossary.md#check-score) is the fraction of scored checks that pass. The runner excludes skipped cases and checks from their respective scores. A case with a failed check fails even if its other checks pass. With one case per run, the accepted tree has a case score of 1 and the refused tree has a case score of 0. The refused tree passes four of seven checks, so its check score is 0.5714.

If the command gives no usable output, the runner gives that case the result `error`. It counts the case in the score even when there are no checks to score. Read the case result before you compare check scores across runs. Compare runs with the same cases and checks. The report gives the case set fingerprint so you can see whether the case files changed.

The [scores fixture](../../examples/book/18-case-scores.json) records the two measures from the reports. The book test runs both commands and checks that the file agrees with the actual reports. The scores are for these fixed trees.

<!-- source: examples/book/18-case-scores.json -->
```json
{
  "accepted": { "case_score": 1, "check_score": 1 },
  "refused": { "case_score": 0, "check_score": 0.5714 }
}
```

Copy the chapter 17 page to `18-loan-desk.html` and change the module path. Add the score section after the adaptive answer, as in the [full page](../../examples/book/18-loan-desk.html). The [script](../../examples/book/18-loan-desk.js) imports the chapter 17 script for the same controls. It imports the checked scores from the JSON file and displays them. This page lets you compare a view of each tree with the recorded result. It reads the fixture without running a command in the browser.

<!-- source: examples/book/18-loan-desk.html -->
```html
    <section aria-labelledby="score-heading">
      <h2 id="score-heading">Scores for the fixed answers</h2>
      <ul id="case-results"></ul>
    </section>
```

<!-- source: examples/book/18-loan-desk.js -->
```js
import './17-loan-desk.js';
import scores from './18-case-scores.json' with { type: 'json' };

const results = document.getElementById('case-results');
for (const [variant, { case_score, check_score }] of Object.entries(scores)) {
  const item = document.createElement('li');
  item.textContent = `Fixed ${variant} tree. Case score ${case_score}. Check score ${check_score}.`;
  results.append(item);
}
```

## Limits and common errors

A common error is to read a check score as if it were a case score. In the refused run, four checks pass. The report still gives the case result `fail`. The source requirement is one reason. The answer asks for a shelf instead of giving a due date, and the check for the due column fails. The book test compares both scores, the failed checks, and the exact source error. Read the check details before you decide which rule or which output to change.

A case only scores the checks it lists. Keep a case that should pass and a fixed answer that should fail to show what those checks cover. Use the [case format and report reference](../../cases/README.md) to add other questions and requirements. The [prompt cookbook](../cookbook/README.md) gives full system prompts and more cases for three products.

## What you know now

A case states what a question needs. The runner checks a fixed answer against that case, and its report tells you which checks passed.

[Chapter 19](19-tokens-and-scales.md) returns to the fixed answer and actions to show how the page and components share design choices.
