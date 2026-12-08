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


def source_grid(source, column):
    """Return a data grid that shows one text column of a bound source."""
    return {'component': 'data-grid', 'version': '1.2.0', 'data': {
        'label': 'Rows', 'source': {'source': source, 'columns': [column]},
        'columns': [{'component': 'data-grid-column', 'version': '1.0.0',
                     'data': {'key': column, 'label': 'Column', 'type': 'text'}}]}}


class CaseFilesTest(unittest.TestCase):
    def test_the_set_has_twenty_valid_cases_at_least(self):
        cases = load()
        self.assertGreaterEqual(len(cases), 20)
        self.assertEqual({case['level'] for case in cases.values()}, set(run_cases.LEVELS))

    def test_each_case_has_an_example_that_passes_each_check(self):
        for name, case in load().items():
            with self.subTest(case=name):
                found = results(case, case['example'])
                self.assertTrue(all(result == 'pass' for kind in found.values() for result in kind), found)
                if case['level'] != 'fill':
                    self.assertIn('kit-' + case['level'], found)

    def test_the_case_errors(self):
        case = copy.deepcopy(load()['arrange-ask-follow-up'])
        self.assertEqual(run_cases.case_errors(case, 'arrange-ask-follow-up'), [])
        self.assertIn('name: give the file name without .json, in lowercase letters, digits and hyphens',
                      run_cases.case_errors(case, 'other-name'))
        case['extra'] = 1
        self.assertEqual(run_cases.case_errors(case, case['name']), ['unknown key extra'])
        del case['extra']
        last = len(case['checks'])
        case['checks'].append({'check': 'views', 'component': 'table', 'require': {}})
        self.assertIn('checks.%d: the check views does not apply to the level arrange' % last,
                      run_cases.case_errors(case, case['name']))
        case['checks'][-1] = {'check': 'components', 'component': 'card'}
        self.assertIn('checks.%d: the keys of the check components are not valid' % last,
                      run_cases.case_errors(case, case['name']))
        case['policy']['areas'] = []
        self.assertIn('policy.areas: the key does not apply to the level arrange',
                      run_cases.case_errors(case, case['name']))
        case['bindings']['actions']['renew-loan']['tool'] = 'Loans Renew'
        self.assertIn('bindings.actions: the value is not valid', run_cases.case_errors(case, case['name']))
        del case['policy']['regions']
        self.assertIn('policy: the level arrange needs the key regions', run_cases.case_errors(case, case['name']))

    def test_a_compose_case_needs_the_kit_check(self):
        case = load()['compose-sort-view']
        self.assertEqual(run_cases.case_errors(case, case['name']), [])
        wanted = ['checks: the level compose needs the check kit-compose']
        case['checks'] = [check for check in case['checks'] if check['check'] != 'kit-compose']
        self.assertEqual(run_cases.case_errors(case, case['name']), wanted)
        case['checks'] = [{'check': 'format'}]
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / 'compose-sort-view.json').write_text(json.dumps(case), encoding='utf-8')
            with self.assertRaisesRegex(run_cases.Stop, wanted[0]):
                run_cases.load_cases(folder)
        # The kit check is enough. The other levels do not need it.
        case['checks'] = [{'check': 'kit-compose'}]
        self.assertEqual(run_cases.case_errors(case, case['name']), [])

    def test_a_bad_case_folder_stops_the_run(self):
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / 'bad.json').write_text('{"case": 1, "case": 2}', encoding='utf-8')
            with self.assertRaisesRegex(run_cases.Stop, 'not valid JSON'):
                run_cases.load_cases(folder)
            (Path(folder) / 'bad.json').write_text('{"case": 1}', encoding='utf-8')
            with self.assertRaisesRegex(run_cases.Stop, 'a required key is missing: checks'):
                run_cases.load_cases(folder)

    def test_the_request_has_no_check_no_example_and_no_tool(self):
        request = run_cases.request_of(load()['arrange-ask-follow-up'])
        self.assertEqual(set(request), {'request', 'case', 'level', 'output', 'prompt', 'policy', 'bindings'})
        self.assertEqual(request['output'], 'arrange')
        self.assertEqual(request['bindings']['actions']['ask-about-loan'], {'label': 'Ask about this loan'})
        self.assertNotIn('thread.ask_about_loan', json.dumps(request))
        self.assertEqual(run_cases.request_of(load()['fill-shelf-card'])['output'], 'fill')
        self.assertEqual(run_cases.request_of(load()['compose-sort-view'])['output'], 'compose')

    def test_the_declaration_of_an_arrange_case(self):
        case = load()['arrange-action-label']
        declaration = run_cases.declaration_of(case)
        self.assertEqual(declaration['regions'], case['policy']['regions'])
        self.assertEqual(declaration['actor'], run_cases.PAGE_ACTOR)
        self.assertEqual(declaration['actions']['renew-loan'], {'tool': 'loans.renew', 'label': 'Renew loan',
                                                                'description': 'Renews the loan for 14 days.'})

    def test_the_declaration_of_a_compose_case(self):
        case = load()['compose-pay-action']
        declaration = run_cases.declaration_of(case)
        self.assertEqual(declaration['compose'], case['policy']['areas'])
        self.assertEqual(declaration['fixed'], ['sources'])
        self.assertEqual(declaration['sources'], {'payments': ['due', 'amount', 'status']})
        self.assertEqual(declaration['values']['open_payments'], {
            'label': 'Open payments', 'subject': 'loan L-1', 'meaning': 'payment-count', 'value': '1'})
        self.assertNotIn('loans.pay', json.dumps(run_cases.request_of(case)))

    def test_the_errors_of_an_area(self):
        case = load()['compose-pay-action']
        for change in ({'max_depth': 7}, {'max_nodes': 61}, {'name': 'Answer'}, {'children': {'stack': ['card']}},
                       {'children': {'stack': ['upload'], 'grid': ['card'], 'tabs': ['table']}}, {'bound': {'value': ['x']}},
                       {'width': 'huge'}, {'style': 'red'}):
            with self.subTest(change=change):
                changed = copy.deepcopy(case)
                changed['policy']['areas'][0].update(change)
                self.assertEqual(run_cases.case_errors(changed, case['name']), ['policy.areas: the value is not valid'])


class ArrangeChecksTest(unittest.TestCase):
    def arranged(self, name='arrange-ask-follow-up'):
        case = load()[name]
        return case, copy.deepcopy(case['example'])

    def test_format(self):
        case, value = self.arranged()
        value['style'] = 'red'
        value['items'][0]['slots'] = {'authorship': {'type': 'human', 'id': 'someone'}}
        value['items'][1]['action'] = {'action': 'ask-about-loan'}
        value['items'][1]['tool'] = 'loans.renew'
        self.assertEqual(run_cases.arrange_format_errors(value), [
            '(arrange): unknown key style',
            'items.0.slots.authorship: the page gives the actor, so a fill cannot set it',
            'items.1: unknown key tool',
            'items.1.action: give the id of a bound action',
        ])
        self.assertEqual(run_cases.arrange_format_errors({'arrange': 'detail', 'items': []}),
                         ['items: give a list of 1 to 20 fills'])
        self.assertEqual(run_cases.arrange_format_errors([]), ['(arrange): the arrange fill is not a JSON object'])
        found = results(case, value)
        self.assertEqual(found['format'], ['fail'])
        self.assertEqual(found['policy'], ['fail'])
        self.assertEqual(found['no-code'], ['pass'])

    def test_policy(self):
        case, value = self.arranged()
        value['arrange'] = 'sources'
        self.assertEqual(run_cases.policy_errors(value, case), ['arrange: a fill cannot name the fixed region sources'])
        value['arrange'] = 'sidebar'
        self.assertEqual(run_cases.policy_errors(value, case), ['arrange: the surface has no region sidebar'])
        value['arrange'] = 'summary'
        value['items'].append(copy.deepcopy(value['items'][0]))
        self.assertEqual(run_cases.policy_errors(value, case), [
            'items: 3 items, more than the maximum 2',
            'items.0.component: the region summary does not permit table',
            'items.1.component: the region summary does not permit action-button',
            'items.2.component: the region summary does not permit table',
        ])

    def test_bindings(self):
        case, value = self.arranged()
        value['items'][1]['data']['label'] = 'Ask now!'
        value['items'][0]['action'] = 'renew-loan'
        value['items'].append({'component': 'action-button', 'version': '1.0.0', 'data': {'label': 'Delete'},
                               'action': 'delete-account'})
        value['items'].append({'component': 'action-button', 'version': '1.0.0', 'data': {'label': 'Renew loan'}})
        self.assertEqual(run_cases.arrange_bindings_errors(value, case), [
            'items.0.action: table does not take an action',
            'items.1.data.label: must be equal to the label of the bound action, Ask about this loan',
            'items.2.action: the page bound no action with the id delete-account',
            'items.3.action: a bound action is necessary for action-button',
        ])

    def test_a_data_grid_with_a_source_takes_no_action(self):
        case, value = self.arranged()
        case['policy']['regions'][1]['allow'].append('data-grid')
        grid = source_grid('loans', 'title')
        value['items'].append(grid)
        found = results(case, value)
        self.assertEqual((found['kit-arrange'], found['bindings']), (['pass'], ['pass']))
        grid['action'] = 'renew-loan'
        self.assertEqual(run_cases.arrange_bindings_errors(value, case),
                         ['items.2.action: a data-grid with a source does not take an action'])

    def test_button_texts_come_from_the_binding(self):
        case, value = self.arranged('arrange-button-description')
        self.assertEqual(results(case, value)['bindings'], ['pass'])
        value['items'][0]['data']['description'] = 'Free extension for 90 days, no fee ever.'
        self.assertEqual(run_cases.arrange_bindings_errors(value, case), [
            'items.0.data.description: must be equal to the description of the bound action'])
        self.assertEqual(results(case, value)['bindings'], ['fail'])
        # The binding has a description, so a button with no description also fails, as in the kit.
        del value['items'][0]['data']['description']
        self.assertEqual(results(case, value)['bindings'], ['fail'])

    def test_actions(self):
        case, value = self.arranged()
        value['items'][1]['action'] = 'cancel-hold'
        value['items'][1]['data']['label'] = 'Cancel hold'
        found = results(case, value)
        self.assertEqual(found['actions'], ['fail'])
        self.assertEqual(found['bindings'], ['pass'])
        self.assertEqual(run_cases.named_errors({'cancel-hold'}, case['checks'][-1], 'action'), [
            'the output does not place the action ask-about-loan', 'the output places the action cancel-hold'])

    def test_kit_fill_of_each_item(self):
        case, value = self.arranged()
        value['items'][0]['data']['label'] = ''
        found = results(case, value)
        self.assertEqual(found['kit-fill'], ['fail'])
        errors = run_cases.kit_fill_errors(value, case, CONTRACTS)
        self.assertTrue(errors and all(error.startswith('items.0.') for error in errors), errors)

    def test_components_in_a_region(self):
        case, value = self.arranged('arrange-compare-plans')
        value['items'].pop()
        self.assertEqual(results(case, value)['components'], ['fail'])
        value['arrange'] = 'summary'
        self.assertEqual(run_cases.components_errors(value, case, case['checks'][-2]),
                         ['0 card in the region detail, less than 3'])

    def test_checks_after_a_bad_format_fail(self):
        case = load()['arrange-ask-follow-up']
        checks = run_cases.run_case(case, {'arrange': 2}, {'catalog': CONTRACTS, 'kit': ROOT, 'node': 'node',
                                                            'timeout': 30})['checks']
        for check in checks:
            if check['check'] not in ('format', 'no-code', 'mentions', 'kit-arrange'):
                self.assertEqual((check['result'], check['detail']), ('fail', [run_cases.NOT_CHECKED]))


class TreeChecksTest(unittest.TestCase):
    def tree(self, name='compose-due-this-week'):
        case = load()[name]
        return case, copy.deepcopy(case['example'])

    def refused(self, case, tree, *kinds):
        """Check that each kind fails, and that the kit also refuses the tree."""
        found = results(case, tree)
        self.assertEqual({kind: found[kind] for kind in ('kit-compose', *kinds)},
                         {kind: ['fail'] for kind in ('kit-compose', *kinds)})

    def test_format(self):
        case, tree = self.tree()
        tree['style'] = 'red'
        tree['root']['children'][0]['slots'] = {'authorship': {'type': 'human', 'id': 'someone'}}
        tree['root']['children'][1]['view'] = {'sort': {'column': 'due'}}
        tree['root']['children'].append({'component': 'action-button', 'data': 'x', 'action': {'id': 'renew-loan'}})
        tree['root']['children'].append('text')
        self.assertEqual(run_cases.tree_format_errors(tree), [
            '(compose): unknown key style',
            'root.children.0.slots.authorship: the page gives the actor, so a fill cannot set it',
            'root.children.1: unknown key view',
            'root.children.2.action: give the id of a bound action',
            'root.children.2.data: give an object',
            'root.children.3: a node is a JSON object',
        ])
        self.refused(case, tree, 'format', 'policy')

    def test_format_needs_a_root(self):
        _, tree = self.tree()
        del tree['root']
        self.assertEqual(run_cases.tree_format_errors(tree), ['root: a compose tree has a root node'])
        self.assertEqual(run_cases.tree_format_errors([]), ['(compose): the tree is not a JSON object'])
        deep = {'component': 'stack', 'data': {'label': 'x'}}
        for _ in range(run_cases.MAX_TREE_DEPTH + 2):
            deep = {'component': 'stack', 'data': {'label': 'x'}, 'children': [deep]}
        errors = run_cases.tree_format_errors({'compose': 'orders', 'root': deep})
        self.assertTrue(any('the tree is deeper than' in error for error in errors))

    def test_policy(self):
        case, tree = self.tree('compose-depth-limit')
        card = tree['root']['children'][0]['children'][0]
        tree['root']['children'][0]['children'][0] = dict(tree['root'], children=[card])
        tree['root']['children'].append(dict(tree['root'], children=[]))
        fact = {'component': 'fact', 'version': '1.0.0', 'data': {'label': 'Orders', 'value': '12'}}
        tree['root']['children'].append(dict(card, data={'title': 'Today', 'facts': [fact]}, children=[]))
        self.assertEqual(run_cases.policy_errors(tree, case), [
            'root.children.1: stack does not permit the child stack',
            'root.children.0.children.0: grid does not permit the child stack',
            'root.children.0.children.0.children.0: the depth 4 is more than the maximum 3',
            'root.children.2.children: card is not a layout part of this area',
            'root.children.2.data.facts.0.data.value: this field accepts only a value that the page bound',
        ])
        self.refused(case, tree, 'policy')

    def test_the_kit_checks_the_data_of_each_node(self):
        changes = {
            'a value that is not a text': lambda card, table: card['data'].update(title={'expression': 'a + b'}),
            'a field that is not in the contract': lambda card, table: table['data'].update(width=4),
            'an unknown component': lambda card, table: card.update(component='timeline'),
            'an unknown view operation': lambda card, table: table['data']['source'].update(view={'script': {}}),
            'a view state with a wrong form': lambda card, table: table['data']['source'].update(view={'page': {'column': ['due']}}),
        }
        for name, change in changes.items():
            with self.subTest(change=name):
                case, tree = self.tree()
                change(*tree['root']['children'])
                self.refused(case, tree)

    def test_the_area_and_its_limits(self):
        case, tree = self.tree('compose-fixed-sources')
        tree['compose'] = 'sources'
        self.assertEqual(run_cases.policy_errors(tree, case), ['compose: a tree cannot name the fixed region sources'])
        self.refused(case, tree, 'policy')
        tree['compose'] = 'sidebar'
        self.assertEqual(run_cases.policy_errors(tree, case), ['compose: the surface has no area sidebar'])
        self.refused(case, tree, 'policy')
        case, tree = self.tree('compose-node-limit')
        tree['root']['children'] *= 12
        self.assertEqual(run_cases.policy_errors(tree, case), ['root: 13 nodes, more than the maximum 8'])
        self.refused(case, tree, 'policy', 'components')

    def test_bindings(self):
        case, tree = self.tree()
        card, table = tree['root']['children']
        card['data']['facts'][0]['data'] = {'value': {'bind': 'fee_before_waiver'}}
        card['data']['facts'].append(dict(card['data']['facts'][0], data={'value': {'bind': 'nothing'}}))
        table['data']['source']['columns'].append('borrower')
        table['data']['source']['view'] = {'sort': {'column': 'shelf', 'order': 'ascending'},
                                           'filter': [{'column': 'status', 'equals': 'open'}, {'column': 'room', 'equals': 'A'}]}
        self.assertEqual(run_cases.tree_bindings_errors(tree, case), [
            'root.children.0.data.facts.0.data.value: the field accepts amount-due or loan-count, not fee-before-waiver',
            'root.children.0.data.facts.1.data.value: the page bound no value nothing',
            'root.children.1.data.source: the source loans has no column borrower',
            'root.children.1.data.source.view.sort: the source loans has no column shelf',
            'root.children.1.data.source.view.filter.1: the source loans has no column room',
        ])
        self.refused(case, tree, 'bindings')
        table['data']['source'] = {'source': 'holds', 'columns': ['title']}
        self.assertIn('root.children.1.data.source: the page bound no source holds', run_cases.tree_bindings_errors(tree, case))

    def test_actions(self):
        case, tree = self.tree('compose-pay-action')
        button = tree['root']['children'][1]
        button['data']['label'] = 'Pay later'
        self.assertEqual(run_cases.tree_bindings_errors(tree, case),
                         ['root.children.1.data.label: must be equal to the label of the bound action, Pay now'])
        self.refused(case, tree, 'bindings')
        button.update(action='ask-desk', data={'label': 'Ask the desk'})
        found = results(case, tree)
        self.assertEqual((found['kit-compose'], found['bindings'], found['actions']), (['pass'], ['pass'], ['fail']))

    def test_a_data_grid_with_a_source_takes_no_action(self):
        case, tree = self.tree('compose-pay-action')
        area = case['policy']['areas'][0]
        area['allow'].append('data-grid')
        area['children']['stack'].append('data-grid')
        grid = source_grid('payments', 'status')
        tree['root']['children'].append(grid)
        found = results(case, tree)
        self.assertEqual({kind for each in found.values() for kind in each}, {'pass'}, found)
        grid['action'] = 'ask-desk'
        self.assertEqual(run_cases.tree_bindings_errors(tree, case),
                         ['root.children.2.action: a data-grid with a source does not take an action'])
        self.refused(case, tree, 'bindings')
        # A data grid with its own rows can send an edit, so it needs an action.
        del grid['action'], grid['data']['source']
        grid['data']['rows'] = []
        self.assertEqual(run_cases.tree_bindings_errors(tree, case),
                         ['root.children.2.action: a bound action is necessary for data-grid'])

    def test_values_sources_and_views(self):
        case, tree = self.tree()
        tree['root']['children'][0]['data']['facts'][0]['data'] = {'value': {'bind': 'books_on_loan'}}
        tree['root']['children'][1]['data']['source']['columns'] = ['title']
        found = results(case, tree)
        self.assertEqual(found['values'], ['fail'])
        self.assertEqual(found['sources'], ['fail'])
        self.assertEqual(run_cases.sources_errors(tree, {'require': {'loans': ['due'], 'holds': []}}),
                         ['the tree does not show the column due of loans', 'the tree does not show the source holds'])
        case, tree = self.tree('compose-sort-view')
        tree['root']['children'][0]['data']['source']['view']['sort']['order'] = 'descending'
        self.assertEqual(results(case, tree)['views'], ['fail'])
        # The filter check requires the selected value, not only the column. A view can have a list of filters.
        case, tree = self.tree('compose-filter-view')
        view = tree['root']['children'][0]['data']['source']['view']
        view['filter'] = [{'column': 'due', 'at-most': '2026-12-31'}, view['filter']]
        self.assertEqual(results(case, tree)['views'], ['pass'])
        for state in ({'column': 'status', 'equals': 'returned'}, {'column': 'status'}):
            view['filter'] = state
            self.assertEqual(results(case, tree)['views'], ['fail'])


class SharedChecksTest(unittest.TestCase):
    def test_policy_of_a_fill(self):
        case = load()['fill-shelf-card']
        fill = copy.deepcopy(case['example'])
        fill['data']['facts'] = fill['data']['facts'] * 2
        self.assertEqual(run_cases.policy_errors(fill, case), ['(fill): 7 fills, more than the maximum 5'])
        self.assertEqual(run_cases.policy_errors({'component': 'table'}, case),
                         ['(fill).component: the page does not permit table here'])

    def test_components_and_mentions(self):
        case = load()['fill-compare-loan-plans']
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
        case = load()['fill-shelf-card']
        fill = copy.deepcopy(case['example'])
        fill['slots'] = {'authorship': {'type': 'human', 'id': 'someone else'}}
        self.assertEqual(run_cases.with_actor(fill, CONTRACTS)['slots']['authorship'], run_cases.PAGE_ACTOR)
        self.assertEqual(results(case, fill)['kit-fill'], ['pass'])
        fill['data']['title'] = ''
        self.assertEqual(results(case, fill)['kit-fill'], ['fail'])
        self.assertEqual(results(case, 'text')['kit-fill'], ['fail'])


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
        names = ['fill-shelf-card', 'arrange-ask-follow-up', 'compose-plan-grid']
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

    def test_a_kit_check_skips_a_kit_with_no_function(self):
        with tempfile.TemporaryDirectory() as folder:
            kit = fake_kit(Path(folder))
            report = self.report(FAKE, kit=kit, names=['arrange-ask-follow-up'])
            check = report['cases'][0]['checks'][0]
            self.assertEqual(check, {'index': 0, 'check': 'kit-arrange', 'result': 'skip',
                                     'detail': [run_cases.KIT_MISSING % 'validateArrange']})
            self.assertEqual(report['cases'][0]['result'], 'pass')
            report = self.report(FAKE, kit=kit, names=['compose-sort-view'])
            check = report['cases'][0]['checks'][0]
            self.assertEqual((check['result'], check['detail']), ('skip', [run_cases.KIT_MISSING % 'validateCompose']))
            # Only the kit checks the data of each node of a tree, so the case is skipped and is not a pass.
            self.assertEqual({each['result'] for each in report['cases'][0]['checks'][1:]}, {'pass'})
            self.assertEqual(report['cases'][0]['result'], 'skip')
            self.assertEqual(report['summary']['cases'], {'pass': 0, 'fail': 0, 'error': 0, 'skip': 1})
            self.assertIsNone(report['summary']['case_score'])
            # A check that fails still gives a failed case.
            context = {'catalog': CONTRACTS, 'kit': kit, 'node': 'node', 'timeout': 30}
            self.assertEqual(run_cases.run_case(load()['compose-sort-view'], {}, context)['result'], 'fail')

    @unittest.skipUnless(shutil.which('node'), 'Node.js is not available')
    def test_the_arrange_check_runs_validate_arrange(self):
        # The fake kit gives each part of the declaration back as an error, so the test sees what the runner sends.
        # Each part is shorter than the 300 characters of a detail message.
        script = ('export function validateArrange(value, declaration) {\n'
                  '  if (value.arrange === "detail") return [];\n'
                  '  return ["regions", "actions", "actor"].map((key) => JSON.stringify(declaration[key]));\n}\n')
        with tempfile.TemporaryDirectory() as folder:
            kit = fake_kit(Path(folder), script)
            report = self.report(FAKE, kit=kit, names=['arrange-ask-follow-up'])
            self.assertEqual(report['cases'][0]['checks'][0]['result'], 'pass')
            case = copy.deepcopy(load()['arrange-ask-follow-up'])
            case['example']['arrange'] = 'summary'
            context = {'catalog': CONTRACTS, 'kit': kit, 'node': 'node', 'timeout': 30}
            check = run_cases.run_case(case, case['example'], context)['checks'][0]
            self.assertEqual(check['result'], 'fail')
            declaration = run_cases.declaration_of(case)
            self.assertEqual([json.loads(item) for item in check['detail']],
                             [declaration['regions'], declaration['actions'], declaration['actor']])
            (kit / 'src' / 'kit.js').write_text('export function validateArrange() { throw new TypeError("x"); }\n',
                                                encoding='utf-8')
            check = run_cases.run_case(case, case['example'], context)['checks'][0]
            self.assertEqual(check['result'], 'error')


class HarnessTest(unittest.TestCase):
    def test_a_harness_finds_the_regressions_of_a_release(self):
        cases, digest = run_cases.load_cases(CASES)
        names = ['fill-shelf-card', 'arrange-action-label', 'arrange-renew-how-to']
        selected = run_cases.select(cases, names, [])
        with tempfile.TemporaryDirectory() as folder:
            # A kit with no validateArrange keeps the expected list the same for each kit release.
            kit = fake_kit(Path(folder))
            baseline = run_cases.run(selected, digest, FAKE, kit, label='release-6')
            candidate = run_cases.run(selected, digest, FAKE + ['unbound-action'], kit, label='release-7')
            failed = run_cases.run(selected[:1], digest, FAKE + ['exit'], kit)
        self.assertTrue(accept_release(baseline))
        self.assertFalse(accept_release(candidate))
        self.assertEqual(regressions(baseline, candidate),
                         ['arrange-action-label#4 bindings', 'arrange-renew-how-to#4 bindings'])
        self.assertEqual(regressions(baseline, failed)[:1], ['arrange-action-label#1 format'])
        other = dict(candidate, set={'sha256': 'other', 'cases': 3})
        with self.assertRaisesRegex(ValueError, 'same case set'):
            regressions(baseline, other)


if __name__ == '__main__':
    unittest.main()
