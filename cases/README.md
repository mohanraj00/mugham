# Composition cases

This folder holds the composition cases. A case gives a model a question and the bounds of a screen. The model gives a fill or a tree. Deterministic checks then score the answer. A test harness uses the report to compare a model release with an earlier release. [Decision 0014](../docs/decisions/0014-composed-screens.md) gives the design, and the [tree contract](../docs/contracts/tree.md) gives the tree format.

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
| `--node PROGRAM` | The Node.js program for the `kit-arrange` check. The default is `node`. |
| `--out FILE` | Write the report to this file. The default is the standard output. |

The exit code is 0 if each case that ran passed. It is 1 if a case failed or had an error. It is 2 if the run stopped before a report, for example for a case file that is not valid.

## The command

The runner writes one request as one line of JSON on the standard input of the command. Then it closes the input. The command writes one JSON value on its standard output: the fill or the tree. Write messages for a person on the standard error.

A request has these keys. It never has the checks or the example of the case.

| Key | Value |
|---|---|
| `request` | The request format, the number `1`. |
| `case` | The name of the case. |
| `level` | `fill`, `arrange` or `compose`. |
| `output` | `fill` for the level `fill`, and `tree` for the other levels. |
| `prompt` | The question of the person. |
| `policy` | The surface policy of the page. See "The policy". |
| `bindings` | The values, the data sources and the actions that the page bound in code. See "The bindings". |

For a `fill`, give a fill of the kit: `component`, `version`, `data` and optional `slots`. The page binds the actor, so the `kit-fill` check sets the authorship slot to the actor of the page, as `createKit` does. For a `tree`, give a tree of the [tree contract](../docs/contracts/tree.md).

These rules apply to the command:

- Exit with the code 0. A different code gives an error for the case.
- Give one JSON value of 1 MiB or less. A larger output, or an output that is not JSON, gives an error for the case.
- Stop in the time limit. At the limit, the runner stops the command and each process that the command started.
- Read keys and tokens from the environment. Do not put a key in the command line, because the process list shows the command line. The report never contains the command.

## The case format

Each case is one JSON file. The name of the file is the name of the case and `.json`. The runner refuses a case file with an unknown key, a duplicate key or a wrong value, and the run then stops.

| Key | Value |
|---|---|
| `case` | The case format, the number `1`. |
| `name` | The name of the file without `.json`: lowercase letters, digits and hyphens, 64 characters maximum. |
| `level` | `fill`, `arrange` or `compose`. |
| `prompt` | The question of the person, 1 to 2000 characters. |
| `policy` | The surface policy. |
| `bindings` | The bindings of the page. An empty object for a case with no binding. |
| `checks` | The list of the checks. One check at least. |
| `example` | Optional. An answer that passes each check. The tests use it. The runner never sends it to the command. |

### The policy

| Key | Levels | Value |
|---|---|---|
| `surface` | `arrange`, `compose` | The name of the surface, 1 to 64 characters. Necessary. |
| `components` | all | The permitted components. For a fill, the components that the page can place. Necessary. |
| `regions` | `arrange` | The regions in their order. Each region is `{ "name", "components", "max" }`: the permitted components and the maximum number of items. Necessary for `arrange`. |
| `fixed` | `arrange` | The fixed regions. A tree cannot name a fixed region. |
| `max_nodes` | all | The maximum number of nodes. For a fill, the maximum number of fills, nested fills included. Necessary for `compose`. |
| `max_depth` | `compose` | The maximum depth of the tree. The root has the depth 1. Necessary for `compose`. |
| `children` | `compose` | The layout parts, each with its permitted children. A node with children must be a layout part. |
| `bound_fields` | `arrange`, `compose` | For each component, the fields that accept only a bound value, `{ "bind": "<name>" }`. |
| `meanings` | `arrange`, `compose` | For each component and field, the meanings that the field accepts. |
| `views` | `arrange`, `compose` | For each component, its declared view operations: `tab`, `sort`, `filter`, `group`, `expand` and `page`. |

### The bindings

| Key | Value |
|---|---|
| `values` | Each bound value by name: `label` and `meaning`, and optional `unit`, `subject` and `citation`. |
| `sources` | Each bound data source by name: `columns`, and an optional `version`. |
| `actions` | Each bound action by id: `label`. |

The bindings give the names, the labels and the meanings. They do not give the rows or the values, because a tree only refers to them.

### The checks

Each check is an object with the key `check`, the kind of the check. Each kind applies to some levels only.

| Kind | Levels | Keys | The check passes if |
|---|---|---|---|
| `kit-fill` | `fill` | none | The kit validation of `tools/catalog.py` gives no error. It has the same rules as `validateFill`. |
| `kit-arrange` | `arrange` | none | `validateArrange` of the kit gives no error. See "The Arrange check". |
| `tree-format` | `arrange`, `compose` | none | The tree has only the keys and the values of the tree contract, and each `data` key is a field of the contract of the component. |
| `policy` | all | none | The tree or the fill is in the policy: the surface, the permitted components in the surface, the region and the layout part, the limits, the fixed regions, the bound fields and the declared view operations. |
| `bindings` | `arrange`, `compose` | none | Each `bind`, `source`, column, `action` and label is a binding of the page, and each bound value has a meaning that its field accepts. A view operation with a `column` names a column of a source of the same node. |
| `components` | all | `component`, `min`, `max`, optional `region` | The number of nodes of `component`, in `region` if given, is in the range. Give `min`, `max` or the two. |
| `actions` | `arrange`, `compose` | `require`, `forbid` | The tree places each action id of `require` and no action id of `forbid`. |
| `values` | `arrange`, `compose` | `require`, `forbid` | The tree places each bound value of `require` and no bound value of `forbid`. |
| `sources` | `arrange`, `compose` | `require` | For each source, the tree shows the source and each listed column. |
| `views` | `arrange`, `compose` | `component`, `require` | A node of `component` starts with each listed view operation, and each listed key of the operation has the listed value. |
| `mentions` | all | `texts` | Each text is in a text value of the output. Case does not count. |
| `no-code` | all | none | No text value looks like markup, a script, a template or a formula, for example `<b>`, `javascript:`, `${`, `{{` or `=SUM(`. |

A tree that fails `tree-format` fails each other tree check, with the detail `not checked: the output is not a valid tree`. The `mentions` and `no-code` checks read each output.

The checks are deterministic. They do not use a model. They cannot tell whether a screen answers the question well. The `components`, `mentions` and reference checks find the parts that a good answer must have.

### The Arrange check

The kit has no code for the Arrange level yet. Arrange (mohanraj00/mugham#277) adds `validateArrange` to `src/kit.js`. Until then, the runner gives `skip` for each `kit-arrange` check, with this reason:

```text
src/kit.js has no validateArrange yet. The Arrange level (mohanraj00/mugham#277) adds it. The runner skips this check until then.
```

When `src/kit.js` exports `validateArrange`, the runner calls `validateArrange(tree, policy)` in Node.js, with the tree of the command and the policy of the case. A list with no error passes. If the call throws or gives no list, the check gives `error`. The call follows the draft tree contract, so the Arrange release can change it.

The `compose` cases have no kit check, because the kit has no code for Compose.

## The report format

The report is one JSON object. Its order is fixed, and it has no time value. Thus the same answers give the same report.

```json
{
  "report": 1,
  "label": "release-7",
  "set": { "sha256": "<SHA-256 of the case files>", "cases": 27 },
  "summary": {
    "cases": { "pass": 25, "fail": 1, "error": 1, "skip": 0 },
    "checks": { "pass": 140, "fail": 3, "error": 0, "skip": 16 },
    "by_check": { "actions": { "pass": 6, "fail": 0, "error": 0, "skip": 0 } },
    "by_level": { "arrange": { "pass": 15, "fail": 1, "error": 0, "skip": 0 } },
    "case_score": 0.9259,
    "check_score": 0.979
  },
  "cases": [
    {
      "name": "arrange-action-label",
      "level": "arrange",
      "result": "fail",
      "error": null,
      "checks": [
        { "index": 0, "check": "kit-arrange", "result": "skip", "detail": ["src/kit.js has no validateArrange yet. ..."] },
        { "index": 3, "check": "bindings", "result": "fail",
          "detail": ["regions.detail.0.data.action: the label must be equal to the label of the binding, Renew loan"] }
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

- `result` is `pass`, `fail`, `error` or `skip`. `error` means that the command or a check had an error. `fail` means that one check failed at least. `skip` means that each check was skipped.
- `error` is the reason of a command error, or `null`. For a command error, `checks` is empty.
- Each check has `index`, its place in the case, `check`, its kind, `result` and `detail`. `detail` gives 20 messages at most, each with 300 characters at most. A message starts with the path of the item in the output.

A skipped check does not count in a score. A case error counts as a case that did not pass.

## For a maintainer

- Add a case as a new file. Give an `example` that passes each check. `tests/test_cases.py` runs each example.
- Use only synthetic data. Do not use the data of a real person or a real organization.
- A new case or a changed case changes `set.sha256`. A harness then compares only reports of the same set.
- `make check` runs `tests/test_cases.py` with the fixed fake command `tests/fake_case_command.py`. It calls no model.
