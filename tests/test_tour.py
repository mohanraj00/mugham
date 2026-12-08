"""The steps of the guided tour, examples/tour/tour.json. The expected results come from issue #288: the tour leads
the reader in order, first a card and an action, then forms, tables, evidence, the thread, an app, the adaptive
screens and the theme packs. Each step has a short text, a live example, the fill that made it, and a link to the
guide and the contract. tests/browser/quickstart.mjs opens each step in a browser."""
import json
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import catalog  # noqa: E402
EXAMPLES = ROOT / 'examples'
TOUR = json.loads((EXAMPLES / 'tour' / 'tour.json').read_text(encoding='utf-8'))
LIST = json.loads((EXAMPLES / 'examples.json').read_text(encoding='utf-8'))
DOCS = json.loads((EXAMPLES / 'docs.json').read_text(encoding='utf-8'))
PAGES = {example['path'] for group in LIST['groups'] for example in group['examples']}
# The order of the issue. A later step for arrange, compose, view operations or follow-up goes before themes.
FIRST = ['card-action', 'forms', 'tables', 'evidence', 'thread', 'apps']
LAST = 'themes'
ADAPTIVE = ['fill', 'arrange', 'compose', 'view-operations', 'follow-up']
CATALOG, CATALOG_ERRORS = catalog.load_catalog(ROOT / 'catalog')


class TourTest(unittest.TestCase):
    def test_the_steps_follow_the_order_of_the_issue(self):
        ids = [step['id'] for step in TOUR['steps']]
        self.assertEqual(ids[:len(FIRST)], FIRST)
        self.assertEqual(ids[-1], LAST)
        self.assertEqual(ids[len(FIRST):-1], ADAPTIVE)
        self.assertEqual(len(ids), len(set(ids)))

    def test_each_step_has_a_short_text_a_live_example_a_fill_a_guide_and_a_contract(self):
        for step in TOUR['steps']:
            with self.subTest(step=step['id']):
                # A step names a component or a contract path, and it can give its own fill.
                self.assertIn(set(step) - {'sample'}, [{'id', 'title', 'text', 'page', 'component', 'guide'},
                                                       {'id', 'title', 'text', 'page', 'contract', 'guide'}])
                self.assertRegex(step['id'], r'^[a-z][a-z-]{1,30}$')
                self.assertRegex(step['title'], r'^[A-Z][A-Za-z :]{2,40}$')
                self.assertRegex(step['text'], r'^[A-Z].{20,200}\.$')
                self.assertIn(step['page'], PAGES)
                self.assertIn(step['guide'], DOCS['guides'])
                if 'component' in step:
                    self.assertTrue((ROOT / 'catalog' / (step['component'] + '.json')).is_file())
                    self.assertIn('sample', step if 'sample' in step else DOCS['components'][step['component']])
                else:
                    self.assertRegex(step['contract'], r'^docs/contracts/[a-z0-9-]+\.schema\.json$')
                    self.assertTrue((ROOT / step['contract']).is_file())
                    self.assertIn('sample', step)

    def test_the_fill_of_each_step_is_valid(self):
        self.assertEqual(CATALOG_ERRORS, [])
        for step in TOUR['steps']:
            if 'sample' not in step:
                continue
            with self.subTest(step=step['id']):
                sample = step['sample']
                if 'component' in step:
                    self.assertEqual(sample['component'], step['component'])
                    self.assertEqual(catalog.fill_errors(sample, CATALOG), [])
                    continue
                # An arrange fill or a compose tree: its shape, then each item or node as a fill. The page gives the actor.
                schema = json.loads((ROOT / step['contract']).read_text(encoding='utf-8'))
                self.assertEqual(catalog.schema_errors(sample, schema), [])
                items = list(sample['items']) if 'items' in sample else [sample['root']]
                for item in items:
                    items.extend(item.get('children', []))
                    item = {key: value for key, value in item.items() if key not in ('action', 'children')}
                    if 'authorship' in CATALOG[item['component']].get('slots', {}):
                        item['slots'] = {**item.get('slots', {}), 'authorship': {'type': 'agent', 'id': 'tour-check'}}
                    self.assertEqual(catalog.fill_errors(item, CATALOG), [])

    def test_the_tour_page_is_a_list_page_with_the_frame_and_no_inline_code(self):
        page = (EXAMPLES / 'tour' / 'index.html').read_text(encoding='utf-8')
        self.assertIn("script-src 'self'", page)
        self.assertIn('<script type="module" src="../frame.js"></script>', page)
        self.assertIsNone(re.search(r'<script(?![^>]*\bsrc=)', page))
        self.assertIn('href="tour/"', (EXAMPLES / 'index.html').read_text(encoding='utf-8'))

    def test_the_tour_script_puts_no_text_into_markup(self):
        script = (EXAMPLES / 'tour' / 'tour.js').read_text(encoding='utf-8')
        for word in ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'Function(']:
            self.assertNotIn(word, script)


if __name__ == '__main__':
    unittest.main()
