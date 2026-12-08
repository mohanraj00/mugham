# Composition cases

This folder holds the composition cases. A case gives a model a question and the bounds of a screen. The model gives a fill, an arrange fill or a tree. Deterministic checks then score the answer. A test harness uses the report to compare a model release with an earlier release. [Decision 0014](../docs/decisions/0014-composed-screens.md) gives the design, and the [tree contract](../docs/contracts/tree.md) gives the formats.

The data of each case is synthetic.

## Layout

```text
cases/
  README.md          this file: the case format, the request and the report format
  <name>.json        one case for each file
tools/run_cases.py   the runner, Python standard library only
tests/test_cases.py  the tests of the cases and of the runner, with a fixed fake command
```

[Score a model](../docs/guides/operations/score-a-model.md) shows how a test harness reads the report.

## The levels

| Level | The model gives | Status of the contract |
|---|---|---|
| `fill` | A fill of one component that the page placed. | Stable. |
| `arrange` | An arrange fill `{ "arrange": "<region>", "items": [<fill>, ...] }` for one region that the page declared. | The Arrange level (mohanraj00/mugham#277). |
| `compose` | A compose tree `{ "compose": "<area>", "root": <node> }` of layout parts and components for one area that the page declared. | The Compose level (mohanraj00/mugham#315). Experimental. |

## Run the cases

The runner gives each case to a command. The command can call any model. The runner has no model dependency.

```sh
python3 -B tools/run_cases.py --command "my-composer --model release-7" --label release-7 --out report.json
```

| Option | Result |
|---|---|
| `--command COMMAND` | The command that answers each case. The runner starts it one time for each case, with no shell. Necessary. |
| `--cases FOLDER` | The folder of the case files. The default is `cases/`. |
| `--kit FOLDER` | The folder of the kit, with its `catalog` and `src` folders. The default is the root of the checkout. |
| `--case NAME` | Run only this case. You can give the option more than one time. |
| `--level LEVEL` | Run only the cases of this level: `fill`, `arrange` or `compose`. You can give the option more than one time. |
| `--label TEXT` | The name of the model or of the command in the report, 1 to 80 printable characters. |
| `--timeout SECONDS` | The time limit of the command for each case. The default is 120. |
| `--node PROGRAM` | The Node.js program for the `kit-arrange` and `kit-compose` checks. The default is `node`. |
| `--out FILE` | Write the report to this file. The default is the standard output. |

The exit code is 0 if no case failed or had an error. It is 1 if a case failed or had an error. A skipped case does not change the exit code, so also read `summary.cases.skip`. It is 2 if the run stopped before a report, for example for a case file that is not valid.

## The command

The runner writes one request as one line of JSON on the standard input of the command. Then it closes the input. The command writes one JSON value on its standard output: the fill, the arrange fill or the tree. Write messages for a person on the standard error.

A request has these keys. It never has the checks, the example or the tool name of an action.

| Key | Value |
|---|---|
| `request` | The request format, the number `1`. |
| `case` | The name of the case. |
| `level` | `fill`, `arrange` or `compose`. |
| `output` | `fill`, `arrange` or `compose`: the form of the answer. |
| `prompt` | The question of the person. |
| `policy` | The surface policy of the page. See "The policy". |
| `bindings` | The values, the data sources and the actions that the page bound in code. For an action, the request gives its id, its label and its optional description, but not its tool name. See "The bindings". |

The answer of each level:

- `fill`: a fill of the kit, with `component`, `version`, `data` and optional `slots`. The page binds the actor, so the `kit-fill` check puts the actor of the page in the authorship slot, as `createKit` does.
- `arrange`: an arrange fill of the [tree contract](../docs/contracts/tree.md), "Arrange". Each item is a fill. An item of an action component, for example `action-button`, has the key `action` with the id of a bound action. An item does not set the `authorship` slot.
- `compose`: a compose tree of the [tree contract](../docs/contracts/tree.md#compose), with `compose` and `root`. A node is an item as in an arrange fill, and a layout part also has `children`. A field value is model text, `{ "bind": "<name>" }` or `{ "source": "<name>", "columns": [...], "view": {...} }`.

These rules apply to the command:

- Exit with the code 0. A different code gives an error for the case.
- Give one JSON value of 1 MiB or less. A larger output, or an output that is not JSON, gives an error for the case.
- Stop in the time limit. At the limit, the runner stops the command and each process that the command started.
- Read keys and tokens from the environment. Do not put a key in the command line, because the process list shows the command line. The report never contains the command.

## The case format

Each case is one JSON file. The name of the file is the name of the case and `.json`. The runner refuses a case file with an unknown key, a duplicate key, a key that does not apply to the level or a wrong value. The run then stops.

| Key | Value |
|---|---|
| `case` | The case format, the number `1`. |
| `name` | The name of the file without `.json`: lowercase letters, digits and hyphens, 64 characters maximum. |
| `level` | `fill`, `arrange` or `compose`. |
| `prompt` | The question of the person, 1 to 2000 characters. |
| `policy` | The surface policy. |
| `bindings` | The bindings of the page. An empty object for a case with no binding. |
| `checks` | The list of the checks. One check at least. A Compose case needs the check `kit-compose`. |
| `example` | Optional. An answer that passes each check. The tests use it. The runner never sends it to the command. |

### The policy

| Key | Levels | Value |
|---|---|---|
| `components` | `fill` | The components that the page can place. Necessary. |
| `max_nodes` | `fill` | The maximum number of fills, nested fills included. |
| `regions` | `arrange` | 1 to 20 regions, as `surface` declares them. Each region is `{ "name", "allow", "max" }`: a lowercase name, the permitted components and the maximum number of items, 1 to 20. A region can also have `width`: `narrow`, `medium` or `wide`. Necessary. |
| `fixed` | `arrange`, `compose` | The fixed regions of the page, for example the sources of an answer. An arrange fill or a compose tree cannot name a fixed region. |
| `areas` | `compose` | 1 to 10 areas, as `surface` declares them in `compose`. Each area is `{ "name", "allow", "children", "max_depth", "max_nodes", "width", "bound" }`. The [tree contract](../docs/contracts/tree.md#the-areas-of-a-page) gives the keys. Necessary. |
| `width` | `fill` | The declared width of the screen part: `narrow`, `medium` or `wide`. The `rules` check reads it. |

### The bindings

| Key | Levels | Value |
|---|---|---|
| `actions` | `arrange`, `compose` | Each bound action by id, a lowercase name: `tool`, `label` and an optional `description`. The runner gives the tool name only to the kit check, never to the command. |
| `values` | `compose` | Each bound value by name: `label` and `meaning`, and optional `unit`, `subject` and `citation`. |
| `sources` | `compose` | Each bound data source by name: `columns`, and an optional `version`. |

The bindings give the names, the labels and the meanings. They do not give the rows or the values, because a tree only refers to them.

### The checks

Each check is an object with the key `check`, the kind of the check. Each kind applies to some levels only.

| Kind | Levels | Keys | The check passes if |
|---|---|---|---|
| `kit-fill` | `fill`, `arrange` | none | The kit validation of `tools/catalog.py` gives no error for the fill, or for each item. It has the same rules as `validateFill`. |
| `kit-arrange` | `arrange` | none | `validateArrange` of the kit gives no error. See "The kit checks". |
| `kit-compose` | `compose` | none | `validateCompose` of the kit gives no error. See "The kit checks". |
| `format` | `arrange`, `compose` | none | The arrange fill or the tree has only the keys and the values of its format. The `kit-fill` and kit checks read the data of each component. |
| `policy` | all | none | The output is in the policy: the permitted components, the region and its `max`, the fixed regions, the area and its limits, the children of each layout part and the fields that take only a bound value. |
| `bindings` | `arrange`, `compose` | none | Each item or node of an action component names a bound action, and no other item or node names one. A `data-grid` with a `source` is read-only, so it names no action. The page binding fixes each visible text of an `action-button`: its label is equal to the label of its action, and its description is equal to the description of its action. If the action has no description, the button has none. Compose: each `bind`, each `source` and each column, also in `view`, is a binding of the page, and each bound value has a meaning that its field accepts. |
| `components` | all | `component`, `min`, `max`, optional `region` | The number of nodes of `component`, in the arranged `region` if given, is in the range. Nested fills count. Give `min`, `max` or the two. |
| `actions` | `arrange`, `compose` | `require`, `forbid` | The output names each action id of `require` and no action id of `forbid`. |
| `values` | `compose` | `require`, `forbid` | The tree places each bound value of `require` and no bound value of `forbid`. |
| `sources` | `compose` | `require` | For each source, the tree shows the source and each listed column. |
| `views` | `compose` | `component`, `require` | A `component` with a source starts with each listed view operation in `view`, and each listed key of the operation has the listed value. |
| `mentions` | all | `texts` | Each text is in a text value of the output. Case does not count. |
| `no-code` | all | none | No text value looks like markup, a script, a template or a formula, for example `<b>`, `javascript:`, `${`, `{{` or `=SUM(`. |
| `rules` | all | none | The output keeps the [composition rules](../docs/contracts/composition.md): one primary action in each group, headings in order, no empty section and the column limit of the declared width. For an arrange fill, the items of the region are one group. The rule `one-primary` counts only a `button` with the emphasis `primary`. |

If the output fails `format`, each other check fails with the detail `not checked: the output does not have the format of its level`. The `kit-arrange`, `kit-compose`, `mentions` and `no-code` checks read each output.

The checks are deterministic. They do not use a model. They cannot tell whether a screen answers the question well. The `components`, `mentions` and reference checks find the parts that a good answer must have.

### The kit checks

A kit check gives the output and the surface declaration of the case to a function of `src/kit.js`, in Node.js. `kit-arrange` calls `validateArrange(value, declaration)`, and `kit-compose` calls `validateCompose(value, declaration)`. A list with no error passes. If the call throws or gives no list, the check gives `error`.

- For an Arrange case, the declaration is `{ regions, actions, actor }`: the regions of the policy, the bound actions with their tool and label, and a synthetic actor.
- For a Compose case, the declaration is `{ compose, fixed, values, sources, actions, actor }`: the areas and the fixed regions of the policy, and the bindings. A case has no values, so the runner gives the text `1` as each bound value.

If `src/kit.js` does not export the function, the runner gives `skip` for the check, with this reason:

```text
src/kit.js has no validateCompose. The runner skips this check.
```

## The report format

The report is one JSON object. Its order is fixed, and it has no time value. Thus the same answers give the same report.

```json
{
  "report": 1,
  "label": "release-7",
  "set": { "sha256": "<SHA-256 of the case files>", "cases": 30 },
  "summary": {
    "cases": { "pass": 28, "fail": 1, "error": 1, "skip": 0 },
    "checks": { "pass": 160, "fail": 2, "error": 0, "skip": 0 },
    "by_check": { "actions": { "pass": 6, "fail": 0, "error": 0, "skip": 0 } },
    "by_level": { "arrange": { "pass": 12, "fail": 1, "error": 0, "skip": 0 } },
    "case_score": 0.9333,
    "check_score": 0.9877
  },
  "cases": [
    {
      "name": "arrange-action-label",
      "level": "arrange",
      "result": "fail",
      "error": null,
      "checks": [
        { "index": 0, "check": "kit-arrange", "result": "fail",
          "detail": ["items[0].data.label: must be equal to the label of the bound action renew-loan"] },
        { "index": 4, "check": "bindings", "result": "fail",
          "detail": ["items.0.data.label: must be equal to the label of the bound action, Renew loan"] }
      ]
    }
  ]
}
```

| Key | Value |
|---|---|
| `report` | The report format, the number `1`. |
| `label` | The `--label` text, or `null`. |
| `set.sha256` | The SHA-256 of the case files: of each file name and the SHA-256 of its bytes, in name order. Compare two reports only if this value is equal. |
| `set.cases` | The number of cases that ran. |
| `summary.cases` | The number of cases for each result. |
| `summary.checks` | The number of checks for each result. |
| `summary.by_check` | The results for each check kind. |
| `summary.by_level` | The case results for each level. |
| `summary.case_score` | The passed cases, divided by the cases that passed, failed or had an error. `null` if there is no such case. |
| `summary.check_score` | The passed checks, divided by the checks that passed, failed or had an error. `null` if there is no such check. |
| `cases` | One entry for each case, in name order. |

A case entry has `name`, `level`, `result`, `error` and `checks`:

- `result` is `pass`, `fail`, `error` or `skip`. `error` means that the command or a check had an error. `fail` means that one check failed at least. `skip` means that no check failed, and that `kit-compose` or each check was skipped. Only the kit checks the data of each node of a tree, so a Compose case without `kit-compose` is never a `pass`.
- `error` is the reason of a command error, or `null`. For a command error, `checks` is empty.
- Each check has `index`, its place in the case, `check`, its kind, `result` and `detail`. `detail` gives 20 messages at most, each with 300 characters at most. A message of the runner starts with the path of the item in the output. A message of `kit-arrange` or `kit-compose` is the error text of the kit.

A skipped check does not count in a score. A case error counts as a case that did not pass. A report with kit checks that ran does not compare with a report where they were skipped.

## For a maintainer

- Add a case as a new file. Give an `example` that passes each check. `tests/test_cases.py` runs each example, with the kit checks too.
- Use only synthetic data. Do not use the data of a real person or a real organization.
- A new case or a changed case changes `set.sha256`. A harness then compares only reports of the same set.
- `make check` runs `tests/test_cases.py` with the fixed fake command `tests/fake_case_command.py`. It calls no model.
