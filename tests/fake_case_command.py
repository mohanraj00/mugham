#!/usr/bin/env python3
"""A fixed fake command for tools/run_cases.py. tests/test_cases.py runs it in CI. It calls no model.

It reads one request on the standard input and writes the example output of the case file with the same name.
The first argument is the folder of the case files. A second argument selects a failure mode for the tests:
exit, junk, large, sleep or unbound-action.
"""
import json
from pathlib import Path
import sys
import time


def main():
    folder, mode = Path(sys.argv[1]), (sys.argv[2] if len(sys.argv) > 2 else 'example')
    request = json.loads(sys.stdin.read())
    if mode == 'exit':
        return 3
    if mode == 'junk':
        print('this is not JSON')
        return 0
    if mode == 'large':
        sys.stdout.write('"' + 'x' * (2 * 1024 * 1024) + '"')
        return 0
    if mode == 'sleep':
        time.sleep(30)
        return 0
    case = json.loads((folder / (request['case'] + '.json')).read_text(encoding='utf-8'))
    output = case['example']
    if mode == 'unbound-action' and 'regions' in output:
        output['regions'].setdefault('detail', []).append(
            {'component': 'action-button', 'data': {'label': 'Delete', 'action': {'action': 'delete-account', 'label': 'Delete'}}})
    print(json.dumps(output))
    return 0


if __name__ == '__main__':
    sys.exit(main())
