"""tools/source_shape.py and sourceShapeErrors in src/render/source.js give the same errors (mohanraj00/mugham#278).

The fill check of a field of the type source uses the two functions, so the Python validator and the kit agree on
each fill. All data is synthetic.
"""
import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import source_shape  # noqa: E402

OPERATIONS = ['sort', 'filter', 'group', 'page', 'expand']
BASE = {'source': 'loans', 'columns': ['title', 'due']}
VALUES = [
    BASE,
    {**BASE, 'view': {'sort': {'column': 'due', 'order': 'descending'}, 'page': {'size': 25, 'index': 3}}},
    {**BASE, 'view': {'filter': [{'column': 'status', 'one-of': ['open', 'late']}, {'column': 'fee', 'at-least': 0.5}]}},
    {**BASE, 'view': {'filter': {'column': 'title', 'equals': '=SUM(A1:A9)'}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'contains': 'a && b'}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'contains': 'total(x)'}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'contains': 'window'}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'contains': 'a.b.c'}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'contains': 'Night birds (second edition)'}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'like': 'x'}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'equals': 'x', 'contains': 'y'}}},
    {**BASE, 'view': {'filter': {'column': 'Title', 'equals': 'x'}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'one-of': []}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'equals': 'é' * 201}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'equals': '\U0001F600' * 100}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'equals': '\U0001F600' * 101}}},
    {**BASE, 'view': {'filter': [{'column': 'title', 'equals': 'x'}] * 9}},
    {**BASE, 'view': {'group': {'column': 'title'}, 'expand': {'key': 'L-1'}}},
    {**BASE, 'view': {'group': {'column': 'title', 'collapsed': ['absent']}}},
    {**BASE, 'view': {'group': {'column': 'title', 'collapsed': ['x' * 10000]}}},
    {**BASE, 'view': {'group': {'column': 'title', 'collapsed': ['x' * 10001]}}},
    {**BASE, 'view': {'group': {'column': 'title', 'collapsed': ['<script>', None, '']}}},
    {**BASE, 'view': {'group': {'column': 'title', 'collapsed': [{}, True, 1, True]}}},
    {**BASE, 'view': {'group': {'column': 'title', 'collapsed': list(range(501))}}},
    {**BASE, 'view': {'group': {'column': 'title', 'collapsed': list(range(10001))}}},
    {**BASE, 'view': {'group': {'column': 'title', 'collapsed': 'open'}}},
    {**BASE, 'view': {'expand': {'key': '<script>' + 'x' * 501}}},
    {**BASE, 'view': {'pivot': {}}},
    {**BASE, 'view': {'sort': {'column': 'due'}}},
    {**BASE, 'view': {'sort': {'column': 'due', 'order': 'up', 'by': 1}}},
    {**BASE, 'view': {'page': {'size': 0, 'index': -1}}},
    {**BASE, 'view': {'page': {'size': 10.5, 'index': 10001}}},
    {**BASE, 'view': []},
    {**BASE, 'fetch': 'loans', '=x': 1},
    {'source': 'Loans', 'columns': []},
    {'source': 'loans', 'columns': ['title', 'title', 'Due', 7]},
    {'source': 'loans', 'columns': ['c%d' % index for index in range(65)]},
    {'source': 'loans'},
    'loans',
    None,
    [BASE],
    {**BASE, 'view': {'filter': {'column': 'title', 'equals': {'deep': [[[[[['x']]]]]]}}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'one-of': list(range(501))}}},
    {**BASE, 'view': {'filter': {'column': 'title', 'equals': 1.5}}},
    {**BASE, 'view': {'filter': {'column': 'fee', 'at-most': True}}},
]

SCRIPT = """
const { sourceShapeErrors } = await import(process.argv[1]);
const input = JSON.parse(await new Promise((done) => { let text = ''; process.stdin.on('data', (part) => { text += part; });
  process.stdin.on('end', () => done(text)); }));
process.stdout.write(JSON.stringify(input.values.map((value) => sourceShapeErrors(value, input.operations, 'data.source'))));
"""


@unittest.skipUnless(shutil.which('node'), 'Node.js is not available')
class SourceShapeTest(unittest.TestCase):
    def test_the_python_and_the_kit_shape_checks_give_the_same_errors(self):
        module = (ROOT / 'src/render/source.js').as_uri()
        result = subprocess.run(['node', '--input-type=module', '-e', SCRIPT, module], input=json.dumps(
            {'values': VALUES, 'operations': OPERATIONS}).encode('utf-8'), capture_output=True, timeout=60, check=True)
        kit = json.loads(result.stdout)
        self.assertEqual(len(kit), len(VALUES))
        for value, expected in zip(VALUES, kit):
            with self.subTest(value=json.dumps(value)[:120]):
                self.assertEqual(source_shape.source_shape_errors(value, OPERATIONS, 'data.source'), expected)

    def test_a_valid_value_has_no_errors_and_each_bad_value_has_errors(self):
        self.assertEqual(source_shape.source_shape_errors(VALUES[1], OPERATIONS, 'data.source'), [])
        self.assertTrue(all(source_shape.source_shape_errors(value, OPERATIONS, 'data.source') for value in VALUES[3:8]))
        self.assertEqual(source_shape.source_shape_errors(VALUES[8], OPERATIONS, 'data.source'), [])


if __name__ == '__main__':
    unittest.main()
