"""Tests of tools/composition_rules.py, with the shared cases that tests/composition-rules.test.mjs also reads."""
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import composition_rules  # noqa: E402

CASES = json.loads((ROOT / 'tests' / 'composition-rules.json').read_text(encoding='utf-8'))['cases']


def node(component, children=None, **data):
    value = {'component': component, 'data': data}
    if children is not None:
        value['children'] = children
    return value


class SharedCasesTest(unittest.TestCase):
    def test_each_shared_case(self):
        for case in CASES:
            with self.subTest(case['name']):
                if case['kind'] == 'fill':
                    errors = composition_rules.fill_rule_errors(case['fill'], '', case.get('width'))
                else:
                    errors = composition_rules.arrange_rule_errors({'items': case['items']}, case.get('width'))
                self.assertEqual(errors, case['errors'])


class TreeRulesTest(unittest.TestCase):
    def test_a_valid_tree_has_no_rule_error(self):
        tree = {'root': node('stack', [node('fact', label='Orders'), node('button', label='Open'),
                                       node('button', label='Close', emphasis='secondary')], label='Orders')}
        self.assertEqual(composition_rules.tree_rule_errors(tree), [])

    def test_the_children_of_a_node_are_one_group(self):
        tree = {'root': node('stack', [node('button', label='Open', emphasis='primary'), node('button', label='Close'),
                                       node('button', label='Save', emphasis='primary')], label='Orders')}
        self.assertEqual(composition_rules.tree_rule_errors(tree), [
            'root.children[2]: a group has one primary action at most, and root.children[0] is the primary action'
            ' (rule one-primary)'])

    def test_a_layout_part_with_no_children_is_an_empty_section(self):
        tree = {'root': node('stack', [node('grid', [], label='Plans')], label='Orders')}
        self.assertEqual(composition_rules.tree_rule_errors(tree), [
            'root.children[0].children: a layout part has one child or more (rule empty-section)'])

    def test_the_columns_of_a_bound_source_count_for_the_width(self):
        table = node('table', label='Orders', columns={'source': 'orders', 'columns': ['customer', 'item', 'pickup',
                                                                                     'total']})
        tree = {'root': node('stack', [table], label='Orders')}
        self.assertEqual(composition_rules.tree_rule_errors(tree, 'wide'), [])
        self.assertEqual(composition_rules.tree_rule_errors(tree, 'narrow'), [
            'root.children[0].data.columns: a narrow region shows 3 columns at most (rule grid-columns)'])

    def test_each_rule_has_a_code(self):
        self.assertEqual(composition_rules.RULE_CODES, ('one-primary', 'heading-order', 'empty-section', 'grid-columns'))


if __name__ == '__main__':
    unittest.main()
