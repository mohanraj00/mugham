"""Check warnings for page rules that hide guardrail parts, and for deprecated parts and tokens.

The expected results of the deprecation warnings come from docs/decisions/0008-stable-contract.md, item I5.
"""
import copy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from catalog import ROOT, load_catalog  # noqa: E402
from theme_parts import deprecated_items, hiding_rules  # noqa: E402


class ThemePartsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.contracts, errors = load_catalog(ROOT / 'catalog')
        if errors:
            raise AssertionError(errors)

    def test_warns_for_hidden_guardrails_and_exports(self):
        css = """
          @media (max-width: 40rem) {
            .compact mu-action-button::part(status) { display: none; }
          }
          mu-card-grid.condensed::part(card-status) { visibility: hidden !important; }
          mu-upload::part(reference), mu-form-card::part(note) { opacity: 0; }
          mu-range-field::part(handle-label) { visibility: collapse; }
        """
        self.assertEqual(list(hiding_rules(css, self.contracts)), [
            ('.compact mu-action-button::part(status)', 'status'),
            ('mu-card-grid.condensed::part(card-status)', 'card-status'),
            ('mu-upload::part(reference)', 'reference'),
            ('mu-form-card::part(note)', 'note'),
            ('mu-range-field::part(handle-label)', 'handle-label'),
        ])

    def test_ignores_layout_rules_and_parts_of_other_elements(self):
        css = """
          /* mu-upload::part(reference) { display: none; } */
          mu-card-grid::part(card-title) { display: none; }
          mu-card::part(status) { margin-block: 1rem; opacity: 0.5; }
          seed-tray::part(status) { display: none; }
        """
        self.assertEqual(list(hiding_rules(css, self.contracts)), [])

    def test_checks_a_selector_without_a_type(self):
        css = '.compact::part(status) { DISPLAY: none }'
        self.assertEqual(list(hiding_rules(css, self.contracts)), [('.compact::part(status)', 'status')])

    def test_warns_for_a_deprecated_part_and_a_deprecated_token(self):
        contracts = copy.deepcopy(self.contracts)
        title = next(part for part in contracts['card']['parts'] if part['name'] == 'title')
        title['deprecated'] = 'Use the part heading.'
        renamed = {'space.1': 'space.new-name'}
        css = """
          /* mu-card::part(title) { color: red; } */
          mu-card::part(title), mu-card::part(summary) { margin: var(--mu-space-1); }
          .wide::part(title) { padding: var(--mu-space-10); }
          mu-table::part(title) { color: var(--mu-color-text); }
        """
        self.assertEqual(list(deprecated_items(css, contracts, renamed)), [
            'mu-card::part(title) uses the deprecated part title. Use the part heading.',
            '.wide::part(title) uses the deprecated part title. Use the part heading.',
            'the style sheet uses the deprecated token --mu-space-1. Use --mu-space-new-name.',
        ])

    def test_gives_no_deprecation_warning_for_the_catalog_and_the_tokens_of_the_kit(self):
        # Release 1.0.0 deprecates no part and no token.
        css = 'mu-card::part(title) { margin: var(--mu-space-1); }'
        self.assertEqual(list(deprecated_items(css, self.contracts, {})), [])
        self.assertFalse([part for contract in self.contracts.values() for part in contract.get('parts', [])
                          if 'deprecated' in part])
