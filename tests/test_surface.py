"""Tests of the snapshots of the stable surface in conformance/v1/surface/ and of tools/surface.py.

The expected results come from mohanraj00/mugham#17 and docs/decisions/0008-stable-contract.md, items I6 and I7.
"""
import copy
import json
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import surface  # noqa: E402
import tokens  # noqa: E402

RENAMED = ROOT / 'tests' / 'vectors' / 'renamed-tokens.json'


class SnapshotTest(unittest.TestCase):
    def test_the_kit_agrees_with_the_snapshots(self):
        self.assertEqual(surface.errors(), [])

    def test_the_parts_snapshot_has_the_exported_parts_of_the_card_grid(self):
        # The owner comment on #17 names card-title, card-status and card-toggle. Release 0.7.0 added card-tooltip.
        parts = surface.read('parts.json')
        names = {item['name'] for item in parts['exported'] if item['outer'] == 'mu-card-grid'}
        self.assertEqual(names, {'card-title', 'card-status', 'card-toggle', 'card-tooltip'})
        grid = parts['elements']['mu-card-grid']
        self.assertEqual({name: grid[name] for name in sorted(names)},
                         {'card-status': True, 'card-title': False, 'card-toggle': True, 'card-tooltip': True})
        self.assertIn('mu-thread', parts['elements'])
        for name in ('reason', 'next', 'details', 'copy', 'copy-status'):
            for element, declared in parts['elements'].items():
                with self.subTest(element=element, part=name):
                    self.assertIs(declared[name], True)

    def test_the_refusal_snapshot_has_the_text_of_issue_132(self):
        refusal = surface.read('refusal.json')
        self.assertEqual(refusal['reason'], 'This content did not show because it did not match the rules of the application.')
        self.assertEqual(refusal['next'],
                         'Ask for this content again. If the refusal shows again, tell the owner of the application.')
        self.assertEqual((refusal['details_label'], refusal['event']), ('Technical details', 'mu-refused'))

    def assertSnapshotNames(self, names, data):
        # Each name is a token name or an old name that a rename keeps.
        self.assertEqual(set(names), set(surface.current_tokens(data)))

    def test_the_tokens_snapshot_accepts_the_old_name_of_a_renamed_token(self):
        # After a rename, the snapshot keeps the old CSS name and gets the new name.
        data = tokens.load(RENAMED)
        self.assertSnapshotNames(['--mu-space-1', '--mu-space-new-name'], data)
        for names in (['--mu-space-1', '--mu-space-new-name', '--mu-space-other'], ['--mu-space-new-name', '--mu-space-old']):
            with self.subTest(names=names), self.assertRaises(AssertionError):
                self.assertSnapshotNames(names, data)

    def test_the_tokens_snapshot_has_each_token_name_and_each_page_attribute(self):
        snapshot = surface.read('tokens.json')
        self.assertEqual(snapshot['names'], sorted(snapshot['names']))
        self.assertSnapshotNames(snapshot['names'], tokens.load())
        self.assertEqual(sorted(snapshot['attributes']),
                         ['control-display', 'data-mu-density', 'data-mu-mode', 'data-mu-page', 'data-mu-theme'])

    def test_the_exports_snapshot_has_the_stable_functions(self):
        # Decision 0008, section 1, "Other kit functions".
        functions = surface.read('exports.json')['functions']
        self.assertLessEqual({'fill', 'createKit', 'mount', 'onAction', 'queueActions', 'validateFill', 'describe',
                              'toolSchema', 'createRunSteps', 'checkFill', 'correction'}, set(functions['src/kit.js']))
        self.assertIn('readEnvelope', functions['src/envelope/envelope.js'])
        self.assertLessEqual({'fillErrors', 'authorErrors'}, set(functions['src/render/validate.js']))
        self.assertIn('register', functions['src/render/registry.js'])
        self.assertLessEqual({'openQueue', 'memoryStore', 'indexedDbStore', 'queueFill'}, set(functions['src/offline/queue.js']))
        self.assertLessEqual({'read', 'statusFill'}, set(functions['src/offline/source.js']))

    def test_the_one_file_snapshot_keeps_only_stable_exports(self):
        snapshot = surface.read('exports.json')
        names = set(snapshot['functions']['src/mugham.js'])
        self.assertNotIn('src/mugham.js', snapshot['complete'])
        self.assertLessEqual({'defineComponents', 'defineThread', 'readOfflineSource', 'mount'}, names)
        self.assertFalse(names & {'bindFollowUp', 'validateFollowUp', 'bindSession', 'captureReplay', 'validateReplay',
                                  'showReplay', 'fillDiagnostics', 'MuCard'})

    def test_the_contract_lists_each_error_code_in_the_snapshot(self):
        docs = (ROOT / 'docs/contracts/composition.md').read_text(encoding='utf-8')
        section = docs.split('## Validation error codes', 1)[1].split('\n## ', 1)[0]
        self.assertEqual(re.findall(r'^\| `([a-z-]+)` \|', section, re.M), surface.read('error-codes.json')['codes'])


class PartRuleTest(unittest.TestCase):
    def setUp(self):
        self.snapshot = surface.read('parts.json')
        self.found = surface.current_parts()

    def errors(self):
        return surface.part_errors(self.snapshot, self.found)

    def test_a_removed_part_needs_a_major_release(self):
        del self.found['elements']['mu-card']['title']
        self.assertEqual(self.errors(), ['parts.json: the part title of mu-card is not in the kit. ' + surface.MAJOR])

    def test_a_part_with_a_new_name_needs_a_major_release(self):
        card = self.found['elements']['mu-card']
        card['heading'] = card.pop('title')
        self.assertEqual(self.errors(), ['parts.json: the part title of mu-card is not in the kit. ' + surface.MAJOR,
                                         'parts.json: the part heading of mu-card is new. ' + surface.ADD])

    def test_a_changed_guardrail_value_needs_a_major_release(self):
        # false to true for the list of the thread, and true to false for the message of the toast.
        for element, name in (('mu-thread', 'list'), ('mu-toast', 'message')):
            with self.subTest(part=name):
                found = copy.deepcopy(self.found)
                found['elements'][element][name] = not found['elements'][element][name]
                self.assertEqual(surface.part_errors(self.snapshot, found),
                                 ['parts.json: the part %s of %s has a different guardrail value. %s'
                                  % (name, element, surface.MAJOR)])

    def test_a_removed_element_needs_a_major_release(self):
        del self.found['elements']['mu-toast']
        self.assertEqual(self.errors(), ['parts.json: the element mu-toast is not in the kit. ' + surface.MAJOR])

    def test_a_new_part_and_a_new_element_ask_for_an_update_of_the_snapshot(self):
        self.found['elements']['mu-card']['footer'] = False
        self.found['elements']['mu-seed-tray'] = {'label': False}
        self.assertEqual(self.errors(), ['parts.json: the part footer of mu-card is new. ' + surface.ADD,
                                         'parts.json: the element mu-seed-tray is new. ' + surface.ADD])

    def test_a_removed_exported_part_needs_a_major_release(self):
        self.found['exported'] = [item for item in self.found['exported'] if item['name'] != 'card-tooltip']
        self.assertEqual(self.errors(), ['parts.json: the exported part card-tooltip of mu-card-grid is not in the kit,'
                                         ' or it has a different source. ' + surface.MAJOR])

    def test_an_exported_part_has_the_guardrail_value_of_its_inner_part(self):
        self.snapshot['elements']['mu-card']['title'] = self.found['elements']['mu-card']['title'] = True
        self.assertEqual(self.errors(), ['parts.json: the exported part card-title of mu-card-grid does not have the'
                                         ' guardrail value of its inner part.'])

    def test_a_new_exported_part_asks_for_an_update_of_the_snapshot(self):
        self.found['exported'].append({'outer': 'mu-card-grid', 'inner': 'mu-card', 'part': 'summary', 'name': 'card-summary'})
        self.assertEqual(self.errors(), ['parts.json: the exported part card-summary of mu-card-grid is new. ' + surface.ADD])


class TokenRuleTest(unittest.TestCase):
    def setUp(self):
        self.snapshot = surface.read('tokens.json')
        self.found = surface.current_tokens()

    def test_a_removed_token_name_needs_a_major_release(self):
        self.found.remove('--mu-color-text')
        self.assertEqual(surface.token_errors(self.snapshot, self.found),
                         ['tokens.json: the token name --mu-color-text is not in the token file, and no rename keeps'
                          ' it. ' + surface.MAJOR])

    def test_a_new_token_name_asks_for_an_update_of_the_snapshot(self):
        self.found.append('--mu-space-9')
        self.assertEqual(surface.token_errors(self.snapshot, self.found),
                         ['tokens.json: the token name --mu-space-9 is new. ' + surface.ADD])

    def test_a_renamed_token_keeps_its_old_name_only_with_an_alias(self):
        # tools/tokens.py writes the default under the old name of each entry of renamed (#195).
        data = tokens.load(RENAMED)
        self.assertEqual(data['renamed'], {'space.1': 'space.new-name'})
        self.assertIn('--mu-space-1:', tokens.css(data))
        snapshot = {'names': ['--mu-space-1'], 'attributes': {}}
        self.assertEqual(surface.current_tokens(data), ['--mu-space-1', '--mu-space-new-name'])
        self.assertEqual(surface.token_errors(snapshot, surface.current_tokens(data)),
                         ['tokens.json: the token name --mu-space-new-name is new. ' + surface.ADD])
        # The same change with no entry in renamed removes the old name.
        del data['renamed']
        self.assertEqual(surface.token_errors(snapshot, surface.current_tokens(data))[0],
                         'tokens.json: the token name --mu-space-1 is not in the token file, and no rename keeps it. '
                         + surface.MAJOR)

    def test_a_removed_attribute_value_needs_a_major_release(self):
        self.snapshot['attributes']['data-mu-theme'].append('sepia')
        self.snapshot['attributes']['control-display'].append('symbol')
        self.assertEqual(surface.token_errors(self.snapshot, self.found),
                         ['tokens.json: the kit does not use the value sepia of the attribute data-mu-theme. ' + surface.MAJOR,
                          'tokens.json: the kit does not use the value symbol of the attribute control-display. ' + surface.MAJOR])


class OtherRuleTest(unittest.TestCase):
    def test_a_removed_error_code_needs_a_major_release(self):
        snapshot = surface.read('error-codes.json')
        snapshot['codes'].append('removed-code')
        self.assertEqual(surface.error_code_errors(snapshot),
                         ['error-codes.json: the code removed-code is missing from the kit. ' + surface.MAJOR])

    def test_a_changed_refusal_text_needs_a_major_release(self):
        snapshot = surface.read('refusal.json')
        for key in ('reason', 'next', 'details_label', 'event'):
            with self.subTest(key=key):
                changed = {**snapshot, key: snapshot[key] + ' More.'}
                found = surface.refusal_errors(changed)
                self.assertEqual(len(found), 1)
                self.assertTrue(found[0].endswith(surface.MAJOR))

    def test_a_removed_text_key_or_a_changed_placeholder_needs_a_major_release(self):
        found = {'a.kept': {'placeholders': ['count'], 'plural': True}, 'a.new': {'placeholders': [], 'plural': False}}
        snapshot = {'a.kept': {'placeholders': [], 'plural': True}, 'a.gone': {'placeholders': [], 'plural': False}}
        self.assertEqual(surface.text_key_errors(snapshot, found),
                         ['texts.json: the key a.gone is not in src/locale/texts.json. ' + surface.MAJOR,
                          'texts.json: the placeholders or the type of the text a.kept changed. ' + surface.MAJOR,
                          'texts.json: the key a.new is new. ' + surface.ADD])

    def test_a_removed_export_needs_a_major_release(self):
        snapshot = surface.read('exports.json')
        snapshot['functions']['src/kit.js'].append('removedHelper')
        snapshot['functions']['src/no-module.js'] = ['x']
        self.assertEqual(surface.export_errors(snapshot),
                         ['exports.json: src/kit.js does not export removedHelper. ' + surface.MAJOR,
                          'exports.json: the module src/no-module.js is not in the kit. ' + surface.MAJOR])

    def test_a_new_export_of_the_kit_entry_asks_for_an_update_of_the_snapshot(self):
        snapshot = surface.read('exports.json')
        snapshot['functions']['src/kit.js'].remove('describe')
        snapshot['functions']['src/offline/queue.js'].remove('queueFill')
        self.assertEqual(surface.export_errors(snapshot), ['exports.json: the export describe of src/kit.js is new. ' + surface.ADD])

    def test_an_experimental_export_is_not_stable(self):
        # docs/COMPATIBILITY.md and the observer draft name these exports as experimental.
        snapshot = surface.read('exports.json')
        names = ['bindFollowUp', 'bindSession', 'brief', 'captureReplay', 'formatValue', 'kitTexts', 'observeUI',
                 'setLocale', 'validateCompose', 'validateFollowUp', 'validateReplay']
        self.assertEqual(snapshot['experimental'], {'src/kit.js': names, 'src/mugham.js': ['observeUI', 'watchUpdate'],
                                                    'src/offline/update.js': ['watchUpdate']})
        for module, exports in snapshot['experimental'].items():
            self.assertFalse(set(exports) & set(snapshot['functions'].get(module, [])))
            self.assertLessEqual(set(exports), set(surface.exports_of(module)))
        snapshot['experimental']['src/kit.js'] += ['removedTrial', 'describe']
        self.assertEqual(surface.export_errors(snapshot),
                         ['exports.json: src/kit.js does not export the experimental name removedTrial. Remove it from the snapshot.',
                          'exports.json: the export describe of src/kit.js is stable and experimental. Keep one.'])

    def test_the_exports_of_a_module_include_each_export_form(self):
        self.assertLessEqual({'fill', 'createRunSteps', 'serviceHandler', 'receiptFromResponse'},
                             set(surface.exports_of('src/kit.js')))


if __name__ == '__main__':
    unittest.main()
