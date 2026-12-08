"""Tests of tools/texts.py: each text that the kit shows to a person has a key (mohanraj00/mugham#316)."""
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import texts  # noqa: E402


class TextsTest(unittest.TestCase):
    def test_the_kit_agrees_with_the_table_and_the_list(self):
        self.assertEqual(texts.errors(), [])

    def test_a_label_or_a_sentence_with_no_key_is_an_error(self):
        source = "\n".join(["el('button', {}, 'Retry');", "note(`${count} rows are open.`);", 'say("No rows.");'])
        self.assertEqual([error.split(' has no key')[0] for error in texts.source_errors('a.js', source)],
                         ["a.js:1: the text 'Retry'", "a.js:2: the text '${count} rows are open.'", "a.js:3: the text 'No rows.'"])

    def test_a_key_a_check_error_a_comment_and_a_key_of_the_keyboard_are_not_texts(self):
        source = "\n".join(["t('action.retry');", "errors.push(`${path}: must be an object`);", "// Say 'Retry' here.",
                            "if (event.key === 'ArrowDown') x('grid-template');", "throw new TypeError('Give a name.');"])
        self.assertEqual(texts.source_errors('a.js', source), [])

    def test_a_new_text_in_a_file_with_later_texts_is_an_error(self):
        self.assertEqual(texts.source_errors('a.js', "x('Up'); x('Down');", 2), [])
        for later in [1, 3]:
            with self.subTest(later=later):
                self.assertEqual(len(texts.source_errors('a.js', "x('Up'); x('Down');", later)), 1)

    def test_each_key_has_a_valid_name_an_order_and_a_use(self):
        table = {'b.two': 'Two', 'a.one': 'One', 'Bad': 'Bad'}
        found = texts.table_errors(table, {'src/x.js': "t('b.two'); t('Bad');", 'src/locale.js': "'a.one'"})
        self.assertEqual(found, ['texts.json: the key Bad must be <group>.<name> in lowercase words',
                                 'texts.json: the keys must be in order', 'texts.json: the key a.one has no use in src/'])


if __name__ == '__main__':
    unittest.main()
