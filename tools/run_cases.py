#!/usr/bin/env python3
"""Run the composition cases. cases/README.md gives the case format and the report format.

The runner gives each case to a command, reads the fill, the arrange fill or the tree that the command returns, runs
the checks of the case and writes a JSON report. It uses only the Python standard library. It has no model
dependency. The exit code is 0 if each case that ran passed, 1 if a case failed or had an error, and 2 if the run
stopped.
"""
import argparse
from collections import deque
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shlex
import signal
import subprocess
import sys
import threading

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import catalog  # noqa: E402
import composition_rules  # noqa: E402

CASE_FORMAT = 1
REPORT_FORMAT = 1
REQUEST_FORMAT = 1
LEVELS = ('fill', 'arrange', 'compose')
OUTPUTS = {'fill': 'fill', 'arrange': 'arrange', 'compose': 'tree'}
VIEW_OPERATIONS = ('tab', 'sort', 'filter', 'group', 'expand', 'page')
NAME = re.compile(r'[a-z0-9][a-z0-9-]{0,63}')
# The names and the limits of the Arrange level (docs/contracts/tree.md, "Arrange").
REGION_NAME = re.compile(r'[a-z][a-z0-9]*(-[a-z0-9]+)*')
TOOL = re.compile(r'[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*')
ACTION_COMPONENTS = ('action-button', 'editable-form', 'form-card', 'data-grid', 'upload')
MAX_REGIONS = 20
MAX_ITEMS = 20
ITEM_KEYS = {'component', 'version', 'data', 'slots', 'action'}
# The limits of the input files and of the output of a command.
MAX_CASE_FILES = 500
MAX_CASE_BYTES = 256 * 1024
MAX_OUTPUT_BYTES = 1024 * 1024
MAX_PROMPT = 2000
# The tree check refuses a tree that is deeper than this, before a policy limit applies.
MAX_TREE_DEPTH = 32
# The page binds the actor of a fill, as createKit and surface do. The kit checks use this synthetic actor.
PAGE_ACTOR = {'type': 'agent', 'id': 'case-runner'}
# The text checks read text to this depth. Deeper text fails the no-code check.
MAX_TEXT_DEPTH = 200
# A report keeps this number of messages for each check, at most.
MAX_DETAIL = 20
# Text that looks like markup, a script, a template or a formula. The no-code check refuses it.
CODE = re.compile(r'<\s*/?\s*[A-Za-z!?]|javascript\s*:|\$\{|\{\{|\{%|^\s*[=+@]\s*[A-Za-z(]', re.IGNORECASE)
NOT_CHECKED = 'not checked: the output does not have the format of its level'
ARRANGE_MISSING = ('src/kit.js has no validateArrange yet. The Arrange level (mohanraj00/mugham#277) adds it. '
                   'The runner skips this check until then.')
ARRANGE_EXPORT = re.compile(r'export\s+(?:async\s+)?function\s+validateArrange\b'
                            r'|export\s+(?:const|let|var)\s+validateArrange\b'
                            r'|export\s*\{[^}]*\bvalidateArrange\b')
# The driver of validateArrange for Node.js. It reads one JSON request on the standard input.
ARRANGE_DRIVER = '''
import { pathToFileURL } from 'node:url';
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const { kit, value, declaration } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
const { validateArrange } = await import(pathToFileURL(kit).href);
const errors = await validateArrange(value, declaration);
process.stdout.write(JSON.stringify({ errors: Array.isArray(errors) ? errors.map(String) : null }));
'''


class Stop(Exception):
    """The run cannot continue. The runner writes the message and exits with the code 2."""


class CommandFailed(Exception):
    """The command gave no usable output for one case."""


# ---- The case files ----

def is_text(value, low=1, high=200):
    return isinstance(value, str) and low <= len(value) <= high


def is_count(value, low=0, high=None):
    return isinstance(value, int) and not isinstance(value, bool) and value >= low and (high is None or value <= high)


def text_list(value, empty=False):
    return isinstance(value, list) and (empty or value) and all(is_text(item) for item in value)


def object_of(value, check):
    return isinstance(value, dict) and all(is_text(key) and check(item) for key, item in value.items())


def is_region_name(value):
    return isinstance(value, str) and len(value) <= 40 and bool(REGION_NAME.fullmatch(value))


def is_width(value):
    return isinstance(value, str) and value in composition_rules.WIDTH_COLUMNS


def region_ok(region):
    return (isinstance(region, dict) and {'name', 'allow', 'max'} <= set(region) <= {'name', 'allow', 'max', 'width'}
            and is_region_name(region['name']) and text_list(region['allow']) and is_count(region['max'], 1, MAX_ITEMS)
            and ('width' not in region or is_width(region['width'])))


def regions_ok(value):
    if not (isinstance(value, list) and 1 <= len(value) <= MAX_REGIONS and all(region_ok(item) for item in value)):
        return False
    return len({region['name'] for region in value}) == len(value)


# Each policy key: the levels that it applies to, and a test of its value.
POLICY_KEYS = {
    'surface': (('compose',), lambda value: is_text(value, 1, 64)),
    'components': (('fill', 'compose'), text_list),
    'max_nodes': (('fill', 'compose'), lambda value: is_count(value, 1)),
    'max_depth': (('compose',), lambda value: is_count(value, 1, MAX_TREE_DEPTH)),
    'regions': (('arrange',), regions_ok),
    'fixed': (('arrange',), lambda value: isinstance(value, list) and all(is_region_name(item) for item in value)),
    'children': (('compose',), lambda value: object_of(value, text_list)),
    'bound_fields': (('compose',), lambda value: object_of(value, text_list)),
    'meanings': (('compose',), lambda value: object_of(value, lambda fields: object_of(fields, text_list))),
    'views': (('compose',), lambda value: object_of(value, lambda ops: text_list(ops) and set(ops) <= set(VIEW_OPERATIONS))),
    'width': (('fill', 'compose'), is_width),
}
POLICY_NEEDS = {'fill': ('components',), 'arrange': ('regions',),
                'compose': ('surface', 'components', 'max_depth', 'max_nodes')}
# Each binding key: the levels that it applies to, and a test of its value.
BINDING_KEYS = {
    'values': (('compose',), lambda value: object_of(value, lambda item: isinstance(item, dict)
                                                     and is_text(item.get('label')) and is_text(item.get('meaning')))),
    'sources': (('compose',), lambda value: object_of(value, lambda item: isinstance(item, dict)
                                                      and text_list(item.get('columns')))),
    'actions': (('arrange',), lambda value: object_of(value, action_binding_ok)
                and all(is_region_name(key) for key in value)),
}


def action_binding_ok(item):
    return (isinstance(item, dict) and {'tool', 'label'} <= set(item) <= {'tool', 'label', 'description'}
            and is_text(item['tool'], 1, 80) and bool(TOOL.fullmatch(item['tool'])) and is_text(item['label'], 1, 80)
            and ('description' not in item or is_text(item['description'], 1, 200)))


def count_ok(check):
    has = [key for key in ('min', 'max') if key in check]
    return bool(has) and all(is_count(check[key]) for key in has)


def references_ok(check):
    return set(check) <= {'check', 'require', 'forbid'} and len(check) > 1 and all(
        text_list(check[key]) for key in check if key != 'check')


# Each check kind: the levels that it applies to, and a test of its keys.
CHECKS = {
    'kit-fill': (('fill', 'arrange'), lambda check: set(check) == {'check'}),
    'kit-arrange': (('arrange',), lambda check: set(check) == {'check'}),
    'format': (('arrange', 'compose'), lambda check: set(check) == {'check'}),
    'policy': (LEVELS, lambda check: set(check) == {'check'}),
    'bindings': (('arrange', 'compose'), lambda check: set(check) == {'check'}),
    'components': (LEVELS, lambda check: set(check) <= {'check', 'component', 'region', 'min', 'max'}
                   and is_text(check.get('component')) and count_ok(check)
                   and ('region' not in check or is_region_name(check['region']))),
    'actions': (('arrange',), references_ok),
    'values': (('compose',), references_ok),
    'sources': (('compose',), lambda check: set(check) == {'check', 'require'}
                and object_of(check['require'], lambda columns: text_list(columns, True))),
    'views': (('compose',), lambda check: set(check) == {'check', 'component', 'require'}
              and is_text(check['component']) and object_of(check['require'], lambda value: isinstance(value, dict))
              and set(check['require']) <= set(VIEW_OPERATIONS)),
    'mentions': (LEVELS, lambda check: set(check) == {'check', 'texts'} and text_list(check['texts'])),
    'no-code': (LEVELS, lambda check: set(check) == {'check'}),
    'rules': (LEVELS, lambda check: set(check) == {'check'}),
}


def keyed_errors(name, value, keys, level):
    if not isinstance(value, dict):
        return ['%s: give an object' % name]
    errors = ['%s: unknown key %s' % (name, catalog.shown(key)) for key in sorted(set(value) - set(keys))]
    for key in sorted(set(value) & set(keys)):
        levels, test = keys[key]
        if level not in levels:
            errors.append('%s.%s: the key does not apply to the level %s' % (name, key, level))
        elif not test(value[key]):
            errors.append('%s.%s: the value is not valid' % (name, key))
    return errors


def case_errors(case, stem):
    """Return the errors of one case file."""
    if not isinstance(case, dict):
        return ['the case is not a JSON object']
    errors = []
    known = {'case', 'name', 'level', 'prompt', 'policy', 'bindings', 'checks', 'example'}
    errors += ['unknown key %s' % catalog.shown(key) for key in sorted(set(case) - known)]
    errors += ['a required key is missing: %s' % key for key in sorted(known - {'example'} - set(case))]
    if errors:
        return errors
    if case['case'] != CASE_FORMAT or isinstance(case['case'], bool):
        errors.append('case: the case format must be %d' % CASE_FORMAT)
    if not (isinstance(case['name'], str) and NAME.fullmatch(case['name']) and case['name'] == stem):
        errors.append('name: give the file name without .json, in lowercase letters, digits and hyphens')
    if case['level'] not in LEVELS:
        errors.append('level: give one of %s' % ', '.join(LEVELS))
        return errors
    level = case['level']
    if not is_text(case['prompt'], 1, MAX_PROMPT):
        errors.append('prompt: give a text of 1 to %d characters' % MAX_PROMPT)
    errors += keyed_errors('policy', case['policy'], POLICY_KEYS, level)
    if isinstance(case['policy'], dict):
        errors += ['policy: the level %s needs the key %s' % (level, key)
                   for key in POLICY_NEEDS[level] if key not in case['policy']]
    errors += keyed_errors('bindings', case['bindings'], BINDING_KEYS, level)
    checks = case['checks']
    if not (isinstance(checks, list) and checks):
        errors.append('checks: give a list with one check at least')
        return errors
    for index, check in enumerate(checks):
        kind = check.get('check') if isinstance(check, dict) else None
        if kind not in CHECKS:
            errors.append('checks.%d: unknown check kind' % index)
        elif level not in CHECKS[kind][0]:
            errors.append('checks.%d: the check %s does not apply to the level %s' % (index, kind, level))
        elif not CHECKS[kind][1](check):
            errors.append('checks.%d: the keys of the check %s are not valid' % (index, kind))
    return errors


def read_json(path):
    if path.stat().st_size > MAX_CASE_BYTES:
        raise Stop('%s: the file is larger than %d bytes' % (path.name, MAX_CASE_BYTES))
    try:
        return catalog.parse_json(path.read_text(encoding='utf-8'))
    except (UnicodeDecodeError, ValueError, RecursionError) as error:
        raise Stop('%s: not valid JSON (%s)' % (path.name, error)) from None


def load_cases(folder):
    """Read and check each case file. Return the cases in name order and the SHA-256 of the set."""
    folder = Path(folder)
    if not folder.is_dir():
        raise Stop('the case folder %s does not exist' % folder)
    paths = sorted(folder.glob('*.json'))
    if not paths:
        raise Stop('the case folder %s has no case file' % folder)
    if len(paths) > MAX_CASE_FILES:
        raise Stop('the case folder has more than %d case files' % MAX_CASE_FILES)
    cases, problems, digest = [], [], hashlib.sha256()
    for path in paths:
        digest.update(('%s\0%s\n' % (path.name, hashlib.sha256(path.read_bytes()).hexdigest())).encode('utf-8'))
        case = read_json(path)
        problems += ['%s: %s' % (path.name, error) for error in case_errors(case, path.stem)]
        cases.append(case)
    if problems:
        raise Stop('the case files are not valid:\n' + '\n'.join(problems))
    return cases, digest.hexdigest()


# ---- The command ----

def request_of(case):
    """Return the request that the command gets. It never has the checks, the example or a tool name."""
    bindings = dict(case['bindings'])
    if 'actions' in bindings:
        bindings['actions'] = {name: {key: value for key, value in action.items() if key != 'tool'}
                               for name, action in bindings['actions'].items()}
    return {'request': REQUEST_FORMAT, 'case': case['name'], 'level': case['level'],
            'output': OUTPUTS[case['level']], 'prompt': case['prompt'], 'policy': case['policy'], 'bindings': bindings}


def run_program(argv, data, timeout, limit=MAX_OUTPUT_BYTES, stderr=None):
    """Start argv with no shell, write data on its standard input and return its standard output.

    The command gets the environment of the runner. By default, its standard error goes to the standard error of
    the runner.
    """
    group = os.name == 'posix'
    try:
        process = subprocess.Popen(argv, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=stderr,
                                   start_new_session=group)
    except OSError as error:
        raise Stop('the command cannot start: %s' % error.strerror) from None
    expired = threading.Event()

    def stop():
        # Stop the process group, so that a child process of the command cannot keep the output open.
        try:
            if group:
                os.killpg(process.pid, signal.SIGKILL)
            else:
                process.kill()
        except OSError:
            pass

    def kill():
        expired.set()
        stop()
    timer = threading.Timer(timeout, kill)
    timer.start()
    try:
        try:
            process.stdin.write(data)
            process.stdin.close()
        except (BrokenPipeError, OSError):
            pass
        output = process.stdout.read(limit + 1)
        if len(output) > limit:
            stop()
            process.wait()
            raise CommandFailed('the output is larger than %d bytes' % limit)
        code = process.wait()
    finally:
        timer.cancel()
        process.stdout.close()
        # Stop each process that the command started and left in its group.
        stop()
    if expired.is_set():
        raise CommandFailed('the command did not stop in %g seconds' % timeout)
    if code != 0:
        raise CommandFailed('the command exited with the code %d' % code)
    return output


def output_of(argv, case, timeout):
    data = (json.dumps(request_of(case), ensure_ascii=False) + '\n').encode('utf-8')
    output = run_program(argv, data, timeout)
    try:
        return catalog.parse_json(output.decode('utf-8').strip())
    except (UnicodeDecodeError, ValueError, RecursionError):
        raise CommandFailed('the output is not one JSON value') from None


# ---- The walk of a fill, an arrange fill and a tree ----

def fill_nodes(value, path='(fill)', depth=0):
    """Yield (path, node) for the fill and for each nested fill in its data."""
    if depth > MAX_TREE_DEPTH:
        return
    if isinstance(value, dict):
        if isinstance(value.get('component'), str) and isinstance(value.get('data'), dict):
            yield path, value
        for key, item in value.items():
            yield from fill_nodes(item, '%s.%s' % (path, catalog.shown(key)), depth + 1)
    elif isinstance(value, list):
        for index, item in enumerate(value):
            yield from fill_nodes(item, '%s.%d' % (path, index), depth + 1)


def tree_nodes(tree):
    """Yield (path, node, depth) for each node of a tree that has the tree format."""
    def walk(node, path, depth):
        yield path, node, depth
        for index, child in enumerate(node.get('children', [])):
            yield from walk(child, '%s.children.%d' % (path, index), depth + 1)
    yield from walk(tree['root'], 'root', 1)


def nodes_of(output, level):
    """Return (path, node, region) for each component of an output that has the format of its level."""
    if level == 'fill':
        return [(path, node, None) for path, node in fill_nodes(output)]
    if level == 'arrange':
        return [(path, node, output['arrange']) for index, item in enumerate(output['items'])
                for path, node in fill_nodes(item, 'items.%d' % index)]
    return [(path, node, None) for path, node, _ in tree_nodes(output)]


def reference(value):
    """Return the kind of a reference value of a tree: bind or source. Return None for model content."""
    if isinstance(value, dict):
        if set(value) == {'bind'}:
            return 'bind'
        if set(value) == {'source', 'columns'}:
            return 'source'
    return None


def strings(value, path='(output)', depth=0):
    """Yield (path, text) for each text value in a JSON value. Yield (path, None) for a part that is too deep."""
    if depth > MAX_TEXT_DEPTH:
        yield path, None
        return
    if isinstance(value, str):
        yield path, value
    elif isinstance(value, dict):
        for key, item in value.items():
            yield from strings(item, '%s.%s' % (path, catalog.shown(key)), depth + 1)
    elif isinstance(value, list):
        for index, item in enumerate(value):
            yield from strings(item, '%s.%d' % (path, index), depth + 1)


# ---- The format of each level ----

def arrange_format_errors(value):
    """Return the errors of the arrange fill format that the runner can find without the kit."""
    if not isinstance(value, dict):
        return ['(arrange): the arrange fill is not a JSON object']
    errors = ['(arrange): unknown key %s' % catalog.shown(key) for key in sorted(set(value) - {'arrange', 'items'})]
    if not is_text(value.get('arrange'), 1, 40):
        errors.append('arrange: give the name of a region')
    items = value.get('items')
    if not (isinstance(items, list) and 1 <= len(items) <= MAX_ITEMS):
        errors.append('items: give a list of 1 to %d fills' % MAX_ITEMS)
        return errors
    for index, item in enumerate(items):
        path = 'items.%d' % index
        if not isinstance(item, dict):
            errors.append('%s: an item is a fill' % path)
            continue
        errors += ['%s: unknown key %s' % (path, catalog.shown(key)) for key in sorted(set(item) - ITEM_KEYS)]
        if not is_text(item.get('component'), 1, 64):
            errors.append('%s.component: give a component name' % path)
        if 'action' in item and not is_text(item['action'], 1, 40):
            errors.append('%s.action: give the id of a bound action' % path)
        if isinstance(item.get('slots'), dict) and 'authorship' in item['slots']:
            errors.append('%s.slots.authorship: the page gives the actor, so a fill cannot set it' % path)
    return errors


def is_plain(value):
    if isinstance(value, float):
        return math.isfinite(value)
    return isinstance(value, (str, bool, int))


def field_value_errors(value, path):
    kind = reference(value)
    if kind == 'bind':
        return [] if is_text(value['bind']) else ['%s.bind: give a name' % path]
    if kind == 'source':
        good = is_text(value['source']) and text_list(value['columns'])
        return [] if good else ['%s: give a source name and a list of column names' % path]
    if is_plain(value):
        return []
    if isinstance(value, list):
        if all(is_plain(item) for item in value):
            return []
        return ['%s: a list holds only text, numbers and true or false' % path]
    return ['%s: the value is not in the tree contract' % path]


def tree_format_errors(tree, contracts):
    """Return the errors of the draft Compose tree format that the runner can find without the kit."""
    if not isinstance(tree, dict):
        return ['(tree): the tree is not a JSON object']
    errors = ['(tree): unknown key %s' % catalog.shown(key) for key in sorted(set(tree) - {'tree', 'surface', 'root'})]
    if tree.get('tree') != 1 or isinstance(tree.get('tree'), bool):
        errors.append('tree: the format version must be the number 1')
    if not is_text(tree.get('surface'), 1, 64):
        errors.append('surface: give the name of the surface, 1 to 64 characters')
    if 'root' not in tree:
        errors.append('root: a Compose tree has a root node')
        return errors
    nodes = deque([(tree['root'], 'root', 1)])
    while nodes:
        node, path, depth = nodes.popleft()
        if depth > MAX_TREE_DEPTH:
            errors.append('%s: the tree is deeper than %d' % (path, MAX_TREE_DEPTH))
            continue
        if not isinstance(node, dict):
            errors.append('%s: a node is a JSON object' % path)
            continue
        errors += ['%s: unknown key %s' % (path, catalog.shown(key))
                   for key in sorted(set(node) - {'component', 'data', 'children', 'view'})]
        name = node.get('component')
        if not is_text(name, 1, 64):
            errors.append('%s.component: give a component name' % path)
            continue
        contract = contracts.get(name)
        if contract is None:
            errors.append('%s.component: no contract has the name %s' % (path, catalog.shown(name)))
        data = node.get('data', {})
        if not isinstance(data, dict):
            errors.append('%s.data: give an object' % path)
        else:
            for key, value in data.items():
                if contract is not None and key not in contract['data']:
                    errors.append('%s.data: the component %s has no field %s' % (path, name, catalog.shown(key)))
                errors += field_value_errors(value, '%s.data.%s' % (path, catalog.shown(key)))
        view = node.get('view', {})
        if not object_of(view, lambda value: isinstance(value, dict)):
            errors.append('%s.view: give an object of view operations' % path)
        else:
            errors += ['%s.view: %s is not a view operation' % (path, catalog.shown(key))
                       for key in view if key not in VIEW_OPERATIONS]
        children = node.get('children', [])
        if not isinstance(children, list):
            errors.append('%s.children: give a list of nodes' % path)
        else:
            nodes.extend((child, '%s.children.%d' % (path, index), depth + 1) for index, child in enumerate(children))
    return errors


# ---- The checks ----

def policy_errors(output, case):
    policy, level = case['policy'], case['level']
    errors = []
    if level == 'fill':
        name = output.get('component') if isinstance(output, dict) else None
        if name not in policy['components']:
            errors.append('(fill).component: the page does not permit %s here' % catalog.shown(str(name)))
        count = len(list(fill_nodes(output)))
        if 'max_nodes' in policy and count > policy['max_nodes']:
            errors.append('(fill): %d fills, more than the maximum %d' % (count, policy['max_nodes']))
        return errors
    if level == 'arrange':
        name, items = output['arrange'], output['items']
        regions = {region['name']: region for region in policy['regions']}
        if name in policy.get('fixed', []):
            return ['arrange: a fill cannot name the fixed region %s' % name]
        if name not in regions:
            return ['arrange: the surface has no region %s' % catalog.shown(name)]
        region = regions[name]
        if len(items) > region['max']:
            errors.append('items: %d items, more than the maximum %d' % (len(items), region['max']))
        errors += ['items.%d.component: the region %s does not permit %s' % (index, name, catalog.shown(item['component']))
                   for index, item in enumerate(items) if item['component'] not in region['allow']]
        return errors
    if output['surface'] != policy['surface']:
        errors.append('surface: the page declared the surface %s' % policy['surface'])
    nodes = list(tree_nodes(output))
    if len(nodes) > policy['max_nodes']:
        errors.append('(tree): %d nodes, more than the maximum %d' % (len(nodes), policy['max_nodes']))
    children = policy.get('children', {})
    for path, node, depth in nodes:
        name = node['component']
        if name not in policy['components']:
            errors.append('%s.component: the surface does not permit %s' % (path, catalog.shown(name)))
        if depth > policy['max_depth']:
            errors.append('%s: the depth %d is more than the maximum %d' % (path, depth, policy['max_depth']))
        if node.get('children') and name not in children:
            errors.append('%s.children: %s is not a layout part of this surface' % (path, name))
        for index, child in enumerate(node.get('children', [])):
            if name in children and child['component'] not in children[name]:
                errors.append('%s.children.%d: %s does not permit the child %s'
                              % (path, index, name, catalog.shown(child['component'])))
        for field in policy.get('bound_fields', {}).get(name, []):
            if field in node.get('data', {}) and reference(node['data'][field]) != 'bind':
                errors.append('%s.data.%s: this field accepts only a value that the page bound' % (path, field))
        declared = policy.get('views', {}).get(name, [])
        errors += ['%s.view: %s does not declare the operation %s' % (path, name, operation)
                   for operation in node.get('view', {}) if operation not in declared]
    return errors


def arrange_bindings_errors(output, case):
    actions, errors = case['bindings'].get('actions', {}), []
    for index, item in enumerate(output['items']):
        path, name, action = 'items.%d' % index, item['component'], item.get('action')
        if name not in ACTION_COMPONENTS:
            if action is not None:
                errors.append('%s.action: %s does not take an action' % (path, name))
        elif action is None:
            errors.append('%s.action: a bound action is necessary for %s' % (path, name))
        elif action not in actions:
            errors.append('%s.action: the page bound no action with the id %s' % (path, catalog.shown(action)))
        elif name == 'action-button':
            # The page binding fixes each visible text of a button: the label, and the description if any.
            data, binding = item.get('data'), actions[action]
            data = data if isinstance(data, dict) else {}
            if data.get('label') != binding['label']:
                errors.append('%s.data.label: must be equal to the label of the bound action, %s' % (path, binding['label']))
            if data.get('description') != binding.get('description'):
                errors.append('%s.data.description: must be equal to the description of the bound action' % path)
    return errors


def tree_bindings_errors(tree, case):
    bindings, meanings = case['bindings'], case['policy'].get('meanings', {})
    values, sources = bindings.get('values', {}), bindings.get('sources', {})
    errors = []
    for path, node, _ in tree_nodes(tree):
        name, used = node['component'], set()
        for field, value in node.get('data', {}).items():
            where, kind = '%s.data.%s' % (path, field), reference(value)
            if kind == 'bind':
                binding = values.get(value['bind'])
                accepted = meanings.get(name, {}).get(field)
                if binding is None:
                    errors.append('%s: the page bound no value %s' % (where, catalog.shown(value['bind'])))
                elif accepted is not None and binding['meaning'] not in accepted:
                    errors.append('%s: the field accepts %s, not %s' % (where, ' or '.join(accepted), binding['meaning']))
            elif kind == 'source':
                source = sources.get(value['source'])
                if source is None:
                    errors.append('%s: the page bound no source %s' % (where, catalog.shown(value['source'])))
                else:
                    used.update(source['columns'])
                    errors += ['%s: the source %s has no column %s' % (where, value['source'], catalog.shown(column))
                               for column in value['columns'] if column not in source['columns']]
        for operation, state in node.get('view', {}).items():
            column = state.get('column')
            if column is None:
                continue
            if not isinstance(column, str):
                errors.append('%s.view.%s: give the column as a name' % (path, operation))
            elif not used:
                errors.append('%s.view.%s: a view operation needs a bound source in the same node' % (path, operation))
            elif column not in used:
                errors.append('%s.view.%s: the bound source has no column %s' % (path, operation, catalog.shown(column)))
    return errors


def references_of(tree, kind):
    return [value for _, node, _ in tree_nodes(tree) for value in node.get('data', {}).values() if reference(value) == kind]


def components_errors(output, case, check):
    found = [path for path, node, region in nodes_of(output, case['level'])
             if node['component'] == check['component'] and check.get('region') in (None, region)]
    where = ' in the region %s' % check['region'] if 'region' in check else ''
    errors = []
    if 'min' in check and len(found) < check['min']:
        errors.append('%d %s%s, less than %d' % (len(found), check['component'], where, check['min']))
    if 'max' in check and len(found) > check['max']:
        errors.append('%d %s%s, more than %d' % (len(found), check['component'], where, check['max']))
    return errors


def named_errors(used, check, kind):
    errors = ['the output does not place the %s %s' % (kind, name) for name in check.get('require', []) if name not in used]
    errors += ['the output places the %s %s' % (kind, name) for name in check.get('forbid', []) if name in used]
    return errors


def sources_errors(tree, check):
    used = {}
    for value in references_of(tree, 'source'):
        used.setdefault(value['source'], set()).update(value['columns'])
    errors = []
    for source, columns in check['require'].items():
        if source not in used:
            errors.append('the tree does not show the source %s' % source)
        else:
            errors += ['the tree does not show the column %s of %s' % (column, source)
                       for column in columns if column not in used[source]]
    return errors


def views_errors(tree, check):
    states = [node.get('view', {}) for _, node, _ in tree_nodes(tree) if node['component'] == check['component']]
    errors = []
    for operation, wanted in check['require'].items():
        if not any(operation in state and all(state[operation].get(key) == value for key, value in wanted.items())
                   for state in states):
            errors.append('no %s starts with the %s state %s' % (check['component'], operation,
                                                                    json.dumps(wanted, sort_keys=True)))
    return errors


def mentions_errors(output, check):
    texts = [text.casefold() for _, text in strings(output) if text is not None]
    return ['the output does not mention %s' % wanted for wanted in check['texts']
            if not any(wanted.casefold() in text for text in texts)]


def no_code_errors(output):
    return ['%s: the value is nested too deep to check' % path if text is None
            else '%s: the text looks like markup, a script, a template or a formula' % path
            for path, text in strings(output) if text is None or CODE.search(text)]


def with_actor(fill, contracts):
    """Set the authorship slot of a fill to the page actor, as createKit and surface do with a bound actor."""
    if not (isinstance(fill, dict) and isinstance(fill.get('component'), str)):
        return fill
    contract, slots = contracts.get(fill['component'], {}), fill.get('slots', {})
    if 'authorship' not in contract.get('slots', {}) or not isinstance(slots, dict):
        return fill
    return dict(fill, slots=dict(slots, authorship=PAGE_ACTOR))


def kit_fill_errors(output, case, contracts):
    if case['level'] == 'fill':
        return catalog.fill_errors(with_actor(output, contracts), contracts)
    errors = []
    for index, item in enumerate(output['items']):
        fill = with_actor({key: value for key, value in item.items() if key != 'action'}, contracts)
        errors += ['items.%d.%s' % (index, error) for error in catalog.fill_errors(fill, contracts)]
    return errors


def declaration_of(case):
    """Return the surface declaration of an Arrange case, as a page gives it to surface()."""
    actions = case['bindings'].get('actions', {})
    return {'regions': case['policy']['regions'], 'actor': PAGE_ACTOR,
            'actions': {name: dict(action) for name, action in actions.items()}}


def arrange_errors(value, case, kit, node, timeout):
    """Run validateArrange of the kit. Return None if the kit does not have it."""
    source = kit / 'src' / 'kit.js'
    try:
        text = source.read_text(encoding='utf-8')
    except OSError:
        return None
    if not ARRANGE_EXPORT.search(text):
        return None
    data = json.dumps({'kit': str(source.resolve()), 'value': value, 'declaration': declaration_of(case)}).encode('utf-8')
    try:
        answer = json.loads(run_program([node, '--input-type=module', '-e', ARRANGE_DRIVER], data, timeout,
                                        stderr=subprocess.DEVNULL))
    except (CommandFailed, ValueError) as error:
        raise CommandFailed('validateArrange did not give an answer: %s' % error) from None
    if not isinstance(answer, dict) or not isinstance(answer.get('errors'), list):
        raise CommandFailed('validateArrange did not give a list of errors')
    return answer['errors']


def run_check(check, output, case, context):
    """Return (result, detail) for one check."""
    kind, level = check['check'], case['level']
    if kind == 'mentions':
        return finish(mentions_errors(output, check))
    if kind == 'no-code':
        return finish(no_code_errors(output))
    if kind == 'kit-arrange':
        # The kit check reads each output. It is the reference for the Arrange level.
        try:
            errors = arrange_errors(output, case, context['kit'], context['node'], context['timeout'])
        except CommandFailed as error:
            return 'error', [str(error)]
        return ('skip', [ARRANGE_MISSING]) if errors is None else finish(errors)
    if kind == 'format':
        return finish(context['format_errors'])
    if context['format_errors']:
        return 'fail', [NOT_CHECKED]
    handlers = {
        'kit-fill': lambda: kit_fill_errors(output, case, context['catalog']),
        'policy': lambda: policy_errors(output, case),
        'bindings': lambda: (arrange_bindings_errors if level == 'arrange' else tree_bindings_errors)(output, case),
        'components': lambda: components_errors(output, case, check),
        'actions': lambda: named_errors({item.get('action') for item in output['items']}, check, 'action'),
        'values': lambda: named_errors({value['bind'] for value in references_of(output, 'bind')}, check, 'bound value'),
        'sources': lambda: sources_errors(output, check),
        'views': lambda: views_errors(output, check),
        'rules': lambda: rules_errors(output, case),
    }
    return finish(handlers[kind]())


def rules_errors(output, case):
    """Return the errors of the composition rules (docs/contracts/composition.md) in the output."""
    policy, level = case['policy'], case['level']
    if level == 'fill':
        return composition_rules.fill_rule_errors(output, '', policy.get('width'))
    if level == 'arrange':
        region = next((each for each in policy['regions'] if each['name'] == output.get('arrange')), {})
        return composition_rules.arrange_rule_errors(output, region.get('width'))
    return composition_rules.tree_rule_errors(output, policy.get('width'))


def finish(errors):
    if not errors:
        return 'pass', []
    detail = [str(error)[:300] for error in errors[:MAX_DETAIL]]
    if len(errors) > MAX_DETAIL:
        detail.append('%d more errors' % (len(errors) - MAX_DETAIL))
    return 'fail', detail


def format_errors(output, level, contracts):
    if level == 'arrange':
        return arrange_format_errors(output)
    if level == 'compose':
        return tree_format_errors(output, contracts)
    return []


def run_case(case, output, context):
    """Run the checks of one case on the output of the command. Return the case part of the report."""
    context = dict(context, format_errors=format_errors(output, case['level'], context['catalog']))
    checks = []
    for index, check in enumerate(case['checks']):
        result, detail = run_check(check, output, case, context)
        checks.append({'index': index, 'check': check['check'], 'result': result, 'detail': detail})
    results = {check['result'] for check in checks}
    if 'error' in results:
        result = 'error'
    elif 'fail' in results:
        result = 'fail'
    elif 'pass' in results:
        result = 'pass'
    else:
        result = 'skip'
    return {'name': case['name'], 'level': case['level'], 'result': result, 'error': None, 'checks': checks}


# ---- The report ----

def tally():
    return {'pass': 0, 'fail': 0, 'error': 0, 'skip': 0}


def ratio(passed, total):
    return round(passed / total, 4) if total else None


def summary_of(results):
    cases, checks, by_check, by_level = tally(), tally(), {}, {}
    for item in results:
        cases[item['result']] += 1
        by_level.setdefault(item['level'], tally())[item['result']] += 1
        for check in item['checks']:
            checks[check['result']] += 1
            by_check.setdefault(check['check'], tally())[check['result']] += 1
    scored_cases = cases['pass'] + cases['fail'] + cases['error']
    scored_checks = checks['pass'] + checks['fail'] + checks['error']
    return {'cases': cases, 'checks': checks, 'by_check': dict(sorted(by_check.items())),
            'by_level': dict(sorted(by_level.items())), 'case_score': ratio(cases['pass'], scored_cases),
            'check_score': ratio(checks['pass'], scored_checks)}


def run(cases, set_sha256, argv, kit, node='node', timeout=120.0, label=None):
    """Run each case and return the report."""
    contracts, errors = catalog.load_catalog(kit / 'catalog')
    if errors:
        raise Stop('the kit catalog is not valid:\n' + '\n'.join(errors))
    context = {'catalog': contracts, 'kit': kit, 'node': node, 'timeout': timeout}
    results = []
    for case in cases:
        try:
            output = output_of(argv, case, timeout)
        except CommandFailed as error:
            results.append({'name': case['name'], 'level': case['level'], 'result': 'error', 'error': str(error),
                            'checks': []})
            continue
        results.append(run_case(case, output, context))
    return {'report': REPORT_FORMAT, 'label': label, 'set': {'sha256': set_sha256, 'cases': len(cases)},
            'summary': summary_of(results), 'cases': results}


def select(cases, names, levels):
    if names:
        unknown = sorted(set(names) - {case['name'] for case in cases})
        if unknown:
            raise Stop('no case has the name %s' % ', '.join(unknown))
        cases = [case for case in cases if case['name'] in names]
    if levels:
        cases = [case for case in cases if case['level'] in levels]
    if not cases:
        raise Stop('no case is selected')
    return cases


def main(argv=None):
    parser = argparse.ArgumentParser(description='Run the composition cases against a command.')
    parser.add_argument('--command', required=True, help='the command that answers each case; no shell')
    parser.add_argument('--cases', default=str(ROOT / 'cases'), help='the folder of the case files')
    parser.add_argument('--kit', default=str(ROOT), help='the folder of the kit, with catalog and src')
    parser.add_argument('--case', action='append', default=[], help='run only this case; repeat for more')
    parser.add_argument('--level', action='append', default=[], choices=LEVELS, help='run only this level')
    parser.add_argument('--label', help='the name of the model or the command in the report, 80 characters maximum')
    parser.add_argument('--timeout', type=float, default=120.0, help='the time limit for each case, in seconds')
    parser.add_argument('--node', default='node', help='the Node.js program for the kit-arrange check')
    parser.add_argument('--out', help='write the report to this file; the default is the standard output')
    options = parser.parse_args(argv)
    try:
        command = shlex.split(options.command)
        if not command:
            raise Stop('give a command')
        if options.label is not None and not (is_text(options.label, 1, 80) and options.label.isprintable()):
            raise Stop('give a label of 1 to 80 printable characters')
        if not (math.isfinite(options.timeout) and options.timeout > 0):
            raise Stop('give a time limit that is more than 0')
        cases, set_sha256 = load_cases(options.cases)
        cases = select(cases, options.case, options.level)
        report = run(cases, set_sha256, command, Path(options.kit), options.node, options.timeout, options.label)
    except (Stop, ValueError) as error:
        print('run_cases: %s' % error, file=sys.stderr)
        return 2
    text = json.dumps(report, indent=2, ensure_ascii=False) + '\n'
    if options.out:
        Path(options.out).write_text(text, encoding='utf-8')
    else:
        sys.stdout.write(text)
    summary = report['summary']['cases']
    return 1 if summary['fail'] or summary['error'] else 0


if __name__ == '__main__':
    sys.exit(main())
