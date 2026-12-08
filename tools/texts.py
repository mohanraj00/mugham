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
# A comment, or a string or template literal. A template literal can have a nested literal in an expression. The check
# then reads each part between two quotes, which is sufficient to find a text.
TOKEN = re.compile(r"//[^\n]*|/\*.*?\*/|'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\]|\\.)*)`", re.S)
EXPRESSION = re.compile(r'\$\{[^}]*\}')
LABEL = re.compile(r'[A-Z][a-z]+')
# A sentence that starts with a value or a space, for example " of 12 rows." A check error starts with a path or a
# lowercase word and has no period at its end.
SENTENCE = re.compile(r'[a-z]+ ?[^/]*[a-z]\.')
ERROR = re.compile(r'(new |throw )\w*Error\(')
KEY_NAMES = {'Tab', 'Enter', 'Escape', 'Home', 'End', 'Backspace', 'Delete', 'Shift', 'PageUp', 'PageDown',
             'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'}
# Files with texts that do not have a key yet (mohanraj00/mugham#316), with the count of these texts. A new text gets a key,
# so a count can only go down.
LATER = {
    'src/components/chart.js': 7,
    'src/components/data-grid.js': 24,
    'src/components/image.js': 8,
    'src/components/index.js': 85,
    'src/components/navigation.js': 9,
    'src/components/popovers.js': 1,
    'src/components/progress.js': 1,
    'src/components/rich-text.js': 4,
    'src/components/run-steps.js': 10,
    'src/components/service-status.js': 9,
    'src/components/status.js': 5,
    'src/components/table.js': 8,
    'src/components/upload.js': 29,
    'src/envelope/envelope.js': 2,
    'src/envelope/run-steps-events.js': 4,
    'src/offline/queue.js': 22,
    'src/offline/source.js': 5,
    'src/primitives/badge.js': 4,
    'src/primitives/choice-list.js': 1,
    'src/primitives/date-time-fields.js': 8,
    'src/primitives/fields.js': 15,
    'src/primitives/multi-choice-field.js': 2,
    'src/primitives/range-field.js': 2,
    'src/primitives/read-more.js': 2,
    'src/primitives/rich-text-field-model.js': 1,
    'src/primitives/rich-text-field.js': 25,
    'src/primitives/select-field.js': 2,
    'src/render/group-view.js': 5,
    'src/render/range.js': 9,
    'src/render/rich-text-value.js': 1,
    'src/render/source-view.js': 14,
    'src/replay/record.js': 5,
    'src/replay/show.js': 18,
    'src/thread/index.js': 32,
}
# Files with such literals that no person sees in the page, with the reason.
DEVELOPER = {
    'src/actions/follow-up.js': 'The hints of a fill check.',
    'src/locale.js': 'The codes of the scripts that go from right to left.',
    'src/narration/check.js': 'A type name of JavaScript.',
    'src/render/bind.js': 'The hints of a fill check.',
    'src/render/brief.js': 'The brief of a model.',
    'src/render/compose.js': 'The hints of a tree check.',
    'src/render/diagnostics.js': 'The hints of a fill check.',
    'src/render/source.js': 'The hints of a source check.',
    'src/render/validate.js': 'The hints of a fill check.',
}
# Keys that the kit no longer shows. A key name is stable, so the table keeps each one.
RETIRED = set()


def load():
    return json.loads(TABLE.read_text(encoding='utf-8'))


def literals(source):
    """Return each literal of a JavaScript source as (line number, text)."""
    found = []
    for match in TOKEN.finditer(source):
        text = next((group for group in match.groups() if group is not None), None)
        line = source[source.rfind('\n', 0, match.start()) + 1:match.start()]
        if text is None or ERROR.search(line) or line.lstrip().startswith(('import ', 'export {')):
            continue
        found.append((source.count('\n', 0, match.start()) + 1, text))
    return found


def looks_shown(text):
    """Return True if a literal looks like a label or a sentence for a person."""
    words = EXPRESSION.sub(' ', text).strip()
    if words in KEY_NAMES or '\n' in words or ';' in words:
        return False
    return bool(LABEL.match(words) or ' ' in words and SENTENCE.fullmatch(words))


def shown_texts(source):
    return [(line, text) for line, text in literals(source) if looks_shown(text)]


def source_errors(name, source, later=0):
    """Return the errors of a file that can have later texts with no key."""
    found = shown_texts(source)
    if len(found) == later:
        return []
    if later:
        return ['%s: %d texts have no key, and tools/texts.py gives %d. A new text needs a key in src/locale/texts.json. '
                'If you gave a text its key, decrease the count' % (name, len(found), later)]
    return ['%s:%d: the text %r has no key. Add it to src/locale/texts.json' % (name, line, text) for line, text in found]


def table_errors(table, sources):
    errors = ['texts.json: the key %s must be <group>.<name> in lowercase words' % key for key in table if not KEY.fullmatch(key)]
    if list(table) != sorted(table):
        errors.append('texts.json: the keys must be in order')
    # src/locale.js names keys in its rules, which is not a use.
    used = ''.join(source for name, source in sources.items() if name != 'src/locale.js')
    for key in table:
        if ("'%s'" % key in used) == (key in RETIRED):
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
        '| Key | English text |', '|---|---|', *rows, ''])


def errors():
    table, files = load(), sources()
    found = table_errors(table, files)
    for name, source in files.items():
        if name not in DEVELOPER:
            found += source_errors(name, source, LATER.get(name, 0))
    found += ['tools/texts.py: the file %s is not in src/' % name for name in [*LATER, *DEVELOPER] if name not in files]
    found += ['tools/texts.py: the file %s needs no entry' % name for name in DEVELOPER
              if name in files and not shown_texts(files[name])]
    if not LIST.is_file() or LIST.read_text(encoding='utf-8') != listing(table):
        found.append('docs/contracts/texts.md: the list is not equal to the table. Run python3 -B tools/texts.py --write')
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--write', action='store_true', help='write docs/contracts/texts.md')
    if parser.parse_args().write:
        LIST.write_text(listing(load()), encoding='utf-8')
    found = errors()
    print(json.dumps({'passed': not found, 'errors': found, 'texts_with_no_key_yet': sum(LATER.values()),
                      'scope': 'The literals in src/ against the text table. No browser result.'}, indent=2))
    return 1 if found else 0


if __name__ == '__main__':
    sys.exit(main())
