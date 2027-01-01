"""Tests of tools/catalog.py. Each expected result comes from catalog/schema/README.md."""
import copy
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import catalog  # noqa: E402

LOAN = {
    'format': 2, 'name': 'loan-card', 'version': '0.1.0', 'kind': 'component',
    'description': 'A synthetic library loan.', 'ai_content': True,
    'slots': {'authorship': {'required': True}, 'citation': {'required': False}},
    'data': {
        'title': {'type': 'text', 'label': 'Title', 'required': True, 'max_length': 80},
        'due': {'type': 'date', 'label': 'Due date', 'required': True},
        'renewals': {'type': 'integer', 'label': 'Renewals', 'required': False, 'minimum': 0, 'maximum': 3},
        'status': {'type': 'enum', 'label': 'Status', 'required': False, 'values': ['on_loan', 'late']},
        'facts': {'type': 'list', 'label': 'Facts', 'required': False, 'max_items': 2,
                  'items': {'type': 'text', 'label': 'Fact', 'required': True, 'max_length': 40}},
    },
    'states': ['default', 'pending', 'done', 'error'],
    'tokens': ['color.surface', 'space.2'],
    'accessibility': {'role': 'article', 'name': {'field': 'title'}, 'keyboard': ['Tab'],
                      'forced_colors': True, 'reduced_motion': True},
}
GRID = {
    'format': 2, 'name': 'loan-grid', 'version': '0.1.0', 'kind': 'component',
    'description': 'A grid of loans.', 'ai_content': False,
    'data': {'label': {'type': 'text', 'label': 'Label', 'required': True, 'max_length': 40},
             'cards': {'type': 'list', 'label': 'Loans', 'required': True, 'max_items': 3,
                       'items': {'type': 'component', 'label': 'Loan', 'required': True, 'name': 'loan-card'}}},
    'states': ['default', 'empty'], 'tokens': [],
    'accessibility': {'role': 'list', 'name': {'field': 'label'}, 'keyboard': [], 'forced_colors': True, 'reduced_motion': True},
}
NESTED = {'component': 'loan-card', 'version': '0.1.0',
          'data': {'title': 'Field guide to moss', 'due': '2026-12-01', 'renewals': 1, 'facts': ['Shelf 4', 'Floor 2']}}
# Only the outer fill has slots. A nested fill takes the slots of its outer fill.
FILL = {**NESTED, 'slots': {'authorship': {'type': 'agent', 'id': 'agent-check'}}}


def changed(base, path, value):
    result = copy.deepcopy(base)
    target = result
    for key in path[:-1]:
        target = target[key]
    if value is KeyError:
        del target[path[-1]]
    else:
        target[path[-1]] = value
    return result


class ContractTest(unittest.TestCase):
    def errors(self, contract, catalog_map=None):
        return catalog.contract_errors(contract, 'loan-card.json' if contract.get('name') == 'loan-card' else None,
                                       catalog_map)

    def test_a_valid_contract_has_no_errors(self):
        self.assertEqual(self.errors(LOAN), [])

    def test_schema_errors_have_a_path(self):
        cases = [
            (('kind',), 'widget', 'kind'),
            (('version',), '1.0', 'version'),
            (('format',), 1, 'format'),
            (('data', 'title', 'max_length'), KeyError, 'data.title'),
            (('data', 'title', 'html'), True, 'data.title'),
            (('accessibility', 'forced_colors'), False, 'accessibility.forced_colors'),
            (('actions',), {'renew': {'tool': 'library.renew'}}, 'actions'),
            (('tokens',), ['Color'], 'tokens[0]'),
            (('style',), 'x', 'style'),
        ]
        for path, value, where in cases:
            with self.subTest(path=path):
                found = self.errors(changed(LOAN, path, value))
                self.assertTrue(any(error.startswith(where) for error in found), found)

    def test_a_constant_compares_by_value(self):
        for value in [2.0, 2e0]:
            with self.subTest(value=value):
                self.assertNotIn('format: must be 2', self.errors(changed(LOAN, ('format',), value)))
        self.assertIn('format: must be 2', self.errors(changed(LOAN, ('format',), True)))
        self.assertTrue(catalog.canonical([1.0, {'a': 2.0}]) == catalog.canonical([1, {'a': 2}]))
        self.assertTrue(catalog.canonical(True) != catalog.canonical(1))

    def test_rule_1_name_agrees_with_file_name(self):
        self.assertIn('name: must agree with the file name other.json',
                      catalog.contract_errors(LOAN, 'other.json'))

    def test_rule_2_default_state(self):
        self.assertIn('states: must include default', self.errors(changed(LOAN, ('states',), ['pending', 'done', 'error'])))

    def test_format_2_has_no_actions_block(self):
        # Format 2 removes the actions block. The application binds each tool in code. See catalog/README.md.
        self.assertEqual(self.errors(changed(LOAN, ('actions',), {})), ['actions: unknown key'])

    def test_rule_3_name_field(self):
        self.assertIn('accessibility.name: the field must be a required text field',
                      self.errors(changed(LOAN, ('accessibility', 'name'), {'field': 'due'})))
        self.assertIn('accessibility.name: the field must be a required text field',
                      self.errors(changed(LOAN, ('accessibility', 'name'), {'field': 'missing'})))

    def test_rule_3_role_none_has_no_name(self):
        self.assertIn('accessibility.name: a component with the role none has no accessible name',
                      self.errors(changed(LOAN, ('accessibility', 'role'), 'none')))
        self.assertIn('accessibility.name: a component with a role needs an accessible name',
                      self.errors(changed(LOAN, ('accessibility', 'name'), KeyError)))
        plain = changed(changed(LOAN, ('accessibility', 'role'), 'none'), ('accessibility', 'name'), KeyError)
        self.assertEqual(self.errors(plain), [])

    def test_rule_4_limits(self):
        self.assertIn('data.title: min_length is more than max_length',
                      self.errors(changed(LOAN, ('data', 'title', 'min_length'), 81)))
        self.assertIn('data.renewals: minimum is more than maximum',
                      self.errors(changed(LOAN, ('data', 'renewals', 'minimum'), 4)))

    def test_rule_5_component_fields(self):
        self.assertIn('data.cards.items: no contract has the name loan-card',
                      catalog.contract_errors(GRID, None, {'loan-grid': GRID}))
        self.assertEqual(catalog.contract_errors(GRID, None, {'loan-grid': GRID, 'loan-card': LOAN}), [])
        loop = changed(GRID, ('data', 'cards', 'items', 'name'), 'loan-grid')
        self.assertIn('data.cards.items: the contract contains itself through loan-grid',
                      catalog.contract_errors(loop, None, {'loan-grid': loop}))

    def test_rule_6_ai_content_needs_a_required_authorship_slot(self):
        expected = ['slots.authorship: a contract with ai_content must declare a required authorship slot']
        self.assertEqual(self.errors(changed(LOAN, ('slots',), KeyError)), expected)
        self.assertEqual(self.errors(changed(LOAN, ('slots', 'authorship'), KeyError)), expected)
        self.assertEqual(self.errors(changed(LOAN, ('slots', 'authorship', 'required'), False)), expected)
        self.assertEqual(self.errors(changed(changed(LOAN, ('slots',), KeyError), ('ai_content',), False)), [])

    def test_rule_10_and_11_model_text_and_bind(self):
        amount = {'type': 'text', 'label': 'Amount', 'required': False, 'max_length': 40,
                  'bind': {'label': 'title', 'meanings': ['amount-due']}}
        bound = changed(LOAN, ('data', 'amount'), amount)
        self.assertEqual(self.errors(bound), [])
        self.assertEqual(self.errors(changed(bound, ('data', 'amount', 'model_text'), False)), [])
        self.assertEqual(self.errors(changed(bound, ('data', 'amount', 'model_text'), True)), [])
        self.assertEqual(self.errors(changed(bound, ('data', 'amount', 'bind', 'meanings'), KeyError)), [])
        no_bind = changed(changed(bound, ('data', 'amount', 'bind'), KeyError), ('data', 'amount', 'model_text'), False)
        self.assertEqual(self.errors(no_bind), ['data.amount.model_text: a field with model_text false must declare bind'])
        for label in ['amount', 'due', 'other']:
            with self.subTest(label=label):
                self.assertEqual(self.errors(changed(bound, ('data', 'amount', 'bind', 'label'), label)),
                                 [f'data.amount.bind.label: the contract has no other text field {label} with no bind'])
        two = changed(bound, ('data', 'title', 'bind'), {'label': 'amount'})
        self.assertEqual(self.errors(two), [
            'data.title.bind.label: the contract has no other text field amount with no bind',
            'data.amount.bind.label: the contract has no other text field title with no bind'])
        nested = changed(LOAN, ('data', 'facts', 'items', 'bind'), {'label': 'title'})
        self.assertEqual(self.errors(nested), ['data.facts.items.bind: only a top-level field can take a bound value'])
        self.assertEqual(self.errors(changed(bound, ('data', 'amount', 'bind', 'meanings'), ['Amount due'])),
                         ['data.amount.bind.meanings[0]: does not agree with the pattern ^[a-z][a-z0-9]*(-[a-z0-9]+)*$'])
        self.assertEqual(self.errors(changed(bound, ('data', 'amount', 'bind', 'label'), KeyError)),
                         ['data.amount.bind: missing key label'])
        # Each scalar type takes a binding, and a list of scalars also.
        self.assertEqual(self.errors(changed(LOAN, ('data', 'due', 'bind'), {'label': 'title'})), [])
        self.assertEqual(self.errors(changed(LOAN, ('data', 'due', 'bind'), {'label_of': 'column'})), [])
        self.assertEqual(self.errors(changed(LOAN, ('data', 'due', 'bind'), {'label': 'title', 'label_of': 'column'})),
                         ['data.due.bind: must have only one of label and label_of'])
        self.assertTrue(self.errors(changed(LOAN, ('data', 'due', 'bind'), {'label_of': 'row'})))
        dates = {'type': 'list', 'label': 'Dates', 'required': False, 'max_items': 2, 'bind': {'label': 'title'},
                 'items': {'type': 'date', 'label': 'Date', 'required': True}}
        self.assertEqual(self.errors(changed(LOAN, ('data', 'dates'), dates)), [])
        self.assertEqual(self.errors(changed(LOAN, ('data', 'dates'), dict(dates, items={'type': 'boolean', 'label': 'Flag', 'required': True}))),
                         ['data.dates.bind: the items of a list with a bound value must be text or date or number'])

    def test_a_number_field_with_model_text_false_refuses_a_literal(self):
        bound = changed(changed(LOAN, ('data', 'renewals', 'bind'), {'label': 'title'}), ('data', 'renewals', 'model_text'), False)
        self.assertEqual(self.errors(bound), [])
        self.assertEqual(catalog.value_errors(2, bound['data']['renewals'], 'data.renewals', {}, 0),
                         ['data.renewals: this field takes only a value that the page bound, as { "bind": "<name>" }'])

    def test_the_slots_of_a_contract(self):
        self.assertEqual(self.errors(changed(LOAN, ('slots',), {})), ['slots: fewer than 1 keys'])
        self.assertEqual(self.errors(changed(LOAN, ('slots', 'stamp'), {'required': True})), ['slots: unknown key stamp'])
        self.assertEqual(self.errors(changed(LOAN, ('slots', 'citation'), {})), ['slots.citation: missing key required'])

    def test_the_validator_refuses_an_unknown_schema_keyword(self):
        with self.assertRaises(ValueError):
            catalog.schema_errors({}, {'type': 'object', 'format': 'email'})


class FillTest(unittest.TestCase):
    CATALOG = {'loan-card': LOAN, 'loan-grid': GRID}

    def errors(self, fill):
        return catalog.fill_errors(fill, self.CATALOG)

    def test_a_valid_fill_has_no_errors(self):
        self.assertEqual(self.errors(FILL), [])

    def test_an_undeclared_component_is_refused(self):
        self.assertEqual(self.errors(changed(FILL, ('component',), 'banner')),
                         ['component: no contract has the name banner'])

    def test_bad_fills(self):
        cases = [
            (('version',), '0.2.0', 'version: must be 0.1.0'),
            (('data', 'script'), 'x', 'data.script: the contract does not declare this field'),
            (('data', 'title'), KeyError, 'data.title: a required field is missing'),
            (('data', 'title'), 'x' * 81, 'data.title: more than 80 characters'),
            (('data', 'title'), 7, 'data.title: must be a string'),
            (('data', 'due'), '2026-02-30', 'data.due: must be a date as YYYY-MM-DD'),
            (('data', 'due'), '2026-2-3', 'data.due: must be a date as YYYY-MM-DD'),
            (('data', 'renewals'), True, 'data.renewals: must be an integer'),
            (('data', 'renewals'), 1.5, 'data.renewals: must be an integer'),
            (('data', 'renewals'), 9, 'data.renewals: more than the maximum 3'),
            (('data', 'status'), 'lost', 'data.status: must be one of on_loan, late'),
            (('data', 'facts'), ['a', 'b', 'c'], 'data.facts: more than 2 items'),
            (('data', 'facts'), ['a', 5], 'data.facts[1]: must be a string'),
            (('actions',), [{'action': 'renew', 'arguments': {'loan_id': 'L-0001'}}], 'actions: unknown key'),
            (('actions',), [], 'actions: unknown key'),
            (('style',), 'x', 'style: unknown key'),
        ]
        for path, value, expected in cases:
            with self.subTest(path=path):
                self.assertIn(expected, self.errors(changed(FILL, path, value)))

    def test_markup_in_text_stays_unchanged_data(self):
        for value in ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '&lt;b&gt;']:
            fill = changed(FILL, ('data', 'title'), value)
            before = json.dumps(fill)
            self.assertEqual(self.errors(fill), [])
            self.assertEqual(json.dumps(fill), before)

    def test_nested_component_fills(self):
        grid = {'component': 'loan-grid', 'version': '0.1.0', 'data': {'label': 'Loans', 'cards': [NESTED, NESTED]}}
        self.assertEqual(self.errors(grid), [])
        wrong = changed(grid, ('data', 'cards', 1, 'component'), 'loan-grid')
        self.assertIn('data.cards[1].component: must be loan-card', self.errors(wrong))
        bad = changed(grid, ('data', 'cards', 0, 'data', 'due'), 'soon')
        self.assertIn('data.cards[0].data.due: must be a date as YYYY-MM-DD', self.errors(bad))

    def test_a_final_newline_does_not_agree_with_a_pattern(self):
        self.assertEqual(self.errors(changed(FILL, ('component',), 'loan-card\n')),
                         ['component: does not agree with the pattern ^[a-z][a-z0-9]*(-[a-z0-9]+)*$'])

    def test_an_integral_float_is_an_integer(self):
        self.assertEqual(self.errors(changed(FILL, ('data', 'renewals'), 2.0)), [])

    def test_a_very_large_integer_gives_an_error_and_no_crash(self):
        self.assertTrue(catalog.is_type(10 ** 400, 'number'))
        self.assertFalse(catalog.is_type(float('inf'), 'number'))
        self.assertIn('data.renewals: more than the maximum 3',
                      self.errors(changed(FILL, ('data', 'renewals'), 10 ** 400)))
        fill = catalog.parse_json('{"component": "loan-card", "version": "0.1.0", "data": {"title": "x", "renewals": 1%s}}' % ('0' * 400))
        self.assertIn('data.renewals: more than the maximum 3', self.errors(fill))

    def test_a_fill_that_is_not_an_object(self):
        self.assertEqual(self.errors([]), ['(fill): must be an object'])


class CatalogFolderTest(unittest.TestCase):
    def test_load_catalog_reads_each_contract(self):
        with tempfile.TemporaryDirectory() as work:
            folder = Path(work)
            (folder / 'schema').mkdir()
            (folder / 'loan-card.json').write_text(json.dumps(LOAN))
            (folder / 'loan-grid.json').write_text(json.dumps(GRID))
            contracts, errors = catalog.load_catalog(folder)
            self.assertEqual((sorted(contracts), errors), (['loan-card', 'loan-grid'], []))
            (folder / 'broken.json').write_text('{')
            self.assertTrue(catalog.load_catalog(folder)[1][0].startswith('broken.json: not valid JSON'))

    def test_a_bad_reference_in_a_referenced_contract_gives_errors_and_no_crash(self):
        broken = copy.deepcopy(LOAN)
        broken['data']['part'] = {'type': 'component', 'label': 'Part', 'required': False, 'name': []}
        with tempfile.TemporaryDirectory() as work:
            folder = Path(work)
            (folder / 'loan-card.json').write_text(json.dumps(broken))
            (folder / 'loan-grid.json').write_text(json.dumps(GRID))
            contracts, errors = catalog.load_catalog(folder)
        self.assertEqual(contracts, {})
        self.assertTrue(any(error.startswith('loan-card.json: data.part.name') for error in errors), errors)
        self.assertIn('loan-grid.json: data.cards.items: no valid contract has the name loan-card', errors)

    def test_the_project_catalog_is_valid(self):
        self.assertEqual(catalog.load_catalog(catalog.ROOT / 'catalog')[1], [])


if __name__ == '__main__':
    unittest.main()
