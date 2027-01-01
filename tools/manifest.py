"""Make the catalog manifest of the release. docs/contracts/catalog-manifest.md gives the format.

tools/build.py --write-catalog-manifest writes the manifest, and tools/catalog.py checks it.
"""
from decimal import Decimal
import hashlib
import json
import math
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
# The manifest of the kit, and its copy in the conformance set.
FILES = ['catalog/release/manifest.json', 'conformance/v1/catalog/manifest.json']
KIT_VERSION = re.compile(r"^export const KIT_VERSION = '([0-9]+\.[0-9]+\.[0-9]+)';$", re.M)
# The data fields that limit the value of their contract in a fill.
LIMITS = {'choices', 'currency', 'decimals', 'earliest', 'kind', 'latest', 'max_items', 'maximum', 'min_items', 'minimum',
          'step', 'unit'}
# The limits of the display text of a binding. src/render/bind.js checks them.
BOUND_VALUE = {'min_length': 1, 'max_length': 200}


def number_text(value):
    """Return a number as ECMAScript writes it."""
    if isinstance(value, int):
        value = float(value) if abs(value) > 2 ** 53 else value
        if isinstance(value, int):
            return str(value)
    if not math.isfinite(value):
        raise ValueError('a contract has a number that is not finite')
    if value == 0:
        return '0'
    sign, digits, exponent = Decimal(repr(value)).normalize().as_tuple()
    digits = ''.join(map(str, digits))
    # point is the place of the decimal point, counted from the first digit.
    point = len(digits) + exponent
    if 0 < point <= 21:
        text = digits.ljust(point, '0') if len(digits) <= point else digits[:point] + '.' + digits[point:]
    elif -6 < point <= 0:
        text = '0.' + '0' * -point + digits
    else:
        text = digits[0] + ('.' + digits[1:] if digits[1:] else '') + 'e%+d' % (point - 1)
    return '-' * sign + text


def serialized(value):
    """Return a JSON value in the serialization of RFC 8785."""
    if isinstance(value, dict):
        keys = sorted(value, key=lambda key: key.encode('utf-16-be', 'surrogatepass'))
        return '{%s}' % ','.join('%s:%s' % (serialized(key), serialized(value[key])) for key in keys)
    if isinstance(value, list):
        return '[%s]' % ','.join(map(serialized, value))
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return number_text(value)
    return json.dumps(value, ensure_ascii=False)


def digest(contracts):
    """Return the digest of contracts in the full form, by name."""
    return hashlib.sha256(serialized(contracts).encode('utf-8')).hexdigest()


def holds_value(field):
    return bool(field.get('editable')) or 'bind' in field


def accepted(fields, contracts):
    """Return the names of the contracts with a value that the fields accept, also through a contract with no value."""
    found, seen = set(), set()
    queue = list(fields)
    while queue:
        field = queue.pop()
        queue += [field['items']] if 'items' in field else []
        queue += field['fields'].values() if isinstance(field.get('fields'), dict) else []
        names = [name for name in contracts if contracts[name].get('field')] if field.get('field') else [
            *field.get('names', []), *([field['name']] if field['type'] == 'component' and 'name' in field else [])]
        for name in names:
            if name in seen or name not in contracts:
                continue
            seen.add(name)
            data = contracts[name]['data'].values()
            if any(map(holds_value, data)):
                found.add(name)
            else:
                queue += data
    return sorted(found)


def without_labels(field):
    return {key: without_labels(value) if key == 'items' else value for key, value in field.items() if key != 'label'}


def field_entry(key, data, contracts):
    entry = {**without_labels(data[key]), 'editable': bool(data[key].get('editable')),
             'model_text': data[key].get('model_text', True)}
    limits = sorted(LIMITS & set(data) - {key}) if data[key].get('editable') else []
    accepts = accepted([data[key]], contracts)
    return {**entry, **({'limited_by': limits} if limits else {}), **({'accepts': accepts} if accepts else {})}


def manifest(contracts, kit, bindings):
    """Return the manifest of contracts in the full form, for a kit release and the binding keys of each action component."""
    entries = {name: {'version': contract['version'], 'kind': contract['kind'],
                      'fields': {key: field_entry(key, contract['data'], contracts)
                                 for key, field in contract['data'].items() if holds_value(field)}}
               for name, contract in contracts.items()}
    actions = {}
    for name, keys in bindings.items():
        accepts = accepted(contracts[name]['data'].values(), contracts)
        actions[name] = {'binding': keys, **({'accepts': accepts} if accepts else {})}
    return {'format': 1, 'kit': kit, 'digest': {'algorithm': 'SHA-256', 'serialization': 'RFC 8785', 'value': digest(contracts)},
            'bound_value': BOUND_VALUE, 'contracts': entries, 'actions': actions}


def manifest_text(contracts, root=ROOT):
    """Return the text of the manifest file of the kit in root."""
    kit = KIT_VERSION.search((root / 'src/version.js').read_text(encoding='utf-8')).group(1)
    bindings = json.loads((root / 'src/actions/binding-keys.json').read_text(encoding='utf-8'))
    return json.dumps(manifest(contracts, kit, bindings), indent=1, sort_keys=True, ensure_ascii=False) + '\n'


def manifest_errors(contracts, root=ROOT):
    """Return an error for each manifest file that does not agree with the contracts."""
    expected, errors = manifest_text(contracts, root), []
    for name in FILES:
        path = root / name
        if not path.is_file() or path.read_text(encoding='utf-8') != expected:
            errors.append('%s: does not agree with the contracts. Run python3 -B tools/build.py --write-catalog-manifest.' % name)
    return errors


def write(contracts, root=ROOT):
    for name in FILES:
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(manifest_text(contracts, root), encoding='utf-8')
        print(path)
