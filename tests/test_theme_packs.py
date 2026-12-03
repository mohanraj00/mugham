"""Check the theme packs in src/styles/: the token names, the values, the dark mode rules and the contrast."""
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
sys.path.insert(0, str(ROOT / 'tests'))
import tokens  # noqa: E402
from test_tokens import PAGE_PAIRS, PAIRS  # noqa: E402

PACKS = sorted((ROOT / 'src' / 'styles').glob('theme-*.css'))
SCREENS_JS = ROOT / 'examples' / 'screens' / 'screens.js'
LIGHT = ':root'
DARK_SYSTEM = ':root' + tokens.DARK_SYSTEM
DARK_EXPLICIT = ':root' + tokens.DARK_EXPLICIT
RULE = re.compile(r'([^{}]+)\{([^{}]*)\}')
DECLARATION = re.compile(r'\s*(--[a-z0-9-]+)\s*:\s*([^;]+);')
# A pack sets only colors, corners and shadows. Type, space and size stay with the kit and with compact density.
PACK_GROUPS = ('color.', 'radius.', 'elevation.')


def rules(text):
    """Give each rule of a pack as (selector, {property: value}). A media rule gives its inner rule."""
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    text = re.sub(r'@media \(prefers-color-scheme: dark\) \{', '', text, count=1)
    found = []
    for selector, body in RULE.findall(text):
        values = dict(DECLARATION.findall(body))
        rest = DECLARATION.sub('', body).strip()
        found.append((selector.strip(), values, rest))
    return found


class ThemePacksTest(unittest.TestCase):
    def setUp(self):
        self.data = tokens.load()
        self.names = {tokens.css_name(name): name for name in self.data['tokens']}
        self.colors = {tokens.css_name(name) for name in self.data['tokens'] if name.startswith('color.')}

    def test_there_are_two_or_three_packs_and_the_gallery_offers_each(self):
        self.assertIn(len(PACKS), (2, 3))
        listed = re.search(r"PACKS = \[([^\]]*)\]", SCREENS_JS.read_text(encoding='utf-8')).group(1)
        self.assertEqual(sorted(re.findall(r"'([a-z]+)'", listed)), sorted(p.stem.removeprefix('theme-') for p in PACKS))

    def test_each_pack_has_a_light_rule_and_two_equal_dark_rules(self):
        for pack in PACKS:
            with self.subTest(pack=pack.name):
                found = rules(pack.read_text(encoding='utf-8'))
                self.assertEqual([selector for selector, _, _ in found], [LIGHT, DARK_SYSTEM, DARK_EXPLICIT])
                self.assertEqual(found[1][1], found[2][1])
                for _, _, rest in found:
                    self.assertEqual(rest, '', 'a rule has a declaration that is not a kit token')

    def test_each_pack_sets_only_known_tokens_with_safe_values(self):
        for pack in PACKS:
            light, dark, _ = (values for _, values, _ in rules(pack.read_text(encoding='utf-8')))
            for name, value in [*light.items(), *dark.items()]:
                with self.subTest(pack=pack.name, name=name):
                    self.assertIn(name, self.names)
                    self.assertTrue(self.names[name].startswith(PACK_GROUPS), 'a pack sets only colors, corners and shadows')
                    if name in self.colors:
                        self.assertRegex(value, r'^#[0-9a-f]{6}$')
                    else:
                        self.assertRegex(value, r'^[#a-zA-Z0-9., -]{1,60}$')
            with self.subTest(pack=pack.name):
                self.assertEqual(set(light) & self.colors, self.colors, 'the light rule sets each color')
                self.assertEqual(set(dark), self.colors, 'the dark rules set each color and only colors')

    def test_each_pack_keeps_the_contrast_pairs(self):
        for pack in PACKS:
            light, dark, _ = (values for _, values, _ in rules(pack.read_text(encoding='utf-8')))
            for mode, values in (('light', light), ('dark', dark)):
                palette = {self.names[name]: value for name, value in values.items() if name in self.colors}
                for front, back, minimum in PAIRS + PAGE_PAIRS:
                    with self.subTest(pack=pack.name, mode=mode, front=front, back=back):
                        self.assertGreaterEqual(tokens.contrast(palette[front], palette[back]), minimum)

    def test_the_rules_find_a_name_that_is_not_a_token(self):
        text = ':root { --mu-color-text: #000000; --mu-space-9: 1rem; }'
        self.assertEqual(rules(text)[0][1]['--mu-space-9'], '1rem')
        self.assertNotIn('--mu-space-9', self.names)


if __name__ == '__main__':
    unittest.main()
