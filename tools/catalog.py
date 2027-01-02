#!/usr/bin/env python3
"""Validate the component contracts and the fills. See catalog/schema/README.md.

A contract file has the short form (format 3) or the full form (format 2). resolve gives the full form of a
contract. Each other function reads only the full form.
"""
import copy
import datetime
from fractions import Fraction
import json
import math
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import source_shape  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
SCHEMA_DIR = ROOT / 'catalog' / 'schema'
KEYWORDS = {'$schema', '$id', '$defs', '$ref', 'title', 'description', 'type', 'properties', 'required',
            'additionalProperties', 'propertyNames', 'minProperties', 'maxProperties', 'items', 'minItems',
            'maxItems', 'uniqueItems', 'enum', 'const', 'pattern', 'minLength', 'maxLength', 'minimum',
            'maximum', 'oneOf'}
TYPE_NAMES = {'object': 'an object', 'array': 'a list', 'string': 'a string', 'boolean': 'true or false',
              'integer': 'an integer', 'number': 'a number', 'null': 'null'}
MAX_DEPTH = 8
# The maximum number of unknown keys that get one error each. More unknown keys get one error in all.
MAX_UNKNOWN = 10
# A declared name has 40 characters at most. An error shows only the first 40 characters of a longer key,
# because the size of a key can have no limit.
MAX_NAME = 40
DATE = re.compile(r'[0-9]{4}-[0-9]{2}-[0-9]{2}')
TIME = re.compile(r'([01][0-9]|2[0-3]):([0-5][0-9])')
TIME_ZONE = re.compile(r'[A-Za-z_][A-Za-z0-9_+-]*(/[A-Za-z_][A-Za-z0-9_+-]*)+')


# The code points that String.trim() removes in the browser validator.
LABEL_SPACE = ('\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005'
               '\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff')
PAGE_TEXT_FIELDS = {'empty-state': ('title', 'text'), 'skeleton': ('label',), 'badge': ('text',), 'avatar': ('name',)}
WORK_ITEMS = {'run-steps': ('steps', 'name'), 'plan': ('tasks', 'name'), 'approval-queue': ('items', 'title', 'summary')}


def shown(key):
    return key[:MAX_NAME] + '...' if len(key) > MAX_NAME else key


def parse_json(text):
    """Parse JSON. Refuse duplicate keys, NaN and Infinity."""
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ValueError('duplicate key ' + key)
            result[key] = value
        return result

    def constant(name):
        raise ValueError('not a JSON number: ' + name)
    return json.loads(text, object_pairs_hook=pairs, parse_constant=constant)


def load_schema(name):
    return parse_json((SCHEMA_DIR / name).read_text(encoding='utf-8'))


def where(path, label):
    return path or label


def is_type(value, name):
    if name == 'object':
        return isinstance(value, dict)
    if name == 'array':
        return isinstance(value, list)
    if name == 'string':
        return isinstance(value, str)
    if name == 'boolean':
        return isinstance(value, bool)
    if name == 'integer':
        # As in JSON Schema 2020-12, 1.0 is an integer. A browser cannot tell 1.0 from 1 after JSON.parse.
        if isinstance(value, float):
            return math.isfinite(value) and value.is_integer()
        return isinstance(value, int) and not isinstance(value, bool)
    if name == 'number':
        # A Python integer has no size limit. math.isfinite() cannot convert a very large one to a float.
        if isinstance(value, float):
            return math.isfinite(value)
        return isinstance(value, int) and not isinstance(value, bool)
    if name == 'null':
        return value is None
    raise ValueError('unknown schema type ' + name)


def python_pattern(pattern):
    """In a JSON schema, $ at the end matches only at the end. In Python, it also matches before a final newline."""
    if pattern.endswith('$') and not pattern.endswith('\\$'):
        return pattern[:-1] + r'\Z'
    return pattern


def canonical(value):
    """Return a key that compares JSON values by value. 1.0 and 1 are equal. True and 1 are not."""
    def normal(item):
        if isinstance(item, float) and item.is_integer():
            return int(item)
        if isinstance(item, dict):
            return {key: normal(child) for key, child in item.items()}
        if isinstance(item, list):
            return [normal(child) for child in item]
        return item
    return json.dumps(normal(value), sort_keys=True)


def schema_errors(value, schema, root=None, path='', label='(value)'):
    """Validate value against a JSON schema that uses only the keywords in KEYWORDS."""
    root = schema if root is None else root
    unknown = set(schema) - KEYWORDS
    if unknown:
        raise ValueError('unsupported schema keywords: %s' % sorted(unknown))
    at = where(path, label)
    if '$ref' in schema:
        ref = schema['$ref']
        if not ref.startswith('#/$defs/'):
            raise ValueError('unsupported $ref ' + ref)
        return schema_errors(value, root['$defs'][ref[len('#/$defs/'):]], root, path, label)
    if 'oneOf' in schema:
        results = [schema_errors(value, branch, root, path, label) for branch in schema['oneOf']]
        passed = sum(1 for errors in results if not errors)
        if passed > 1:
            return ['%s: matches more than one form' % at]
        if not passed:
            return min(results, key=len)
        # The other keywords of the schema also apply, for example the properties next to a oneOf of required keys.
    if 'const' in schema and canonical(value) != canonical(schema['const']):
        return ['%s: must be %s' % (at, json.dumps(schema['const']))]
    if 'enum' in schema and canonical(value) not in {canonical(item) for item in schema['enum']}:
        return ['%s: must be one of %s' % (at, ', '.join(json.dumps(item) for item in schema['enum']))]
    if 'type' in schema and not is_type(value, schema['type']):
        return ['%s: must be %s' % (at, TYPE_NAMES[schema['type']])]
    errors = []
    if isinstance(value, str):
        if len(value) < schema.get('minLength', 0):
            errors.append('%s: fewer than %d characters' % (at, schema['minLength']))
        if 'maxLength' in schema and len(value) > schema['maxLength']:
            errors.append('%s: more than %d characters' % (at, schema['maxLength']))
        if 'pattern' in schema and not re.search(python_pattern(schema['pattern']), value):
            errors.append('%s: does not agree with the pattern %s' % (at, schema['pattern']))
    if is_type(value, 'number'):
        if 'minimum' in schema and value < schema['minimum']:
            errors.append('%s: less than the minimum %s' % (at, schema['minimum']))
        if 'maximum' in schema and value > schema['maximum']:
            errors.append('%s: more than the maximum %s' % (at, schema['maximum']))
    if isinstance(value, list):
        if len(value) < schema.get('minItems', 0):
            errors.append('%s: fewer than %d items' % (at, schema['minItems']))
        if 'maxItems' in schema and len(value) > schema['maxItems']:
            # Do not read the items of a list that is too long. Its size can have no limit.
            return errors + ['%s: more than %d items' % (at, schema['maxItems'])]
        if schema.get('uniqueItems') and len({canonical(item) for item in value}) != len(value):
            errors.append('%s: the items are not unique' % at)
        if 'items' in schema:
            for index, item in enumerate(value):
                errors += schema_errors(item, schema['items'], root, '%s[%d]' % (path, index), label)
    if isinstance(value, dict):
        if len(value) < schema.get('minProperties', 0):
            errors.append('%s: fewer than %d keys' % (at, schema['minProperties']))
        if 'maxProperties' in schema and len(value) > schema['maxProperties']:
            # Do not read the keys of an object that is too large. Its size can have no limit.
            return errors + ['%s: more than %d keys' % (at, schema['maxProperties'])]
        # An object with no maxProperties can have very many unknown keys. Do not make an error for each of them.
        properties = schema.get('properties', {})
        if schema.get('additionalProperties') is False:
            unknown = 0
            for key in value:
                if key not in properties:
                    unknown += 1
                    if unknown > MAX_UNKNOWN:
                        return errors + ['%s: more than %d unknown keys' % (at, MAX_UNKNOWN)]
        for key in schema.get('required', []):
            if key not in value:
                errors.append('%s: missing key %s' % (at, key))
        for key in value:
            child = '%s.%s' % (path, shown(key)) if path else shown(key)
            if 'propertyNames' in schema:
                errors += ['%s: the key name %s' % (child, error.split(': ', 1)[1])
                           for error in schema_errors(key, schema['propertyNames'], root, child, label)]
            if key in properties:
                errors += schema_errors(value[key], properties[key], root, child, label)
            elif schema.get('additionalProperties') is False:
                errors.append('%s: unknown key %s' % (path, shown(key)) if path else '%s: unknown key' % shown(key))
            elif isinstance(schema.get('additionalProperties'), dict):
                errors += schema_errors(value[key], schema['additionalProperties'], root, child, label)
    return errors


CONTRACT_SCHEMA = load_schema('contract.schema.json')
SHORT_SCHEMA = load_schema('short.schema.json')
FILL_SCHEMA = load_schema('fill.schema.json')
DEFAULTS = load_schema('defaults.json')
# A list item with this mark extends the default list. A list with no mark replaces the default list.
MARK = '+'


def label_of(key):
    """Return the default label of a field: its key with spaces and a capital first letter."""
    text = key.replace('_', ' ')
    return text[:1].upper() + text[1:]


def merged_list(stated, default, path, errors):
    if stated is None:
        return list(default)
    marked = [item.startswith(MARK) for item in stated]
    if stated and all(marked):
        return list(default) + [item[len(MARK):] for item in stated]
    if any(marked):
        errors.append('%s: put the %s mark on each item or on no item' % (path, MARK))
    return list(stated)


def resolved_field(key, field, path, defaults, errors, tier='field'):
    """Return the full form of a short field. The keys type, label and required come first."""
    full = {'type': field['type'], 'label': field.get('label', label_of(key)),
            'required': field.get('required', defaults[tier]['required'])}
    for name, value in field.items():
        if name in full:
            continue
        if name == 'size':
            if value not in defaults['sizes']:
                errors.append('%s.size: no size has the name %s' % (path, value))
            elif 'max_length' not in field:
                full['max_length'] = defaults['sizes'][value]
        elif name == 'items':
            full['items'] = resolved_field(key, value, path + '.items', defaults, errors, 'item')
        elif name == 'fields':
            full['fields'] = {key: resolved_field(key, field, path + '.fields.' + key, defaults, errors)
                              for key, field in value.items()}
        else:
            full[name] = value
    return full


def resolve(contract, defaults=None):
    """Return the full form (format 2) of a contract, and the errors of the short form.

    A contract with no format key, or with the format of the defaults file, has the short form. Each other
    contract comes back with no change, and contract_errors validates it as the full form. The result of a
    short contract has the key order of contract.schema.json. Validate the result with contract_errors.
    """
    defaults = DEFAULTS if defaults is None else defaults
    if isinstance(contract, dict) and contract.get('format', defaults['format']) != defaults['format']:
        return contract, []
    errors = schema_errors(contract, SHORT_SCHEMA, label='(contract)')
    if errors:
        return None, errors
    base = defaults['contract']
    values = {**base, **contract, 'format': CONTRACT_SCHEMA['properties']['format']['const']}
    values['slots'] = {**(base['slots'] if values['ai_content'] else {}), **contract.get('slots', {})}
    values['data'] = {key: resolved_field(key, field, 'data.' + key, defaults, errors)
                      for key, field in contract['data'].items()}
    for key in ('states', 'tokens'):
        values[key] = merged_list(contract.get(key), base[key], key, errors)
    access = {**base['accessibility'], **contract.get('accessibility', {})}
    order = CONTRACT_SCHEMA['properties']['accessibility']['properties']
    values['accessibility'] = {key: access[key] for key in order if key in access}
    if errors:
        return None, errors
    # The result is a copy, so a change to it does not change the defaults.
    return copy.deepcopy({key: values[key] for key in CONTRACT_SCHEMA['properties']
                          if key in values and (key != 'slots' or values['slots'])}), []


def defaults_errors(defaults=None):
    """Return the errors of the defaults file. A contract with only the necessary keys must resolve to a valid contract."""
    defaults = DEFAULTS if defaults is None else defaults
    errors = schema_errors(defaults, {'$ref': '#/$defs/defaults'}, SHORT_SCHEMA, label='(defaults)')
    if errors:
        return errors
    for change in ({}, {'ai_content': True}, {'ai_content': False}):
        full, errors = resolve({'name': 'minimum', 'description': 'The minimum contract.', 'data': {}, **change}, defaults)
        errors = errors or contract_errors(full)
        if errors:
            return errors
    return []


def fields_of(contract):
    """Yield (path, field) for each field of a contract, with list items."""
    for name, field in contract.get('data', {}).items():
        yield 'data.' + name, field
        if field['type'] == 'list':
            path = 'data.%s.items' % name
            item = field['items']
            yield path, item
            for key, nested in item.get('fields', {}).items():
                yield path + '.fields.' + key, nested


def targets(field):
    """Return the component names that a component field accepts: its name, or each item of its names."""
    return field['names'] if 'names' in field else [field['name']]


def references(contract):
    return [(path, target) for path, field in fields_of(contract)
            if field['type'] == 'component' and not field.get('field') for target in targets(field)]


def contract_errors(contract, filename=None, catalog=None, invalid=()):
    """Return the errors of one contract. If catalog is given, also check the component fields.

    invalid holds the names of contracts that exist but have errors.
    """
    errors = schema_errors(contract, CONTRACT_SCHEMA, label='(contract)')
    if errors:
        return errors
    if filename is not None and contract['name'] + '.json' != filename:
        errors.append('name: must agree with the file name ' + filename)
    part_names = set()
    for index, part in enumerate(contract.get('parts', [])):
        if part['name'] in part_names:
            errors.append(f'parts[{index}].name: the part name is not unique')
        part_names.add(part['name'])
    states = set(contract['states'])
    if 'default' not in states:
        errors.append('states: must include default')
    accessibility = contract['accessibility']
    name = accessibility.get('name', {})
    if accessibility['role'] == 'none' and 'name' in accessibility:
        errors.append('accessibility.name: a component with the role none has no accessible name')
    if accessibility['role'] != 'none' and 'name' not in accessibility:
        errors.append('accessibility.name: a component with a role needs an accessible name')
    if 'field' in name:
        field = contract['data'].get(name['field'])
        if not field or field['type'] != 'text' or not field['required']:
            errors.append('accessibility.name: the field must be a required text field')
    for path, field in fields_of(contract):
        if field.get('min_length', 0) > field.get('max_length', math.inf):
            errors.append(path + ': min_length is more than max_length')
        if field.get('min_items', 0) > field.get('max_items', math.inf):
            errors.append(path + ': min_items is more than max_items')
        if field.get('minimum', -math.inf) > field.get('maximum', math.inf):
            errors.append(path + ': minimum is more than maximum')
        if field.get('format') == 'currency' and 'currency' not in field:
            errors.append(path + '.currency: the format currency needs a currency code')
        if field.get('format') != 'currency' and 'currency' in field:
            errors.append(path + '.currency: only the format currency has a currency code')
    for key, field in contract['data'].items():
        if 'columns_of' not in field:
            continue
        name = field['columns_of']['field']
        if contract['data'].get(name, {}).get('type') != 'source':
            errors.append('data.%s.columns_of.field: the contract has no source field %s' % (key, name))
        if field['required']:
            errors.append('data.%s.columns_of: the field %s must be optional' % (key, key))
        if field['items']['type'] != 'text':
            errors.append('data.%s.columns_of: the items of the field %s must be text' % (key, key))
    # A field that takes a value that the page bound (catalog/schema/README.md, "Model text and bound values").
    labelled = {}
    for path, field in fields_of(contract):
        if field.get('model_text') is False and 'bind' not in field:
            errors.append(path + '.model_text: a field with model_text false must declare bind')
        if 'bind' not in field:
            continue
        if path.count('.') != 1:
            errors.append(path + '.bind: only a top-level field can take a bound value')
            continue
        if field['type'] == 'list' and field['items']['type'] not in BOUND_ITEMS:
            errors.append('%s.bind: the items of a list with a bound value must be %s' % (path, ' or '.join(BOUND_ITEMS)))
            continue
        # The cells of a data grid have no label of their own. The label of their column names the value.
        if 'label_of' in field['bind']:
            if 'label' in field['bind']:
                errors.append(path + '.bind: must have only one of label and label_of')
            continue
        if 'label' not in field['bind']:
            errors.append(path + '.bind: missing key label')
            continue
        name = field['bind']['label']
        sibling = contract['data'].get(name)
        if 'data.' + name == path or sibling is None or sibling['type'] != 'text' or 'bind' in sibling:
            errors.append('%s.bind.label: the contract has no other text field %s with no bind' % (path, name))
            continue
        # A binding gives the text of its label field. Thus the field cannot be a choice of the fill or have two bindings.
        if any(name in group for group in contract.get('exactly_one', [])):
            errors.append('%s.bind.label: the field %s must not be in exactly_one' % (path, name))
        if name in labelled:
            errors.append('%s.bind.label: the field %s uses the label field %s' % (path, labelled[name], name))
        else:
            labelled[name] = path[len('data.'):]
    for index, group in enumerate(contract.get('exactly_one', [])):
        for item, name in enumerate(group):
            if name not in contract['data']:
                errors.append('exactly_one[%d][%d]: the contract has no field %s' % (index, item, name))
            elif contract['data'][name]['required']:
                errors.append('exactly_one[%d][%d]: the field %s must be optional' % (index, item, name))
    if contract['ai_content'] and not contract.get('slots', {}).get('authorship', {}).get('required'):
        errors.append('slots.authorship: a contract with ai_content must declare a required authorship slot')
    if contract.get('page_only') and (contract['ai_content'] or contract.get('field')):
        errors.append('page_only: a page-only contract must have ai_content false and no field key')
    if catalog is not None:
        for path, target in references(contract):
            if target in invalid:
                errors.append('%s: no valid contract has the name %s' % (path, target))
            elif target not in catalog:
                errors.append('%s: no contract has the name %s' % (path, target))
            elif catalog[target].get('page_only'):
                errors.append('%s: only page code can fill %s, so it cannot be in a different component' % (path, target))
            elif reaches(catalog, target, contract['name']):
                errors.append('%s: the contract contains itself through %s' % (path, target))
    return errors


def reaches(catalog, start, goal):
    seen, todo = set(), [start]
    while todo:
        name = todo.pop()
        if name == goal:
            return True
        if not isinstance(name, str) or name in seen or name not in catalog:
            continue
        seen.add(name)
        try:
            todo += [target for _, target in references(catalog[name])]
        except (KeyError, TypeError, AttributeError):
            continue
    return False


def is_date(value):
    if not isinstance(value, str) or not DATE.fullmatch(value):
        return False
    try:
        datetime.date.fromisoformat(value)
        return True
    except ValueError:
        return False


# Use the same code points and grammar as navigationHref in src/render/validate.js.
NAVIGATION_FORBIDDEN = re.compile(r'[\x00-\x20\x7f-\x9f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff\\]')
NAVIGATION_HTTPS = re.compile(r'https://([^:/?#]+)(?::([0-9]{1,5}))?(?:[/?#].*)?', re.IGNORECASE | re.ASCII)
# The types of the items of a list that can take a bound value.
BOUND_ITEMS = ('text', 'date', 'number')
DNS_LABEL = re.compile(r'[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?')


def is_navigation_href(value):
    if not isinstance(value, str) or not value or NAVIGATION_FORBIDDEN.search(value):
        return False
    address = NAVIGATION_HTTPS.fullmatch(value)
    if not address:
        return not (value.startswith('//') or re.match(r'[A-Za-z][A-Za-z0-9+.-]*:', value))
    host, port = address.groups()
    if re.fullmatch(r'[0-9.]+', host) or not all(DNS_LABEL.fullmatch(label) for label in host.split('.')):
        return False
    return port is None or int(port) <= 65535


def value_errors(value, field, path, catalog, depth):
    kind = field['type']
    # Only the kit puts a bound value in such a field. A fill has no bound values here.
    if field.get('model_text') is False and not (kind == 'text' and not isinstance(value, str)):
        return [path + ': this field takes only a value that the page bound, as { "bind": "<name>" }']
    if kind == 'text':
        if not isinstance(value, str):
            return [path + ': must be a string']
        if len(value) > field['max_length']:
            return ['%s: more than %d characters' % (path, field['max_length'])]
        if len(value) < field.get('min_length', 0):
            return ['%s: fewer than %d characters' % (path, field['min_length'])]
        if field.get('format') == 'name':
            return schema_errors(value, CONTRACT_SCHEMA['$defs']['field_name'], path=path)
        return []
    if kind in ('number', 'integer'):
        if not is_type(value, kind):
            return ['%s: must be %s' % (path, 'an integer' if kind == 'integer' else 'a number')]
        if 'minimum' in field and value < field['minimum']:
            return ['%s: less than the minimum %s' % (path, field['minimum'])]
        if 'maximum' in field and value > field['maximum']:
            return ['%s: more than the maximum %s' % (path, field['maximum'])]
        return []
    if kind == 'boolean':
        return [] if isinstance(value, bool) else [path + ': must be true or false']
    if kind == 'number-or-pair':
        if is_type(value, 'number') or (isinstance(value, list) and len(value) == 2
                                        and all(is_type(item, 'number') for item in value)):
            return []
        return [path + ': must be a number or a pair of numbers']
    if kind == 'date':
        return [] if is_date(value) else [path + ': must be a date as YYYY-MM-DD']
    if kind == 'enum':
        if isinstance(value, str) and value in field['values']:
            return []
        return ['%s: must be one of %s' % (path, ', '.join(field['values']))]
    if kind == 'list':
        if not isinstance(value, list):
            return [path + ': must be a list']
        if len(value) < field.get('min_items', 0):
            return ['%s: fewer than %d items' % (path, field['min_items'])]
        if len(value) > field['max_items']:
            return ['%s: more than %d items' % (path, field['max_items'])]
        errors = []
        for index, item in enumerate(value):
            errors += value_errors(item, field['items'], '%s[%d]' % (path, index), catalog, depth)
        if not errors and field.get('unique_items') and len({canonical(item) for item in value}) != len(value):
            errors.append(path + ': the items are not unique')
        return errors
    if kind == 'record':
        return data_errors(value, field['fields'], path + '.', catalog, depth) if isinstance(value, dict) else [
            path + ': must be an object']
    if kind == 'component':
        if isinstance(value, dict):
            name = value.get('component')
            if field.get('field'):
                target = catalog.get(name) if isinstance(name, str) else None
                if target is not None and target.get('field') is not True:
                    return [path + '.component: must be a field']
            elif name not in targets(field):
                return ['%s.component: must be %s' % (path, ' or '.join(targets(field)))]
        return fill_errors(value, catalog, path, depth + 1)
    if kind == 'source':
        return source_shape.source_shape_errors(value, field['operations'], path)
    if kind == 'follow_up':
        return follow_up_shape_errors(value, path)
    raise ValueError('unknown field type ' + kind)


def data_errors(data, fields, prefix, catalog, depth):
    maximum = FILL_SCHEMA['properties']['data']['maxProperties']
    if len(data) > maximum:
        return ['%s: more than %d keys' % (prefix[:-1], maximum)]
    errors = [prefix + shown(key) + ': the contract does not declare this field' for key in data if key not in fields]
    for key, field in fields.items():
        if key in data:
            errors += value_errors(data[key], field, prefix + key, catalog, depth)
        elif field['required']:
            errors.append(prefix + key + ': a required field is missing')
    return errors


def exactly_one_errors(contract, data, prefix):
    """Return an error for each group of exactly_one where the fill does not give exactly one field."""
    return ['%sdata: give exactly one of the fields %s' % (prefix, ' and '.join(group))
            for group in contract.get('exactly_one', []) if sum(key in data for key in group) != 1]


FOLLOW_UP_ID = re.compile(r'[A-Za-z0-9][A-Za-z0-9._-]{0,63}')


def follow_up_shape_errors(value, path):
    """Return the shape errors of a follow-up reference, as followUpShapeErrors in src/actions/follow-up.js."""
    if not isinstance(value, dict):
        return ['%s: must be an object with the keys followUp and label' % path]
    unknown = [key for key in value if key not in ('followUp', 'label')]
    if unknown:
        return ['%s: unknown key %s' % (path, source_shape.shown(key)) for key in unknown]
    errors = []
    ident = value.get('followUp')
    if not isinstance(ident, str) or not FOLLOW_UP_ID.fullmatch(ident):
        errors.append('%s.followUp: the id must be 1 to 64 letters, digits, ".", "_" or "-", and start with a letter '
                      'or a digit' % path)
    label = value.get('label')
    if not isinstance(label, str) or not 1 <= len(label) <= 80:
        errors.append('%s.label: must be a text of 1 to 80 characters' % path)
    return errors


def columns_of_errors(contract, data, prefix):
    """Return the errors of each list field that labels the columns of a source field."""
    errors = []
    for key, field in contract['data'].items():
        if 'columns_of' not in field:
            continue
        name, skip = field['columns_of']['field'], field['columns_of']['skip']
        each = 'one for each column of the field %s%s' % (name, ' after the first' if skip else '')
        at = '%sdata.%s' % (prefix, key)
        if name not in data:
            if key in data:
                errors.append('%s: give this field only with the field %s' % (at, name))
            continue
        count = len(data[name]['columns']) - skip
        if count < 1:
            errors.append('%sdata.%s.columns: give at least %d columns' % (prefix, name, skip + 1))
        elif key not in data:
            errors.append('%s: give %d %s, %s' % (at, count, 'item' if count == 1 else 'items', each))
        elif len(data[key]) != count:
            errors.append('%s: must have %d %s, %s' % (at, count, 'item' if count == 1 else 'items', each))
    return errors


def version_problem(fill_version, contract_version):
    """Return the problem of a fill version for a contract version, or None.

    A contract of major version 0 needs the exact version. From major version 1, the fill needs the same major
    version and a minor version that is not larger. Thus a fill stays valid after a contract gets a new optional
    field. The patch number does not count.
    """
    major, minor = [int(part) for part in contract_version.split('.')][:2]
    if major == 0:
        return None if fill_version == contract_version else 'must be %s' % contract_version
    fill_major, fill_minor = [int(part) for part in fill_version.split('.')][:2]
    if fill_major == major and fill_minor <= minor:
        return None
    return 'must have the major version %d and a minor version of %d maximum' % (major, minor)


def fill_errors(fill, catalog, path='', depth=0):
    """Return the errors of a fill. A fill with an error is refused. The fill does not change."""
    prefix = path + '.' if path else ''
    if depth > MAX_DEPTH:
        return ['%s: the fill is nested too deep' % (path or '(fill)')]
    errors = schema_errors(fill, FILL_SCHEMA, path=path, label='(fill)')
    if errors:
        return errors
    contract = catalog.get(fill['component'])
    if contract is None:
        return ['%scomponent: no contract has the name %s' % (prefix, fill['component'])]
    version = version_problem(fill['version'], contract['version'])
    if version:
        return ['%sversion: %s' % (prefix, version)]
    data = fill['data']
    errors = data_errors(data, contract['data'], prefix + 'data.', catalog, depth)
    if not errors:
        errors += exactly_one_errors(contract, data, prefix)
    if not errors:
        errors += columns_of_errors(contract, data, prefix)
    if (not errors and fill['component'] == 'range-field' and contract['data'].get('value', {}).get('type') == 'number-or-pair'
            and all(is_type(data.get(key), 'number') for key in ('minimum', 'maximum', 'step')) and 'value' in data):
        errors += range_errors(data, prefix + 'data.')
    if (not errors and fill['component'] == 'select-field' and isinstance(data.get('choices'), list)
            and contract['data'].get('choices', {}).get('items', {}).get('type') == 'text'):
        choices = data['choices']
        if not choices:
            errors.append(prefix + 'data.choices: give at least one choice')
        elif len(set(choices)) != len(choices):
            errors.append(prefix + 'data.choices: the choices must be unique')
        elif 'value' in data and data['value'] not in choices:
            errors.append(prefix + 'data.value: the value is not one of the choices')
    if (not errors and fill['component'] == 'multi-choice-field' and isinstance(data.get('choices'), list)
            and contract['data'].get('value', {}).get('type') == 'list'):
        errors += multi_choice_errors(data, prefix + 'data.')
    if not errors and fill['component'] in ('date-range-field', 'time-field', 'date-time-field'):
        errors += date_and_time_errors(fill['component'], data, prefix + 'data.')
    if not errors and fill['component'] == 'breadcrumbs':
        items = data['items']
        for index, item in enumerate(items):
            if (index < len(items) - 1 or 'href' in item) and not is_navigation_href(item.get('href')):
                errors.append(prefix + 'data.items[%d].href: give a relative path or an https address' % index)
    if not errors and fill['component'] == 'pagination' and data['page'] > data['page_count']:
        errors.append(prefix + 'data.page: must be at most page_count')
    if not errors and fill['component'] in ('steps', 'progress'):
        if not data['label'].strip(LABEL_SPACE):
            errors.append(prefix + 'data.label: give text')
        if fill['component'] == 'steps':
            for index, label in enumerate(data['labels']):
                if not label.strip(LABEL_SPACE):
                    errors.append(prefix + 'data.labels[%d]: give text' % index)
            if data['current'] >= len(data['labels']):
                errors.append(prefix + 'data.current: must be within labels')
        elif 'value' in data and data['value'] > data['maximum']:
            errors.append(prefix + 'data.value: must be at most maximum')
    if not errors and fill['component'] in WORK_ITEMS:
        key, *fields = WORK_ITEMS[fill['component']]
        if not data['label'].strip(LABEL_SPACE):
            errors.append(prefix + 'data.label: give text')
        ids = set()
        for index, item in enumerate(data[key]):
            at = prefix + f'data.{key}[{index}].'
            if not item['id'].strip(LABEL_SPACE):
                errors.append(at + 'id: give text')
            elif item['id'] in ids:
                errors.append(at + 'id: must be unique')
            ids.add(item['id'])
            for field in fields:
                if not item[field].strip(LABEL_SPACE):
                    errors.append(at + field + ': give text')
            if (key == 'steps' and any(field in item for field in ('tool_name', 'tool_arguments', 'tool_result'))
                    and not item.get('tool_name', '').strip(LABEL_SPACE)):
                errors.append(at + 'tool_name: give a name for the tool call')
    if not errors:
        for key in PAGE_TEXT_FIELDS.get(fill['component'], ()):
            if not data[key].strip(LABEL_SPACE):
                errors.append(prefix + 'data.%s: give text' % key)
    return errors + slot_errors(fill, contract, prefix, depth)


def multi_choice_errors(data, prefix):
    value = data.get('value', [])
    low, high = data.get('min_items', 0), data.get('max_items', 500)
    if low > high:
        return [prefix + 'min_items: must be at most max_items']
    if len(value) < low:
        return [prefix + 'value: fewer than %d items' % low]
    if len(value) > high:
        return [prefix + 'value: more than %d items' % high]
    positions = {choice: index for index, choice in enumerate(data['choices'])}
    previous = -1
    for index, choice in enumerate(value):
        if choice not in positions:
            return [prefix + 'value[%d]: the value is not one of the choices' % index]
        position = positions[choice]
        if position <= previous:
            return [prefix + 'value: use the order of the choices']
        previous = position
    return []


def range_errors(data, prefix):
    minimum, maximum, step, value = (data[key] for key in ('minimum', 'maximum', 'step', 'value'))
    if maximum < minimum:
        return [prefix + 'maximum: must be at least the minimum']
    if step <= 0:
        return [prefix + 'step: must be more than zero']
    start, stride = Fraction(str(minimum)), Fraction(str(step))
    pair = isinstance(value, list)
    for index, number in enumerate(value if pair else [value]):
        path = prefix + ('value[%d]' % index if pair else 'value')
        if number < minimum or number > maximum:
            return [path + ': the number is outside the range']
        if (Fraction(str(number)) - start) % stride:
            return [path + ': the number is off a step']
    if pair and value[0] > value[1]:
        return [prefix + 'value: the low value is more than the high value']
    return []


def outside_limits(value, earliest, latest):
    return (earliest is not None and value < earliest) or (latest is not None and value > latest)


def time_minutes(value):
    match = TIME.fullmatch(value)
    if match:
        hours, minutes = map(int, match.groups())
        return hours * 60 + minutes
    return None


def date_and_time_errors(name, data, prefix):
    value = data['value']
    earliest, latest = data.get('earliest'), data.get('latest')
    if name == 'date-range-field':
        if earliest is not None and latest is not None and earliest > latest:
            return [prefix + 'earliest: the earliest date is after the latest date']
        for index, date in enumerate(value):
            if outside_limits(date, earliest, latest):
                return [prefix + 'value[%d]: the date is outside the range' % index]
        if value[1] < value[0]:
            return [prefix + 'value: the end date is before the start date']
    elif name == 'time-field':
        for key in ('earliest', 'latest'):
            if key in data and time_minutes(data[key]) is None:
                return [prefix + key + ': must be a time as HH:MM']
        if earliest is not None and latest is not None and earliest > latest:
            return [prefix + 'earliest: the earliest time is after the latest time']
        minutes = time_minutes(value)
        if minutes is None:
            return [prefix + 'value: must be a time as HH:MM']
        if outside_limits(value, earliest, latest):
            return [prefix + 'value: the time is outside the range']
        start = time_minutes(earliest) if earliest is not None else 0
        if (minutes - start) % data.get('step', 1):
            return [prefix + 'value: the time is off a step']
    else:
        if len(value) != 16 or value[10] != 'T' or not is_date(value[:10]) or time_minutes(value[11:]) is None:
            return [prefix + 'value: must be a date and time as YYYY-MM-DDTHH:MM']
        if not TIME_ZONE.fullmatch(data['time_zone']):
            return [prefix + 'time_zone: must have the form Area/Location']
    return []


def slot_errors(fill, contract, prefix, depth):
    """Only the outer fill has slots. A nested fill takes the slots of its outer fill."""
    declared = contract.get('slots', {})
    if depth > 0:
        return ['%sslots: a nested fill takes the slots of its outer fill' % prefix] if 'slots' in fill else []
    filled = fill.get('slots', {})
    errors = ['%sslots.%s: the contract does not declare this slot' % (prefix, key) for key in filled if key not in declared]
    errors += ['%sslots.%s: a required slot is missing' % (prefix, key)
               for key, slot in declared.items() if slot['required'] and key not in filled]
    return errors


def load_catalog(folder):
    """Read each contract file in folder. Return the full form of each valid contract, and the errors."""
    folder = Path(folder)
    contracts, errors, named = {}, [], set()
    for path in sorted(folder.glob('*.json')):
        try:
            contract = parse_json(path.read_text(encoding='utf-8'))
        except (OSError, UnicodeDecodeError, ValueError) as error:
            errors.append('%s: not valid JSON (%s)' % (path.name, error))
            continue
        if isinstance(contract, dict) and isinstance(contract.get('name'), str):
            named.add(contract['name'])
        full, found = resolve(contract)
        errors += ['%s: %s' % (path.name, error) for error in found]
        if not found:
            contracts[path.name] = full
    # Check the shape of each contract first. The reference check then reads only contracts with a valid shape.
    shaped = {}
    for filename, contract in contracts.items():
        if not contract_errors(contract, filename):
            shaped[contract['name']] = contract
    valid = {}
    for filename, contract in contracts.items():
        found = contract_errors(contract, filename, shaped, named - set(shaped))
        errors += ['%s: %s' % (filename, error) for error in found]
        if not found:
            valid[contract['name']] = contract
    return valid, errors


def main():
    contracts, errors = load_catalog(ROOT / 'catalog')
    errors = ['schema/defaults.json: ' + error for error in defaults_errors()] + errors
    if sys.argv[1:] == ['--resolved']:
        # The full form of each contract, one line for each. conformance/v1/catalog/resolved.json holds this output.
        lines = ['  %s: %s' % (json.dumps(name), json.dumps(contracts[name])) for name in sorted(contracts)]
        print('{\n%s\n}' % ',\n'.join(lines))
        return 1 if errors else 0
    if not errors:
        import manifest
        text = (ROOT / manifest.FILES[0])
        errors = manifest.manifest_errors(contracts)
        errors += schema_errors(parse_json(text.read_text(encoding='utf-8')), load_schema('manifest.schema.json'),
                                label='(manifest)') if text.is_file() else []
    print(json.dumps({'passed': not errors, 'contracts': sorted(contracts), 'errors': errors,
                      'scope': 'The contract files in catalog/ against contract formats 2 and 3, and the catalog manifest. No browser result.'},
                     indent=2))
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
