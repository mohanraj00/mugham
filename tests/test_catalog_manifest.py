"""The catalog manifest (docs/contracts/catalog-manifest.md). Each expected value comes from the rules there."""
import copy
import json
from pathlib import Path
import re
import shutil
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import catalog  # noqa: E402
import manifest  # noqa: E402

CONTRACTS, ERRORS = catalog.load_catalog(ROOT / 'catalog')
MANIFEST = json.loads((ROOT / manifest.FILES[0]).read_text(encoding='utf-8'))


class ManifestTest(unittest.TestCase):
    def test_the_committed_manifest_agrees_with_the_contracts(self):
        self.assertEqual(ERRORS, [])
        self.assertEqual(manifest.manifest_errors(CONTRACTS), [])
        self.assertEqual(catalog.schema_errors(MANIFEST, catalog.load_schema('manifest.schema.json')), [])

    def test_a_changed_contract_or_a_missing_file_is_an_error(self):
        changed = copy.deepcopy(CONTRACTS)
        changed['field']['data']['value']['max_length'] = 8
        message = '%s: does not agree with the contracts. Run python3 -B tools/build.py --write-catalog-manifest.'
        self.assertEqual(manifest.manifest_errors(changed), [message % name for name in manifest.FILES])
        # A changed description changes only the digest.
        words = copy.deepcopy(CONTRACTS)
        words['field']['description'] += ' '
        self.assertEqual(len(manifest.manifest_errors(words)), 2)
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for name in ('src/version.js', 'src/actions/binding-keys.json', manifest.FILES[0]):
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(ROOT / name, root / name)
            self.assertEqual(manifest.manifest_errors(CONTRACTS, root), [message % manifest.FILES[1]])

    def test_each_contract_is_there_and_each_field_that_is_editable_or_takes_a_bound_value(self):
        self.assertEqual({name: entry['version'] for name, entry in MANIFEST['contracts'].items()},
                         {name: contract['version'] for name, contract in CONTRACTS.items()})
        for name, contract in CONTRACTS.items():
            expected = {key for key, field in contract['data'].items() if field.get('editable') or field.get('bind')}
            self.assertEqual(set(MANIFEST['contracts'][name]['fields']), expected, name)
        # No label of a person goes into the manifest.
        self.assertNotIn('label', MANIFEST['contracts']['multi-choice-field']['fields']['value']['items'])

    def test_the_entry_of_a_field(self):
        fields = lambda name: MANIFEST['contracts'][name]['fields']
        self.assertEqual(fields('date-field'), {'value': {
            'type': 'date', 'required': False, 'editable': True, 'model_text': True, 'bind': {'label': 'label'},
            'limited_by': ['earliest', 'latest']}})
        self.assertEqual(fields('number-cell'), {'value': {
            'type': 'number', 'required': False, 'editable': False, 'model_text': True, 'bind': {'label_of': 'column'}}})
        self.assertEqual(fields('multi-choice-field')['value']['limited_by'], ['choices', 'max_items', 'min_items'])
        self.assertEqual(fields('card'), {})
        bounded = copy.deepcopy(CONTRACTS)
        bounded['fact']['data']['value'].update(model_text=False, bind={'label': 'label', 'meanings': ['amount-due']})
        entry = manifest.manifest(bounded, '1.0.0', {})['contracts']['fact']['fields']['value']
        self.assertEqual((entry['model_text'], entry['bind']['meanings']), (False, ['amount-due']))

    def test_a_form_accepts_the_field_contracts_of_the_catalog_readme(self):
        readme = (ROOT / 'catalog/README.md').read_text(encoding='utf-8')
        section = readme.split('\n### Input types\n', 1)[1].split('\n\nOmit', 1)[0]
        self.assertEqual(MANIFEST['actions']['editable-form']['accepts'], sorted(re.findall(r'^\| `([a-z-]+)` \|', section, re.M)))
        self.assertEqual(MANIFEST['actions']['data-grid']['accepts'], ['choice-cell', 'date-cell', 'number-cell', 'text-cell'])
        self.assertEqual(MANIFEST['actions']['form-card']['accepts'], sorted(CONTRACTS['form-line']['data']['field']['names']))
        self.assertEqual(MANIFEST['contracts']['field-group']['fields']['items']['accepts'],
                         sorted(CONTRACTS['group-item']['data']['fields']['items']['names']))
        self.assertNotIn('accepts', MANIFEST['actions']['action-button'])
        for key in ('editable', 'typed', 'time_zones'):
            self.assertIn(key, MANIFEST['actions']['editable-form']['binding'])

    def test_a_number_has_the_form_of_ecmascript(self):
        for value, text in ((1.0, '1'), (-0.0, '0'), (0.1, '0.1'), (1e-6, '0.000001'), (1e-7, '1e-7'), (1.25e-7, '1.25e-7'),
                            (123456789012345680000.0, '123456789012345680000'), (1e21, '1e+21'), (-12.5, '-12.5'), (2 ** 53, '9007199254740992'),
                            (10 ** 21, '1e+21'), (5e-324, '5e-324'), (100, '100')):
            self.assertEqual(manifest.number_text(value), text)
        for value in (float('inf'), float('nan')):
            with self.assertRaises(ValueError):
                manifest.number_text(value)


if __name__ == '__main__':
    unittest.main()
