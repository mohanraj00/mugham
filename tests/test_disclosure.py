"""The digest of the disclosure card (catalog/README.md, "The digest of the disclosure card")."""
import hashlib
import json
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class DisclosureDigestTest(unittest.TestCase):
    def setUp(self):
        text = (ROOT / 'catalog' / 'README.md').read_text(encoding='utf-8')
        code = re.search(r'```python\n(import hashlib, json.*?)```', text, re.S)
        self.names = {}
        exec(code[1], self.names)  # The function of the guide, so that a reader can copy it.

    def test_the_function_of_the_guide_gives_each_digest(self):
        cases = json.loads((ROOT / 'tests' / 'browser' / 'disclosure-digests.json').read_text(encoding='utf-8'))['cases']
        self.assertGreaterEqual(len(cases), 5)
        for case in cases:
            with self.subTest(case=case['name']):
                self.assertEqual(self.names['shown'](case['data']), case['shown'])

    def test_the_serialization_is_the_text_of_the_rules(self):
        # Written by hand from the rules.
        text = '["mu-disclosure-card/1","Why","Who",["Hop"],null,null,null,"text","Hi \\"A\\"",[[0,2,"token"]]]'
        data = {'purpose': 'Why', 'destination': 'Who', 'route': ['Hop'], 'text': 'Hi "A"',
                'spans': [{'start': 0, 'end': 2, 'form': 'token'}]}
        self.assertEqual(self.names['shown'](data), hashlib.sha256(text.encode('utf-8')).hexdigest())


if __name__ == '__main__':
    unittest.main()
