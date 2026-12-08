"""Tests of tools/texts.py: each text that the kit shows to a person has a key (mohanraj00/mugham#316)."""
from pathlib import Path
import re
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

    def test_a_text_that_starts_with_a_value_an_article_or_a_lowercase_name_is_an_error(self):
        for source in ["say('A saved action');", 'say(`${label}: the value is wrong.`);', "el('div', { 'aria-label': `${label}: card controls` });",
                       "node.setAttribute('aria-label', 'card controls');", 'el("button", {"aria-label": "close tray"});',
                       'node.setAttribute("aria-label", "card controls");', 'node.setAttribute(`aria-label`, `card controls`);']:
            with self.subTest(source=source):
                self.assertEqual(len(texts.source_errors('a.js', source)), 1)
        self.assertEqual(texts.source_errors('a.js', "el('div', { 'aria-label': `${label}: ${value}` }, 'a-b');"), [])

    def test_a_new_text_in_a_file_with_a_count_is_an_error(self):
        self.assertEqual(texts.source_errors('a.js', "x('Up'); x('Down');", 2), [])
        for count in [1, 3]:
            with self.subTest(count=count):
                self.assertEqual(len(texts.source_errors('a.js', "x('Up'); x('Down');", count)), 1)

    def test_a_stored_sentence_is_a_use_of_its_key_only_if_it_is_equal_to_the_table(self):
        table = {'queue.full': {'other': 'The device holds {count} actions.'}, 'queue.closed': 'The queue is closed.'}
        stored = texts.stored_texts(table, 'src/offline/queue.js')
        self.assertEqual(texts.stored_texts(table, 'src/offline/source.js'), {})
        source = "const FULL = 'The device holds 100 actions.'; const CLOSED = 'The queue is closed.';"
        self.assertEqual(texts.source_errors('src/offline/queue.js', source, stored=stored), [])
        self.assertEqual(texts.table_errors(table, {'src/offline/queue.js': source}), ['texts.json: the keys must be in order'])
        changed = source.replace('is closed', 'was closed')
        self.assertEqual(len(texts.source_errors('src/offline/queue.js', changed, stored=stored)), 1)
        self.assertIn('texts.json: the key queue.closed has no use in src/', texts.table_errors(table, {'src/offline/queue.js': changed}))
        self.assertIn('texts.json: the key queue.closed has no use in src/', texts.table_errors(table, {'src/other.js': source}))

    def test_the_locale_page_gives_each_state_set(self):
        source = (ROOT / 'src/locale.js').read_text(encoding='utf-8').split('const STATE_SETS = [')[1].split('\n];')[0]
        sets = [re.findall(r"'([a-z_.]+)'", item) for item in re.findall(r'\[(.*?)\]', source, re.S)]
        page = (ROOT / 'docs/contracts/locale.md').read_text(encoding='utf-8').split('the keys of one set:\n\n')[1].split('\n\n')[0]
        self.assertGreater(len(sets), 0)
        self.assertEqual([re.findall(r'`([a-z_.]+)`', line) for line in page.splitlines()], sets)

    def test_each_file_with_a_count_has_a_reason(self):
        for name, (count, reason) in texts.NO_KEY.items():
            with self.subTest(name=name):
                self.assertGreater(count, 0)
                self.assertRegex(reason, r'^[A-Z].+\.$')

    def test_each_key_has_a_valid_name_an_order_and_a_use(self):
        table = {'b.two': 'Two', 'a.one': 'One', 'Bad': 'Bad'}
        found = texts.table_errors(table, {'src/x.js': "t('b.two'); t('Bad');", 'src/locale.js': "'a.one'"})
        self.assertEqual(found, ['texts.json: the key Bad must be <group>.<name> in lowercase words',
                                 'texts.json: the keys must be in order', 'texts.json: the key a.one has no use in src/'])
        for call in ("t('a.one')", "t('a.one', {})", "'//'; t('a.one', { count })"):
            self.assertEqual(texts.table_errors({'a.one': 'One'}, {'src/locale.js': "['a.one']; " + call}), [], call)
        for comment in ("// t('a.one')", "/* t('a.one', {}) */", "not('a.one')"):
            self.assertEqual(texts.table_errors({'a.one': 'One'}, {'src/locale.js': comment}), ['texts.json: the key a.one has no use in src/'], comment)


if __name__ == '__main__':
    unittest.main()
