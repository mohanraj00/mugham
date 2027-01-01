#!/usr/bin/env python3
"""Check that each text that the kit shows to a person has a key in src/locale/texts.json, and write the list of keys.

docs/contracts/texts.md is the list for a translator. Run this tool with --write after a change of the table. The check
reads each string literal in src/. A literal that looks like a label or a sentence must come from the table, or its file
must have an entry in this tool.
"""
import argparse
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
TABLE = ROOT / 'src' / 'locale' / 'texts.json'
LIST = ROOT / 'docs' / 'contracts' / 'texts.md'
KEY = re.compile(r'[a-z]+(_[a-z]+)*\.[a-z]+(_[a-z]+)*')
CALL = re.compile(r"\bt\(('[^']+')[,)]")
# A comment, or a string or template literal. A template literal can have a nested literal in an expression. The check
# then reads each part between two quotes, which is sufficient to find a text.
TOKEN = re.compile(r"//[^\n]*|/\*.*?\*/|'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\]|\\.)*)`", re.S)
EXPRESSION = re.compile(r'\$\{[^}]*\}')
LABEL = re.compile(r'[A-Z][a-z]+|A [a-z]')
# A sentence that starts with a value or a space, for example " of 12 rows." or "${label}: the value is wrong." A check error
# starts with a path or a lowercase word and has no period at its end.
SENTENCE = re.compile(r'(: )?[a-z]+ ?[^/]*[a-z]\.')
# The place of an accessible name. Each letter outside an expression is then a part of a text, also in lowercase.
NAME = re.compile(r"""((['"`])aria-label\2:|setAttribute\((['"`])aria-label\3,) *$""")
ERROR = re.compile(r'(new |throw )\w*Error\(')
KEY_NAMES = {'Tab', 'Enter', 'Escape', 'Home', 'End', 'Backspace', 'Delete', 'Shift', 'PageUp', 'PageDown',
             'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'}
# Files with such literals that no person sees as a kit text: (count, reason). A new literal in such a file is an error, so that
# each new text gets a key or a new count.
NO_KEY = {
    'src/actions/follow-up.js': (3, 'The hints of a fill check.'),
    'src/components/data-grid.js': (3, 'The labels of the bindings of an action. The grid does not show them.'),
    'src/components/index.js': (1, 'A path of a fill check.'),
    'src/components/upload.js': (3, 'The labels of the bindings of an action. The upload does not show them.'),
    'src/kit.js': (1, 'The description in a tool schema, for a model.'),
    'src/locale.js': (9, 'The codes of the scripts that go from right to left.'),
    'src/narration/check.js': (1, 'A type name of JavaScript.'),
    'src/offline/queue.js': (11, 'The errors of a request that the page code made. The invalid-record error shares one text.'),
    'src/primitives/rich-text-field.js': (2, 'The values of aria-keyshortcuts.'),
    'src/render/bind.js': (5, 'The hints of a fill check.'),
    'src/render/brief.js': (7, 'The brief of a model.'),
    'src/render/compose.js': (6, 'The hints of a tree check.'),
    'src/render/diagnostics.js': (2, 'The hints of a fill check.'),
    'src/render/range.js': (5, 'The hints of a fill check.'),
    'src/render/source.js': (18, 'The hints of a source check.'),
    'src/render/validate.js': (48, 'The hints of a fill check.'),
}
# Files that import no kit text, because a page can use them without the rest of the kit (tests/test_build.py). They store and
# send the English sentences, so a literal that is equal to a text of one of these groups is a use of its key. A number is a placeholder.
STORED = {'src/offline/queue.js': ('action', 'queue'), 'src/offline/source.js': ('source',)}
VALUE = re.compile(r'\{[a-z_]+\}|\d+')
# Keys that the kit no longer shows. A key name is stable, so the table keeps each one.
RETIRED = set()


def load():
    return json.loads(TABLE.read_text(encoding='utf-8'))


def literals(source):
    """Return each literal of a JavaScript source as (line number, text, place). The place name is an accessible name."""
    found = []
    for match in TOKEN.finditer(source):
        text = next((group for group in match.groups() if group is not None), None)
        line = source[source.rfind('\n', 0, match.start()) + 1:match.start()]
        place = 'name' if NAME.search(line) else ''
        if text is None or ERROR.search(line) or line.lstrip().startswith(('import ', 'export {')):
            continue
        found.append((source.count('\n', 0, match.start()) + 1, text, place))
    return found


def looks_shown(text, place=''):
    """Return True if a literal looks like a label or a sentence for a person."""
    words = EXPRESSION.sub(' ', text).strip()
    if place == 'name' and re.search(r'[A-Za-z]', words):
        return True
    if words in KEY_NAMES or '\n' in words or ';' in words:
        return False
    return bool(LABEL.match(words) or ' ' in words and SENTENCE.fullmatch(words))


def shown_texts(source, stored=()):
    """Return the texts with no key. stored has the texts of the table that the file can have as a literal."""
    return [(line, text) for line, text, place in literals(source) if looks_shown(text, place) and VALUE.sub('#', text) not in stored]


def stored_texts(table, name):
    """Return { text: key } of the table for a file. Only a file of STORED has such texts."""
    return {VALUE.sub('#', text if isinstance(text, str) else text['other']): key for key, text in table.items()
            if key.split('.')[0] in STORED.get(name, ())}


def source_errors(name, source, count=0, stored=()):
    """Return the errors of a file that can have count texts with no key."""
    found = shown_texts(source, stored)
    if len(found) == count:
        return []
    if count:
        return ['%s: %d texts have no key, and tools/texts.py gives %d. A text that a person sees needs a key in '
                'src/locale/texts.json. For each other text, change the count' % (name, len(found), count)]
    return ['%s:%d: the text %r has no key. Add it to src/locale/texts.json' % (name, line, text) for line, text in found]


def no_comments(source):
    return TOKEN.sub(lambda match: '' if match[0].startswith(('//', '/*')) else match[0], source)


def table_errors(table, sources):
    errors = ['texts.json: the key %s must be <group>.<name> in lowercase words' % key for key in table if not KEY.fullmatch(key)]
    if list(table) != sorted(table):
        errors.append('texts.json: the keys must be in order')
    # src/locale.js names keys in its rules, which is not a use. Only a call of t() is a use there.
    used = ''.join(''.join(CALL.findall(no_comments(source))) if name == 'src/locale.js' else source for name, source in sources.items())
    stored = {stored_texts(table, name).get(VALUE.sub('#', text)) for name in STORED if name in sources for _, text, _ in literals(sources[name])}
    for key in table:
        if ("'%s'" % key in used or key in stored) == (key in RETIRED):
            errors.append('texts.json: the key %s %s' % (key, 'is retired, but the kit uses it' if key in RETIRED else 'has no use in src/'))
    return errors


def sources():
    return {path.relative_to(ROOT).as_posix(): path.read_text(encoding='utf-8')
            for path in sorted((ROOT / 'src').rglob('*.js'))}


def listing(table):
    """Return docs/contracts/texts.md."""
    rows = []
    for key, text in table.items():
        forms = [text] if isinstance(text, str) else ['%s: %s' % item for item in text.items()]
        rows.append('| `%s` | %s |' % (key, '<br>'.join('`%s`' % form for form in forms)))
    return '\n'.join([
        '# Kit texts', '',
        'This list has the key and the English text of each kit text that a page can translate with `setLocale`. '
        '[Locale](locale.md) gives the rules. `python3 -B tools/texts.py --write` writes this file from `src/locale/texts.json`.', '',
        'A control can have a key for its label and a key with the end `_name` for its accessible name, for example `upload.remove` and '
        '`upload.remove_name`. Translate the two keys together. If only one has a translation, the other is in English.', '',
        '| Key | English text |', '|---|---|', *rows, ''])


def errors():
    table, files = load(), sources()
    found = table_errors(table, files)
    for name, source in files.items():
        found += source_errors(name, source, NO_KEY.get(name, (0, ''))[0], stored_texts(table, name))
    found += ['tools/texts.py: the file %s is not in src/' % name for name in NO_KEY if name not in files]
    if not LIST.is_file() or LIST.read_text(encoding='utf-8') != listing(table):
        found.append('docs/contracts/texts.md: the list is not equal to the table. Run python3 -B tools/texts.py --write')
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--write', action='store_true', help='write docs/contracts/texts.md')
    if parser.parse_args().write:
        LIST.write_text(listing(load()), encoding='utf-8')
    found = errors()
    print(json.dumps({'passed': not found, 'errors': found,
                      'scope': 'The literals in src/ against the text table. No browser result.'}, indent=2))
    return 1 if found else 0


if __name__ == '__main__':
    sys.exit(main())
