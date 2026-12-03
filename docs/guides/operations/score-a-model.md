# Score a model

Release: not released yet. The next minor release adds this operation.

## Purpose

Score a model that composes screens, and compare a model release with an earlier release. The composition cases give a model a question and the bounds of a screen. Deterministic checks then score the fill, the arrange fill or the tree that the model gives.

## API call

`python3 -B tools/run_cases.py --command COMMAND --label LABEL --out FILE`. The runner gives each case of `cases/` to the command and writes a JSON report. The command can call any model. The runner has no model dependency. The [case README](../../../cases/README.md) gives the case format, the request, the options and the report format.

## Example

A test harness runs the cases two times: one time with the release that it uses now, and one time with the candidate release. Then it reads the two reports. These functions read a report as a harness does. `tests/test_cases.py` runs them on the reports of the fixed fake command.

<!-- source: tests/test_cases.py -->
```python
def regressions(baseline, candidate):
    """Give each check that passed in the baseline report and does not pass in the candidate report."""
    if baseline['set']['sha256'] != candidate['set']['sha256']:
        raise ValueError('compare only two reports of the same case set')
    results = {(case['name'], check['index']): check['result']
               for case in candidate['cases'] for check in case['checks']}
    return sorted('%s#%d %s' % (case['name'], check['index'], check['check'])
                  for case in baseline['cases'] for check in case['checks']
                  if check['result'] == 'pass' and results.get((case['name'], check['index'])) != 'pass')


def accept_release(report, minimum=0.95):
    """Accept a model release if no case had an error and the case score is the minimum or more."""
    summary = report['summary']
    return summary['cases']['error'] == 0 and (summary['case_score'] or 0) >= minimum
```

Use these keys of the report:

1. Compare `set.sha256` of the two reports first. A different value means a different case set, so the scores do not compare.
2. Read `summary.case_score` and `summary.check_score` for one number. A skipped check does not count.
3. Read `summary.by_check` to find the kind of failure, for example `bindings` for an action that the page did not bind.
4. Read the `detail` of each failed check. Each message starts with the path of the item in the output.

## Result

In the test, the fake command of the candidate release adds a button with the action `delete-account` to each arrange fill. The page did not bind that action. `regressions` then gives the `bindings` check of each Arrange case, for example `arrange-action-label#4 bindings`, and `accept_release` refuses the candidate release. With a kit that has `validateArrange`, the `kit-arrange` check of each Arrange case also fails.

## Security

The runner starts the command with no shell, for each case, with the environment of the runner. The command gets only the request of the case, never the checks, the example or the tool name of an action. The runner stops the command and its child processes at the time limit, and it refuses an output larger than 1 MiB. The report never contains the command. Read a key from the environment, not from the command line, because the process list shows the command line.

A passing case does not prove that a screen answers the question well. The checks find only the parts that a good answer must have and the rules that each answer must keep.

## Errors

- A case file that is not valid, a bad option or a command that cannot start stops the run with the exit code 2 and no report.
- A command that exits with a code that is not 0, stops after the time limit, or gives a large output or an output that is not JSON gives the case result `error`.
- A failed check gives the case result `fail` and the exit code 1.
- The `kit-arrange` check gives `skip` until the kit has `validateArrange` (mohanraj00/mugham#277).
