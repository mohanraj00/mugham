"""Tests of the composition cases and of tools/run_cases.py. The fake command calls no model."""
import copy
import io
import json
from pathlib import Path
import shlex
import shutil
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import catalog  # noqa: E402
import run_cases  # noqa: E402

CASES = ROOT / 'cases'
FAKE = [sys.executable, '-B', str(ROOT / 'tests' / 'fake_case_command.py'), str(CASES)]
CONTRACTS = catalog.load_catalog(ROOT / 'catalog')[0]


def load():
    return {case['name']: case for case in run_cases.load_cases(CASES)[0]}


def results(case, output):
    """Return {check kind: [result, ...]} for one case and one output, with the real kit."""
    context = {'catalog': CONTRACTS, 'kit': ROOT, 'node': 'node', 'timeout': 30}
    found = {}
    for check in run_cases.run_case(case, output, context)['checks']:
        found.setdefault(check['check'], []).append(check['result'])
    return found


def fake_kit(folder, script=None):
    """Make a kit folder with the real catalog and, if given, a src/kit.js."""
    shutil.copytree(ROOT / 'catalog', folder / 'catalog')
    (folder / 'src').mkdir()
    (folder / 'src' / 'kit.js').write_text(script or 'export function validateFill() { return []; }\n', encoding='utf-8')
    return folder


# A test harness reads the report as these two functions do. docs/guides/operations/score-a-model.md shows them.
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


class CaseFilesTest(unittest.TestCase):
    def test_the_set_has_twenty_valid_cases_at_least(self):
        cases = load()
        self.assertGreaterEqual(len(cases), 20)
        self.assertEqual({case['level'] for case in cases.values()}, set(run_cases.LEVELS))

    def test_each_case_has_an_example_that_passes_each_check(self):
        for name, case in load().items():
            with self.subTest(case=name):
                found = results(case, case['example'])
                arrange = found.pop('kit-arrange', [])
                self.assertTrue(all(result == 'pass' for kind in found.values() for result in kind), found)
                self.assertTrue(all(result in ('pass', 'skip') for result in arrange))

    def test_the_case_errors(self):
        case = copy.deepcopy(load()['arrange-due-this-week'])
        self.assertEqual(run_cases.case_errors(case, 'arrange-due-this-week'), [])
        self.assertIn('name: give the file name without .json, in lowercase letters, digits and hyphens',
                      run_cases.case_errors(case, 'other-name'))
        case['extra'] = 1
        self.assertEqual(run_cases.case_errors(case, case['name']), ['unknown key extra'])
        del case['extra']
        case['checks'].append({'check': 'kit-fill'})
        self.assertIn('checks.%d: the check kit-fill does not apply to the level arrange' % (len(case['checks']) - 1),
                      run_cases.case_errors(case, case['name']))
        case['checks'][-1] = {'check': 'components', 'component': 'card'}
        self.assertIn('checks.%d: the keys of the check components are not valid' % (len(case['checks']) - 1),
                      run_cases.case_errors(case, case['name']))
        del case['policy']['regions']
        self.assertIn('policy: the level arrange needs the key regions', run_cases.case_errors(case, case['name']))

    def test_a_bad_case_folder_stops_the_run(self):
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / 'bad.json').write_text('{"case": 1, "case": 2}', encoding='utf-8')
            with self.assertRaisesRegex(run_cases.Stop, 'not valid JSON'):
                run_cases.load_cases(folder)
            (Path(folder) / 'bad.json').write_text('{"case": 1}', encoding='utf-8')
            with self.assertRaisesRegex(run_cases.Stop, 'a required key is missing: checks'):
                run_cases.load_cases(folder)

    def test_the_request_has_no_check_and_no_example(self):
        request = run_cases.request_of(load()['arrange-sort-view'])
        self.assertEqual(set(request), {'request', 'case', 'level', 'output', 'prompt', 'policy', 'bindings'})
        self.assertEqual(request['output'], 'tree')
        self.assertEqual(run_cases.request_of(load()['fill-shelf-card'])['output'], 'fill')


class ChecksTest(unittest.TestCase):
    def setUp(self):
        self.cases = load()

    def tree(self, name='arrange-two-regions'):
        case = self.cases[name]
        return case, copy.deepcopy(case['example'])

    def test_tree_format(self):
        case, tree = self.tree()
        tree['style'] = 'red'
        tree['regions']['summary'][0]['data']['label'] = {'expression': 'a + b'}
        tree['regions']['detail'][0]['view'] = {'script': {}}
        tree['regions']['detail'][0]['data']['width'] = 4
        errors = run_cases.tree_format_errors(tree, 'arrange', CONTRACTS)
        self.assertIn('(tree): unknown key style', errors)
        self.assertIn('regions.summary.0.data.label: the value is not in the tree contract', errors)
        self.assertIn('regions.detail.0.view: script is not a view operation', errors)
        self.assertIn('regions.detail.0.data: the component table has no field width', errors)
        found = results(case, tree)
        self.assertEqual(found['tree-format'], ['fail'])
        self.assertEqual(found['policy'], ['fail'])

    def test_tree_format_needs_one_form(self):
        _, tree = self.tree()
        tree['root'] = {'component': 'fact'}
        self.assertEqual(run_cases.tree_format_errors(tree, 'arrange', CONTRACTS),
                         ['(tree): give regions or root, not the two together and not neither'])
        self.assertIn('(tree): the tree is not a JSON object', run_cases.tree_format_errors([], 'arrange', CONTRACTS))
        deep = {'component': 'stack', 'data': {'label': 'x'}}
        for _ in range(run_cases.MAX_TREE_DEPTH + 2):
            deep = {'component': 'stack', 'data': {'label': 'x'}, 'children': [deep]}
        errors = run_cases.tree_format_errors({'tree': 1, 'surface': 'orders', 'root': deep}, 'compose', CONTRACTS)
        self.assertTrue(any('the tree is deeper than' in error for error in errors))

    def test_policy(self):
        case, tree = self.tree()
        tree['regions']['sources'] = [{'component': 'card', 'data': {'title': 'x'}}]
        tree['regions']['summary'].append({'component': 'chart', 'data': {'title': 'x'}})
        tree['regions']['summary'].append({'component': 'fact', 'data': {'label': 'Owe', 'value': '12.00'}})
        tree['regions']['detail'][0]['view'] = {'group': {'column': 'status'}}
        errors = run_cases.policy_errors(tree, case)
        self.assertIn('regions.sources: a tree cannot name the fixed region sources', errors)
        self.assertIn('regions.summary: 3 items, more than the maximum 2', errors)
        self.assertIn('regions.summary.1.component: the region summary does not permit chart', errors)
        self.assertIn('regions.summary.2.data.value: this field accepts only a value that the page bound', errors)
        self.assertIn('regions.detail.0.view: table does not declare the operation group', errors)

    def test_policy_of_compose(self):
        case, tree = self.tree('compose-depth-limit')
        tree['root']['children'][0]['children'][0] = {'component': 'stack', 'data': {'label': 'x'}, 'children': [
            {'component': 'card', 'data': {'title': 'Small'}}]}
        tree['root']['children'].append({'component': 'card', 'data': {'title': 'Large'}})
        errors = run_cases.policy_errors(tree, case)
        self.assertIn('root.children.0.children.0: grid does not permit the child stack', errors)
        self.assertIn('root.children.0.children.0.children.0: the depth 4 is more than the maximum 3', errors)
        self.assertIn('root.children.1: stack does not permit the child card', errors)

    def test_policy_of_a_fill(self):
        case = self.cases['fill-shelf-card']
        fill = copy.deepcopy(case['example'])
        fill['data']['facts'] = fill['data']['facts'] * 2
        self.assertEqual(run_cases.policy_errors(fill, case), ['(fill): 7 fills, more than the maximum 5'])
        self.assertEqual(run_cases.policy_errors({'component': 'table'}, case),
                         ['(fill).component: the page does not permit table here'])

    def test_bindings(self):
        case, tree = self.tree()
        tree['regions']['summary'][0]['data']['value'] = {'bind': 'fee_before_waiver'}
        tree['regions']['detail'][0]['data']['rows']['columns'].append('borrower')
        tree['regions']['detail'][0]['view'] = {'sort': {'column': 'shelf'}}
        tree['regions']['detail'][1]['data']['action']['label'] = 'Ask now!'
        tree['regions']['detail'].append({'component': 'action-button',
                                          'data': {'action': {'action': 'delete-account', 'label': 'Delete'}}})
        errors = run_cases.bindings_errors(tree, case)
        self.assertEqual(errors, [
            'regions.summary.0.data.value: the field accepts amount-due or loan-count, not fee-before-waiver',
            'regions.detail.0.data.rows: the source loans has no column borrower',
            'regions.detail.0.view.sort: the bound source has no column shelf',
            'regions.detail.1.data.action: the label must be equal to the label of the binding, Ask about this loan',
            'regions.detail.2.data.action: the page bound no action delete-account',
        ])

    def test_required_and_forbidden_references(self):
        case, tree = self.tree('arrange-read-only-question')
        tree['regions']['detail'].append({'component': 'action-button', 'data': {
            'label': 'Renew loan', 'action': {'action': 'renew-loan', 'label': 'Renew loan'}}})
        tree['regions']['detail'][0]['data']['rows']['columns'] = ['title']
        found = results(case, tree)
        self.assertEqual(found['actions'], ['fail'])
        self.assertEqual(found['sources'], ['fail'])
        self.assertEqual(run_cases.named_errors(tree, {'forbid': ['renew-loan']}, 'action', 'action'),
                         ['the tree places the action renew-loan'])
        self.assertEqual(run_cases.sources_errors(tree, {'require': {'loans': ['due'], 'holds': []}}),
                         ['the tree does not show the column due of loans', 'the tree does not show the source holds'])

    def test_views(self):
        case, tree = self.tree('arrange-sort-view')
        tree['regions']['detail'][0]['view']['sort']['column'] = ['due']
        self.assertEqual(run_cases.bindings_errors(tree, case),
                         ['regions.detail.0.view.sort: give the column as a name'])
        tree['regions']['detail'][0]['view']['sort']['column'] = 'due'
        tree['regions']['detail'][0]['view']['sort']['order'] = 'descending'
        self.assertEqual(results(case, tree)['views'], ['fail'])

    def test_components_and_mentions(self):
        case = self.cases['fill-compare-loan-plans']
        fill = copy.deepcopy(case['example'])
        fill['data']['cards'].pop()
        found = results(case, fill)
        self.assertEqual(found['components'], ['fail'])
        self.assertEqual(found['mentions'], ['fail'])
        self.assertEqual(found['kit-fill'], ['pass'])
        self.assertEqual(run_cases.mentions_errors(fill, {'texts': ['plan a', 'Plan C']}),
                         ['the output does not mention Plan C'])

    def test_no_code(self):
        texts = ['<b>C-02</b>', '<script>x()</script>', 'javascript:alert(1)', 'Total ${fee}', '{{fee}}',
                 '=SUM(fee)', ' @IMPORT(a)', '{% if %}']
        for text in texts:
            with self.subTest(text=text):
                self.assertEqual(len(run_cases.no_code_errors({'text': text})), 1)
        for text in ['3 < 4', 'Plan A = 4.1 percent', 'a@example.test', 'B-14', '50 percent']:
            with self.subTest(text=text):
                self.assertEqual(run_cases.no_code_errors({'text': text}), [])
        deep = 'x'
        for _ in range(run_cases.MAX_TEXT_DEPTH + 2):
            deep = [deep]
        self.assertEqual(len(run_cases.no_code_errors(deep)), 1)

    def test_kit_fill_sets_the_page_actor(self):
        case = self.cases['fill-shelf-card']
        fill = copy.deepcopy(case['example'])
        fill['slots'] = {'authorship': {'type': 'human', 'id': 'someone else'}}
        self.assertEqual(run_cases.with_actor(fill, CONTRACTS)['slots']['authorship'], run_cases.PAGE_ACTOR)
        self.assertEqual(results(case, fill)['kit-fill'], ['pass'])
        fill['data']['title'] = ''
        self.assertEqual(results(case, fill)['kit-fill'], ['fail'])
        self.assertEqual(results(case, 'text')['kit-fill'], ['fail'])

    def test_checks_after_a_bad_tree_fail(self):
        case = self.cases['arrange-two-regions']
        checks = run_cases.run_case(case, {'tree': 2}, {'catalog': CONTRACTS, 'kit': ROOT, 'node': 'node',
                                                         'timeout': 30})['checks']
        for check in checks:
            if check['check'] not in ('tree-format', 'no-code'):
                self.assertEqual((check['result'], check['detail']), ('fail', ['not checked: the output is not a valid tree']))


class RunnerTest(unittest.TestCase):
    def run_main(self, *arguments):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = run_cases.main(list(arguments))
        return code, out.getvalue(), err.getvalue()

    def report(self, argv, kit=ROOT, names=(), timeout=60):
        cases, digest = run_cases.load_cases(CASES)
        return run_cases.run(run_cases.select(cases, list(names), []), digest, argv, Path(kit), timeout=timeout,
                             label='fake')

    def test_the_fake_command_passes_each_case(self):
        code, out, _ = self.run_main('--command', shlex.join(FAKE), '--label', 'fake model')
        self.assertEqual(code, 0)
        report = json.loads(out)
        self.assertEqual(report['report'], 1)
        self.assertEqual(report['label'], 'fake model')
        self.assertEqual(report['set']['cases'], len(load()))
        self.assertEqual(report['summary']['case_score'], 1.0)
        self.assertEqual(report['summary']['check_score'], 1.0)
        self.assertNotIn('fake_case_command', out)
        self.assertEqual([case['name'] for case in report['cases']], sorted(load()))

    def test_the_report_is_the_same_for_the_same_answers(self):
        names = ['fill-shelf-card', 'arrange-two-regions', 'compose-plan-grid']
        self.assertEqual(self.report(FAKE, names=names), self.report(FAKE, names=names))

    def test_a_check_failure_gives_the_code_1(self):
        code, out, _ = self.run_main('--command', shlex.join(FAKE + ['unbound-action']), '--level', 'arrange')
        self.assertEqual(code, 1)
        report = json.loads(out)
        arrange = [case for case in load().values() if case['level'] == 'arrange']
        self.assertEqual(report['summary']['by_check']['bindings']['fail'], len(arrange))
        self.assertEqual(report['summary']['case_score'], 0.0)

    def test_command_failures_are_case_errors(self):
        for mode, message in [('exit', 'the command exited with the code 3'), ('junk', 'the output is not one JSON value'),
                              ('large', 'the output is larger than')]:
            with self.subTest(mode=mode):
                report = self.report(FAKE + [mode], names=['fill-shelf-card'])
                case = report['cases'][0]
                self.assertEqual(case['result'], 'error')
                self.assertTrue(case['error'].startswith(message), case['error'])
                self.assertEqual(report['summary']['case_score'], 0.0)

    def test_the_time_limit(self):
        report = self.report(FAKE + ['sleep'], names=['fill-shelf-card'], timeout=1)
        self.assertEqual(report['cases'][0]['error'], 'the command did not stop in 1 seconds')

    def test_bad_options_stop_the_run(self):
        self.assertEqual(self.run_main('--command', '')[0], 2)
        self.assertEqual(self.run_main('--command', 'x', '--case', 'no-such-case')[0], 2)
        self.assertEqual(self.run_main('--command', 'x', '--timeout', 'nan')[0], 2)
        self.assertEqual(self.run_main('--command', 'x', '--label', 'a\nb')[0], 2)
        code, _, err = self.run_main('--command', 'no-such-program-for-cases', '--case', 'fill-shelf-card')
        self.assertEqual(code, 2)
        self.assertIn('the command cannot start', err)

    def test_the_arrange_check_waits_for_the_kit(self):
        with tempfile.TemporaryDirectory() as folder:
            kit = fake_kit(Path(folder))
            report = self.report(FAKE, kit=kit, names=['arrange-two-regions'])
            check = report['cases'][0]['checks'][0]
            self.assertEqual(check, {'index': 0, 'check': 'kit-arrange', 'result': 'skip',
                                     'detail': [run_cases.ARRANGE_MISSING]})
            self.assertEqual(report['cases'][0]['result'], 'pass')

    @unittest.skipUnless(shutil.which('node'), 'Node.js is not available')
    def test_the_arrange_check_runs_validate_arrange(self):
        script = ('export function validateArrange(value, surface) {\n'
                  '  return value.surface === surface.surface ? [] : ["surface: not the surface of the page"];\n}\n')
        with tempfile.TemporaryDirectory() as folder:
            kit = fake_kit(Path(folder), script)
            report = self.report(FAKE, kit=kit, names=['arrange-two-regions'])
            self.assertEqual(report['cases'][0]['checks'][0]['result'], 'pass')
            tree = copy.deepcopy(load()['arrange-two-regions'])
            tree['example']['surface'] = 'other'
            context = {'catalog': CONTRACTS, 'kit': kit, 'node': 'node', 'timeout': 30}
            check = run_cases.run_case(tree, tree['example'], context)['checks'][0]
            self.assertEqual((check['result'], check['detail']), ('fail', ['surface: not the surface of the page']))
            (kit / 'src' / 'kit.js').write_text('export function validateArrange() { throw new Error("x"); }\n',
                                                encoding='utf-8')
            check = run_cases.run_case(tree, tree['example'], context)['checks'][0]
            self.assertEqual(check['result'], 'error')


class HarnessTest(unittest.TestCase):
    def test_a_harness_finds_the_regressions_of_a_release(self):
        cases, digest = run_cases.load_cases(CASES)
        names = ['fill-shelf-card', 'arrange-action-label', 'arrange-two-regions']
        selected = run_cases.select(cases, names, [])
        baseline = run_cases.run(selected, digest, FAKE, ROOT, label='release-6')
        candidate = run_cases.run(selected, digest, FAKE + ['unbound-action'], ROOT, label='release-7')
        self.assertTrue(accept_release(baseline))
        self.assertFalse(accept_release(candidate))
        self.assertEqual(regressions(baseline, candidate),
                         ['arrange-action-label#3 bindings', 'arrange-two-regions#3 bindings'])
        failed = run_cases.run(selected[:1], digest, FAKE + ['exit'], ROOT)
        self.assertEqual(regressions(baseline, failed)[:1], ['arrange-action-label#1 tree-format'])
        other = dict(candidate, set={'sha256': 'other', 'cases': 3})
        with self.assertRaisesRegex(ValueError, 'same case set'):
            regressions(baseline, other)


if __name__ == '__main__':
    unittest.main()
