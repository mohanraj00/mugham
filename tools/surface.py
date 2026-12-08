#!/usr/bin/env python3
"""Compare the stable surface of the kit with the snapshots in conformance/v1/surface/.

docs/COMPATIBILITY.md gives the rules. A stable item that disappears, gets a new name or gets a new guardrail value
needs a major release, so the check fails. A new item is an addition, which a minor release can make. The check
then asks for an update of the snapshot. Run this tool with --write to add the new items. The tool never removes
an item from a snapshot. It adds a new export as stable. If the compatibility statement says that an export is
experimental, move its name by hand to the key experimental of exports.json. A minor release can remove that name.
"""
import argparse
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import catalog  # noqa: E402
import tokens  # noqa: E402

SURFACE = ROOT / 'conformance' / 'v1' / 'surface'
GUIDE = ROOT / 'docs' / 'guides' / 'theme.md'
MAJOR = 'This change needs a major release (docs/COMPATIBILITY.md).'
ADD = 'Add it to the snapshot with python3 -B tools/surface.py --write. Then write the manifest of the set again.'
ROW = re.compile(r'^\| `(mu-[a-z0-9-]+)` \| (.*) \|$', re.M)
PART = re.compile(r'`([a-z0-9-]+)`(\\\*)?')
EXPORTED = re.compile(r'^\| `(mu-[a-z0-9-]+)` \| `(mu-[a-z0-9-]+)` \| `([a-z0-9-]+)` \| `([a-z0-9-]+)` \|$', re.M)
EXPORT_NAME = re.compile(r'^export (?:async )?(?:function|const|class) ([A-Za-z_$][\w$]*)', re.M)
EXPORT_LIST = re.compile(r'^export \{([^}]*)\}', re.M)


def read(name):
    return json.loads((SURFACE / name).read_text(encoding='utf-8'))


def guide_section(title):
    """Return the text of one section of the theme guide."""
    text = GUIDE.read_text(encoding='utf-8')
    start = text.index('\n%s\n' % title)
    end = re.search(r'^#{2,3} ', text[start + len(title) + 2:], re.M)
    return text[start:start + len(title) + 2 + end.start()] if end else text[start:]


def current_parts():
    """Return each element with its declared parts and their guardrail values, and the exported parts."""
    contracts, errors = catalog.load_catalog(ROOT / 'catalog')
    if errors:
        raise SystemExit('surface: the catalog is not valid. Run python3 -B tools/catalog.py.')
    elements = {'mu-' + name: {part['name']: part['guardrail'] for part in contract.get('parts', [])}
                for name, contract in sorted(contracts.items()) if contract.get('parts')}
    # The thread renders envelopes and has no fill contract. The theme guide lists its parts. An asterisk marks
    # a guardrail part. tests/test_parts.py compares the guide with the source.
    rows = dict(ROW.findall(guide_section('## Declared parts')))
    elements['mu-thread'] = {name: bool(mark) for name, mark in PART.findall(rows['mu-thread'])}
    exported = [{'outer': outer, 'inner': inner, 'part': part, 'name': name}
                for outer, inner, part, name in EXPORTED.findall(guide_section('### Exported parts'))]
    return {'elements': dict(sorted(elements.items())), 'exported': exported}


def current_tokens(data=None):
    """Return the name of the CSS custom property of each token, and each old name that a rename keeps.

    The token stylesheet sets the default of a renamed token under its old name, so a page can set either name.
    """
    data = tokens.load() if data is None else data
    return sorted({tokens.css_name(name) for name in [*data['tokens'], *data.get('renamed', {})]})


def exports_of(path):
    """Return the names that a module of the kit exports."""
    text = (ROOT / path).read_text(encoding='utf-8')
    names = set(EXPORT_NAME.findall(text))
    for group in EXPORT_LIST.findall(text):
        names |= {item.split(' as ')[-1].strip() for item in group.split(',') if item.strip()}
    return sorted(names)


def source_text(folders, suffixes):
    return '\n'.join(path.read_text(encoding='utf-8') for folder in folders
                     for path in sorted((ROOT / folder).rglob('*')) if path.suffix in suffixes)


def part_errors(snapshot, found):
    errors = []
    for element, parts in snapshot['elements'].items():
        now = found['elements'].get(element)
        if now is None:
            errors.append('parts.json: the element %s is not in the kit. %s' % (element, MAJOR))
            continue
        for name, guardrail in parts.items():
            if name not in now:
                errors.append('parts.json: the part %s of %s is not in the kit. %s' % (name, element, MAJOR))
            elif now[name] != guardrail:
                errors.append('parts.json: the part %s of %s has a different guardrail value. %s' % (name, element, MAJOR))
        errors += ['parts.json: the part %s of %s is new. %s' % (name, element, ADD) for name in now if name not in parts]
    errors += ['parts.json: the element %s is new. %s' % (element, ADD)
               for element in found['elements'] if element not in snapshot['elements']]
    for item in snapshot['exported']:
        if item not in found['exported']:
            errors.append('parts.json: the exported part %s of %s is not in the kit, or it has a different source. %s'
                          % (item['name'], item['outer'], MAJOR))
        else:
            # The guardrail value of an exported part is the value of the declared part of the outer element.
            inner = found['elements'].get(item['inner'], {}).get(item['part'])
            outer = found['elements'].get(item['outer'], {}).get(item['name'])
            if inner is not None and outer is not None and inner != outer:
                errors.append('parts.json: the exported part %s of %s does not have the guardrail value of its inner'
                              ' part.' % (item['name'], item['outer']))
    errors += ['parts.json: the exported part %s of %s is new. %s' % (item['name'], item['outer'], ADD)
               for item in found['exported'] if item not in snapshot['exported']]
    return errors


def token_errors(snapshot, found):
    errors = ['tokens.json: the token name %s is not in the token file, and no rename keeps it. %s'
              % (name, MAJOR) for name in snapshot['names'] if name not in found]
    errors += ['tokens.json: the token name %s is new. %s' % (name, ADD) for name in found if name not in snapshot['names']]
    styles = source_text(['src/tokens', 'src/styles'], {'.css'})
    scripts = source_text(['src'], {'.js'})
    for name, values in snapshot['attributes'].items():
        for value in values:
            # A page attribute selects tokens in a stylesheet. The kit elements read control-display.
            used = ('[%s="%s"]' % (name, value) in styles if name.startswith('data-mu-')
                    else re.search(r"'%s'" % re.escape(value), scripts) is not None and name in scripts)
            if not used:
                errors.append('tokens.json: the kit does not use the value %s of the attribute %s. %s' % (value, name, MAJOR))
    return errors


def current_texts():
    return json.loads((ROOT / 'src/locale/texts.json').read_text(encoding='utf-8'))


def refusal_errors(snapshot):
    """Compare the refusal of a page with no locale. A locale can translate these texts."""
    texts = current_texts()
    keys = {'reason': 'refusal.reason', 'next': 'refusal.next', 'details_label': 'refusal.details'}
    errors = ['refusal.json: the key %s of src/locale/texts.json does not have the text of %s. %s' % (key, name, MAJOR)
              for name, key in keys.items() if texts.get(key) != snapshot[name]]
    # The base class of the elements sends the event, with the list of the error texts in detail.errors.
    event = "new CustomEvent('%s', { bubbles: true, composed: true, detail: { errors } })" % snapshot['event']
    if event not in (ROOT / 'src/primitives/base.js').read_text(encoding='utf-8'):
        errors.append('refusal.json: src/primitives/base.js does not send the event %s with detail.errors. %s'
                      % (snapshot['event'], MAJOR))
    return errors


def text_key_errors(snapshot, found):
    """Compare the key names of the kit texts and their placeholders. The English words can change."""
    errors = ['texts.json: the key %s is not in src/locale/texts.json. %s' % (key, MAJOR) for key in snapshot if key not in found]
    errors += ['texts.json: the placeholders or the type of the text %s changed. %s' % (key, MAJOR)
               for key in snapshot if key in found and snapshot[key] != found[key]]
    return errors + ['texts.json: the key %s is new. %s' % (key, ADD) for key in found if key not in snapshot]


def current_text_keys():
    return {key: {'placeholders': sorted(set(re.findall(r'\{([a-z_]+)\}', text if isinstance(text, str) else text['other']))),
                  'plural': not isinstance(text, str)} for key, text in current_texts().items()}


def export_errors(snapshot):
    errors = []
    for path, names in snapshot['functions'].items():
        if not (ROOT / path).is_file():
            errors.append('exports.json: the module %s is not in the kit. %s' % (path, MAJOR))
            continue
        found, trial = exports_of(path), snapshot['experimental'].get(path, [])
        errors += ['exports.json: %s does not export %s. %s' % (path, name, MAJOR) for name in names if name not in found]
        errors += ['exports.json: %s does not export the experimental name %s. Remove it from the snapshot.' % (path, name)
                   for name in trial if name not in found]
        errors += ['exports.json: the export %s of %s is stable and experimental. Keep one.' % (name, path) for name in trial if name in names]
        if path in snapshot['complete']:
            errors += ['exports.json: the export %s of %s is new. %s' % (name, path, ADD) for name in found
                       if name not in names and name not in trial]
    return errors


def current_error_codes():
    path = ROOT / 'src/render/error-codes.json'
    return set(json.loads(path.read_text(encoding='utf-8')))


def error_code_errors(snapshot):
    stable, current = set(snapshot['codes']), current_error_codes()
    return (['error-codes.json: the code %s is missing from the kit. %s' % (code, MAJOR) for code in sorted(stable - current)]
            + ['error-codes.json: the code %s is new. %s' % (code, ADD) for code in sorted(current - stable)])


def errors():
    """Return each difference between the snapshots and the kit."""
    return (part_errors(read('parts.json'), current_parts()) + token_errors(read('tokens.json'), current_tokens())
            + refusal_errors(read('refusal.json')) + export_errors(read('exports.json'))
            + error_code_errors(read('error-codes.json')) + text_key_errors(read('texts.json')['keys'], current_text_keys()))


def dump(value):
    return json.dumps(value, indent=1) + '\n'


def write():
    """Add each new item to the snapshots. Stop if a stable item is not in the kit."""
    blocking = [error for error in errors() if not error.endswith(ADD)]
    if blocking:
        raise SystemExit('surface: the snapshots stay as they are.\n' + '\n'.join(blocking))
    parts, found = read('parts.json'), current_parts()
    parts['elements'], parts['exported'] = found['elements'], found['exported']
    (SURFACE / 'parts.json').write_text(dump(parts), encoding='utf-8')
    names = read('tokens.json')
    names['names'] = sorted(set(names['names']) | set(current_tokens()))
    (SURFACE / 'tokens.json').write_text(dump(names), encoding='utf-8')
    exports = read('exports.json')
    for path in exports['complete']:
        new = set(exports_of(path)) - set(exports['experimental'].get(path, []))
        exports['functions'][path] = sorted(set(exports['functions'][path]) | new)
    (SURFACE / 'exports.json').write_text(dump(exports), encoding='utf-8')
    (SURFACE / 'error-codes.json').write_text(dump({'codes': sorted(current_error_codes())}), encoding='utf-8')
    (SURFACE / 'texts.json').write_text(dump({'keys': current_text_keys()}), encoding='utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--write', action='store_true', help='add each new item to the snapshots')
    args = parser.parse_args()
    if args.write:
        write()
    found = errors()
    print(json.dumps({'passed': not found, 'errors': found,
                      'scope': 'The declared parts, token names, refusal text, exports, error codes and text keys of the kit'
                               ' against the snapshots. No browser result.'}, indent=2))
    return 1 if found else 0


if __name__ == '__main__':
    sys.exit(main())
