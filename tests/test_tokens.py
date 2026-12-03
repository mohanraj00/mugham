"""Tests of tools/tokens.py and of src/tokens/tokens.json. The expected results come from issue #2 and WCAG 2.2."""
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import catalog  # noqa: E402
import tokens  # noqa: E402

BRAND = Path(__file__).resolve().parents[1] / 'docs' / 'brand' / 'tokens.json'
RENAMED = Path(__file__).resolve().parent / 'vectors' / 'renamed-tokens.json'
# Each kit color takes its value from one brand color. The kit border is the edge of a control, so it needs 3:1.
# Thus it takes border-strong, not the decorative border. The kit danger color is the brand error color.
COLORS = {'color.surface': 'surface', 'color.surface-subtle': 'surface-raised',
          'color.text': 'ink', 'color.text-muted': 'ink-muted',
          'color.border': 'border-strong', 'color.accent': 'accent', 'color.on-accent': 'on-accent',
          'color.focus': 'focus', 'color.danger': 'error', 'color.success': 'ok',
          # The default page style uses these two. The decorative border is only for a rule, never for a control.
          'color.page': 'bg', 'color.border-subtle': 'border'}
LENGTHS = {'space.1': ('spacing', 'space-1'), 'space.2': ('spacing', 'space-2'), 'space.3': ('spacing', 'space-3'),
           'space.4': ('spacing', 'space-4'), 'space.5': ('spacing', 'space-5'), 'space.6': ('spacing', 'space-6'),
           'radius.1': ('radius', 'radius-sm'), 'radius.2': ('radius', 'radius-md')}
# A kit type token is "weight size/line-height family". The kit size is in rem, with 16px for each rem.
TYPES = {'type.body': 'text-body', 'type.caption': 'text-meta', 'type.heading-1': 'heading-1',
         'type.heading-2': 'heading-2', 'type.heading-3': 'heading-3', 'type.code': 'code'}

# Text pairs need 4.5:1. Borders and the focus ring need 3:1 (WCAG 2.2, 1.4.3 and 1.4.11).
PAIRS = [('color.text', 'color.surface', 4.5), ('color.text-muted', 'color.surface', 4.5),
         ('color.on-accent', 'color.accent', 4.5), ('color.accent', 'color.surface', 4.5),
         ('color.danger', 'color.surface', 4.5), ('color.success', 'color.surface', 4.5),
         ('color.border', 'color.surface', 3.0),
         ('color.focus', 'color.surface', 3.0)]
PAIRS += [('color.on-' + state, 'color.' + state, 4.5)
          for state in ('success', 'warning', 'info', 'hover', 'selected')]
PAIRS += [('color.' + state, 'color.' + ground, 4.5)
          for state in ('warning', 'info') for ground in ('surface', 'page')]
PAIRS += [('color.' + front, 'color.surface-subtle', 4.5) for front in ('text', 'text-muted')]
PAIRS += [('color.' + front, 'color.surface-subtle', 3.0) for front in ('border', 'focus')]
PAIRS += [('color.focus', 'color.' + state, 3.0) for state in ('hover', 'selected')]
PAIRS += [('color.on-' + state, 'color.' + ground, 3.0)
          for state in ('hover', 'selected') for ground in ('surface', 'page')]
# The default page style (src/styles/page.css) puts text, links and controls on the page ground.
PAGE_PAIRS = [('color.text', 'color.page', 4.5), ('color.text-muted', 'color.page', 4.5),
              ('color.accent', 'color.page', 4.5), ('color.danger', 'color.page', 4.5), ('color.success', 'color.page', 4.5),
              ('color.border', 'color.page', 3.0), ('color.focus', 'color.page', 3.0)]


class TokensTest(unittest.TestCase):
    def setUp(self):
        self.data = tokens.load()

    def test_the_project_tokens_are_valid(self):
        self.assertEqual(tokens.errors(self.data), [])

    def test_each_token_has_a_light_and_a_dark_value(self):
        for name, value in self.data['tokens'].items():
            self.assertEqual(sorted(value), ['dark', 'light'], name)

    def test_contrast(self):
        for mode in ('light', 'dark'):
            values = {name: value[mode] for name, value in self.data['tokens'].items()}
            high_contrast = {name: value[mode] for name, value in self.data['high-contrast'].items()}
            for preset, palette in (('neutral', values), ('compact', values | self.data['compact']),
                                    ('high-contrast', values | high_contrast)):
                for front, back, minimum in PAIRS + PAGE_PAIRS:
                    with self.subTest(mode=mode, preset=preset, front=front, back=back):
                        self.assertGreaterEqual(tokens.contrast(palette[front], palette[back]), minimum)

    def test_compact_changes_only_spacing_body_type_column_and_control_sizes(self):
        # Decision 0009, section 1: the compact density also makes the controls, the icons and the fields smaller.
        expected = {'space.1': '0.1875rem', 'space.2': '0.375rem', 'space.3': '0.5625rem', 'space.4': '0.75rem',
                    'size.column-narrow': '10rem', 'size.column-medium': '12rem', 'size.column-wide': '18rem',
                    'size.control': '1.75rem', 'size.icon': '0.875rem', 'size.field': '18rem'}
        for name, size in (('type.body', '0.8125rem/1.3846'), ('type.caption', '0.6875rem/1.4')):
            weight, _, family = self.data['tokens'][name]['light'].split(' ', 2)
            expected[name] = f'{weight} {size} {family}'
        self.assertEqual(self.data['compact'], expected)
        lines = ['[data-mu-density="compact"], :root[data-mu-theme="compact"] {']
        lines.extend(f'  {tokens.css_name(name)}: {value};' for name, value in sorted(expected.items()))
        self.assertIn('\n'.join(lines + ['}']), tokens.css(self.data))

    def test_high_contrast_has_stronger_text_and_control_edges(self):
        for mode in ('light', 'dark'):
            values = {name: value[mode] for name, value in self.data['high-contrast'].items()}
            for ground in ('surface', 'page'):
                for token, minimum in (('text', 7), ('text-muted', 7), ('border', 4.5), ('focus', 4.5)):
                    with self.subTest(mode=mode, token=token, ground=ground):
                        self.assertGreaterEqual(tokens.contrast(values['color.' + token], values['color.' + ground]), minimum)

    def test_invalid_compact_values_are_refused(self):
        for compact in ([], {'space.7': '1rem'}, {'color.focus': '#ffffff'}, {'space.1': '0; color: red'}):
            with self.subTest(compact=compact):
                self.assertTrue(tokens.errors(self.data | {'compact': compact}))

    def test_the_kit_tokens_come_from_the_brand(self):
        brand = json.loads(BRAND.read_text(encoding='utf-8'))
        colors = {item['name']: item['value'] for item in brand['color']['tokens']}

        def color(name, theme):
            value = colors[name][theme]
            return color(value[1:-1], theme) if value.startswith('{') else value

        def rem(px):
            return format(float(px.removesuffix('px')) / 16, 'g') + 'rem'

        for theme in ('light', 'dark'):
            for kit, name in COLORS.items():
                with self.subTest(theme=theme, token=kit):
                    self.assertEqual(self.data['tokens'][kit][theme], color(name, theme))
            for kit, (group, name) in LENGTHS.items():
                value = next(item['value'] for item in brand[group]['tokens'] if item['name'] == name)
                with self.subTest(theme=theme, token=kit):
                    self.assertEqual(self.data['tokens'][kit][theme], rem(value))
            styles = {style['name']: (style, group['family']) for group in brand['type']['groups'] for style in group['styles']}
            for kit, name in TYPES.items():
                style, group = styles[name]
                # A token value cannot have quotes. A font name with a space is also valid CSS with no quotes.
                family = brand['type']['families'][group].replace('"', '')
                expected = '%d %s/%s %s' % (style['fontWeight'], rem(style['fontSize']), style['lineHeight'], family)
                with self.subTest(theme=theme, token=kit):
                    self.assertEqual(self.data['tokens'][kit][theme], expected)

    def test_contrast_formula(self):
        self.assertAlmostEqual(tokens.contrast('#000000', '#ffffff'), 21.0, places=2)
        self.assertAlmostEqual(tokens.contrast('#777777', '#ffffff'), 4.48, places=2)

    def test_unsafe_values_are_refused(self):
        for value in ['red; background: url(x)', '}', 'expression(1)', '#fff</style>', 'url(https://x.test/a)', '']:
            with self.subTest(value=value):
                data = {'format': 1, 'tokens': {'color.text': {'light': value, 'dark': '#000000'}}}
                self.assertTrue(tokens.errors(data))

    def test_only_easing_tokens_allow_cubic_bezier(self):
        curve = 'cubic-bezier(0.2, 0, 0.2, 1)'
        for name, value, valid in (('easing.standard', curve, True), ('easing.standard', 'url(x)', False),
                                   ('easing.standard', 'cubic-bezier(1.1, 0, 0, 1)', False),
                                   ('easing.standard', curve + '; color: red', False),
                                   ('radius.3', curve, False)):
            with self.subTest(name=name, value=value):
                data = {'format': 1, 'tokens': {name: {'light': value, 'dark': value}}}
                self.assertEqual(tokens.errors(data) == [], valid)

    def test_invalid_high_contrast_values_are_refused(self):
        for overrides in ([], {'color.unknown': {'light': '#000000', 'dark': '#ffffff'}},
                          {'motion.fast': {'light': '20ms', 'dark': '20ms'}},
                          {'color.focus': {'light': '#000000'}},
                          {'color.focus': {'light': '#000000', 'dark': 'red; color: red'}}):
            with self.subTest(overrides=overrides):
                self.assertTrue(tokens.errors(self.data | {'high-contrast': overrides}))

    def test_a_value_has_120_characters_at_most(self):
        for size, refused in ((120, False), (121, True)):
            with self.subTest(size=size):
                data = {'format': 1, 'tokens': {'type.body': {'light': 'a' * size, 'dark': 'a'}}}
                self.assertEqual(bool(tokens.errors(data)), refused)

    def test_a_token_without_a_dark_value_is_refused(self):
        self.assertIn('color.text: must have exactly a light value and a dark value',
                      tokens.errors({'format': 1, 'tokens': {'color.text': {'light': '#000000'}}}))

    def test_two_names_for_one_css_property_are_refused(self):
        data = {'format': 1, 'tokens': {'color.text-muted': {'light': '#000000', 'dark': '#000000'},
                                        'color.text.muted': {'light': '#000000', 'dark': '#000000'}}}
        self.assertIn('color.text.muted: has the same CSS name as another token', tokens.errors(data))

    def test_renamed_token_keeps_its_defaults_under_the_old_name(self):
        data = tokens.load(RENAMED)
        self.assertEqual(tokens.errors(data), [])
        css = tokens.css(data)
        self.assertIn('--mu-space-1: 12px;', css)
        self.assertIn('--mu-space-1: 16px;', css)
        self.assertIn('--mu-space-1: 8px;', css)
        self.assertNotIn('--mu-space-new-name:', css)

    def test_invalid_token_renames_are_refused(self):
        data = tokens.load(RENAMED)
        for renamed in ([], {'space.1': []}, {'space.1': 'space.unknown'},
                        {'space.bad;': 'space.new-name'}, {'space.new.name': 'space.new-name'},
                        {'space.1': 'space.new-name', 'space.2': 'space.new-name'}):
            with self.subTest(renamed=renamed):
                self.assertTrue(tokens.errors(data | {'renamed': renamed, 'compact': {}}))

    def test_the_css_file_agrees_with_the_tokens(self):
        self.assertEqual(tokens.CSS.read_text(encoding='utf-8'), tokens.css(self.data))

    def test_the_css_has_both_themes_and_reduced_motion(self):
        css = tokens.css(self.data)
        self.assertIn('--mu-color-text: #141a23;', css)
        self.assertIn('@media (prefers-color-scheme: dark)', css)
        self.assertIn('[data-mu-theme="dark"]:not([data-mu-mode])', css)
        self.assertIn('[data-mu-mode="dark"]', css)
        self.assertIn(':root[data-mu-theme="high-contrast"]', css)
        self.assertIn('@media (prefers-reduced-motion: reduce)', css)
        self.assertIn('--mu-motion-fast: 0ms;', css)
        self.assertNotIn('--mu-easing-standard: 0ms;', css)

    def test_each_contract_token_exists(self):
        contracts, errors = catalog.load_catalog(catalog.ROOT / 'catalog')
        self.assertEqual(errors, [])
        for name, contract in contracts.items():
            for token in contract['tokens']:
                self.assertIn(token, self.data['tokens'], name)


if __name__ == '__main__':
    unittest.main()
