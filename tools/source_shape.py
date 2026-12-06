"""The shape check of a source value { source, columns, view }, with no page.

src/render/source.js (sourceShapeErrors) is the same check in the kit. tools/catalog.py calls this check for a
field of the type source. It gives the same error texts as the kit for a JSON value. The page check of the kit,
checkView, also reads the bound source: its columns, its column types and its key.
"""
import json
import math
import re

VIEW_OPERATIONS = ('sort', 'filter', 'group', 'expand', 'page')
FILTER_OPERATORS = ('equals', 'not-equals', 'one-of', 'at-least', 'at-most', 'contains')
SORT_ORDERS = ('ascending', 'descending')
NAME = re.compile(r'[a-z][a-z0-9_]{0,63}')
MAX_COLUMNS = 64
MAX_VALUE = 200
MAX_CELL = 10000
MAX_ROWS = 10000
MAX_FILTERS = 8
MAX_CHOICES = 20
MAX_PAGE_SIZE = 100
MAX_PAGE_INDEX = 10000
MAX_DEPTH = 6
MAX_ITEMS = 500
MAX_ERRORS = 20
ERRORS_FULL = 'more errors are not shown'
NOT_DATA = 'must be plain data: text, a finite number, true, false, null, a list or an object'
ANY_VALUE = 'a text of %d characters at most, a finite number, true or false'
CODE_TEXT = 'looks like an expression, a formula or a function name, which a view cannot contain'

# The white space of a JavaScript pattern (\s), and the word characters of a JavaScript pattern (\w and $).
SPACE = '[\t\n\v\f\r    -     　﻿]'
WORD_CHAR = '[A-Za-z0-9_$]'
NOT_AFTER_WORD = '(?<![A-Za-z0-9_])'
# The patterns of CODE in src/render/source.js, with the meaning of the JavaScript patterns.
CODE = (
    re.compile(r'\A' + SPACE + r'*[=+\-@]'),
    re.compile(r'=>|\$\{|\{\{|\}\}|<%|%>|<script|javascript' + SPACE + '*:', re.I | re.ASCII),
    re.compile(r'&&|\|\||==|!=|<=|>='),
    re.compile(NOT_AFTER_WORD + r'function(?:' + SPACE + '*' + WORD_CHAR + r'+)?' + SPACE + r'*\(|'
               + NOT_AFTER_WORD + 'new' + SPACE + '+[A-Z]' + WORD_CHAR + '*' + SPACE + r'*\('),
    re.compile(r'\A' + SPACE + '*(eval|function|constructor|prototype|__proto__|globalThis|window|document|self)'
               + SPACE + r'*\Z'),
    re.compile(r'\A[A-Za-z_$]' + WORD_CHAR + r'*(\.[A-Za-z_$]' + WORD_CHAR + r'*)+\Z'),
)
WORD = re.compile(WORD_CHAR + '+')
WORD_LETTER = re.compile('[A-Za-z_$]')


def utf16_length(text):
    return len(text.encode('utf-16-le', errors='surrogatepass')) // 2


def calls_a_name(text):
    """Return True for a name before "(", for example "sum(" or "a1(". The time is linear in the length."""
    for match in WORD.finditer(text):
        if text[match.end():match.end() + 1] == '(' and WORD_LETTER.search(match.group()):
            return True
    return False


def looks_like_code(text):
    return isinstance(text, str) and (calls_a_name(text) or any(pattern.search(text) for pattern in CODE))


def is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def is_integer(value):
    return is_number(value) and float(value).is_integer()


def number_text(value):
    """Return a number as JavaScript String() gives it, for the numbers of a JSON value."""
    if isinstance(value, float) and value.is_integer() and abs(value) < 1e21:
        return str(int(value))
    return str(value) if isinstance(value, int) else repr(value)


def shown(value):
    """Return a short text for a value, as shown() in src/render/source.js."""
    if isinstance(value, str):
        units = value.encode('utf-16-le')
        if len(units) > 80:
            value = units[:80].decode('utf-16-le', errors='surrogatepass') + '...'
        return json.dumps(value, ensure_ascii=False)
    if value is None:
        return 'null'
    if isinstance(value, bool):
        return 'true' if value else 'false'
    if is_number(value):
        return number_text(value)
    return 'a value of type object'


class _ItemLimit(Exception):
    pass


def copy_errors(value, path, errors, state, depth, parts=()):
    """Give the errors of the bounded copy of the kit: the item limit and the depth limit."""
    state[0] += 1
    if state[0] > MAX_ITEMS:
        errors.append('%s: the value has more than %d items' % (path, MAX_ITEMS))
        raise _ItemLimit
    if depth > MAX_DEPTH:
        errors.append('%s: the value is deeper than %d levels' % (path, MAX_DEPTH))
        return
    if isinstance(value, list) and parts == ('view', 'group', 'collapsed'):
        if len(value) > MAX_ROWS:
            errors.append('%s: must be a list of %d values at most' % (path, MAX_ROWS))
            raise _ItemLimit
        return
    if isinstance(value, (list, dict)) and len(value) > MAX_ITEMS:
        errors.append('%s: the value has more than %d items' % (path, MAX_ITEMS))
        raise _ItemLimit
    if isinstance(value, list):
        for index, item in enumerate(value):
            copy_errors(item, '%s[%d]' % (path, index), errors, state, depth + 1, parts + (index,))
    elif isinstance(value, dict):
        for key, item in value.items():
            copy_errors(item, '%s.%s' % (path, key), errors, state, depth + 1, parts + (key,))


class Errors:
    """An error list with the limit of the kit."""

    def __init__(self):
        self.items = []

    def add(self, error):
        if len(self.items) < MAX_ERRORS:
            self.items.append(error)
        elif self.items[-1] != ERRORS_FULL:
            self.items.append(ERRORS_FULL)


def data_errors(value, path, errors, state, depth=0, parts=()):
    state[0] += 1
    if state[0] > MAX_ITEMS:
        if state[0] == MAX_ITEMS + 1:
            errors.add('%s: the value has more than %d items' % (path, MAX_ITEMS))
        return
    if depth > MAX_DEPTH:
        errors.add('%s: the value is deeper than %d levels' % (path, MAX_DEPTH))
        return
    if isinstance(value, str):
        if parts != ('view', 'expand', 'key') and looks_like_code(value):
            errors.add('%s: %s' % (path, CODE_TEXT))
    elif isinstance(value, list):
        if parts == ('view', 'group', 'collapsed'):
            return
        if len(value) > MAX_ITEMS:
            errors.add('%s: the value has more than %d items' % (path, MAX_ITEMS))
            return
        for index, item in enumerate(value):
            data_errors(item, '%s[%d]' % (path, index), errors, state, depth + 1, parts + (index,))
    elif isinstance(value, dict):
        for key, item in value.items():
            if looks_like_code(key):
                errors.add('%s: the key %s %s' % (path, shown(key), CODE_TEXT))
            else:
                data_errors(item, '%s.%s' % (path, key), errors, state, depth + 1, parts + (key,))
    elif not (value is None or isinstance(value, bool) or is_number(value)):
        errors.add('%s: %s' % (path, NOT_DATA))


def exact_keys(value, keys, path, errors, optional=()):
    if not isinstance(value, dict):
        errors.add(path + ': must be an object')
        return False
    good = True
    for key in value:
        if key not in keys and key not in optional:
            errors.add('%s: unknown key %s' % (path, shown(key)))
            good = False
    for key in keys:
        if key not in value:
            errors.add('%s.%s: is missing' % (path, key))
            good = False
    return good


def column_error(column, path, errors):
    if isinstance(column, str) and NAME.fullmatch(column):
        return 'any'
    errors.add(path + ': must be a column name, a lowercase name of 1 to 64 characters')
    return None


def value_error(value, path, errors, longest=MAX_VALUE):
    valid = ((isinstance(value, str) and utf16_length(value) <= longest) or is_number(value)
             or isinstance(value, bool))
    if not valid:
        errors.add('%s: must be %s' % (path, ANY_VALUE % longest))
    return valid


def filter_errors(item, path, errors):
    if not isinstance(item, dict):
        errors.add(path + ': must be an object')
        return
    operators = [key for key in item if key != 'column']
    for key in operators:
        if key not in FILTER_OPERATORS:
            errors.add('%s: unknown operator %s' % (path, shown(key)))
    kind = column_error(item.get('column'), path + '.column', errors)
    known = [key for key in operators if key in FILTER_OPERATORS]
    if len(known) != 1:
        errors.add('%s: give exactly one operator from %s' % (path, ', '.join(FILTER_OPERATORS)))
        return
    if not kind:
        return
    operator = known[0]
    at = '%s.%s' % (path, operator)
    value = item[operator]
    if operator == 'one-of':
        if not isinstance(value, list) or not 1 <= len(value) <= MAX_CHOICES:
            errors.add('%s: must be a list of 1 to %d values' % (at, MAX_CHOICES))
            return
        for index, choice in enumerate(value):
            value_error(choice, '%s[%d]' % (at, index), errors)
    else:
        value_error(value, at, errors)


def collapsed_errors(values, path, errors):
    """Check the shape. A valid value with no matching group has no effect and stays in the view."""
    if not isinstance(values, list):
        errors.add(path + ': must be a list')
        return
    seen = set()
    for index, value in enumerate(values):
        at = '%s[%d]' % (path, index)
        if value == '':
            value = None
        if value is not None and not value_error(value, at, errors, MAX_CELL):
            continue
        key = (isinstance(value, bool), value)
        if key in seen:
            errors.add(at + ': the group value is in the list two times')
        seen.add(key)


def operation_errors(operation, state, path, errors):
    if operation == 'sort':
        if exact_keys(state, ['column', 'order'], path, errors):
            column_error(state['column'], path + '.column', errors)
            if state['order'] not in SORT_ORDERS:
                errors.add(path + '.order: must be ascending or descending')
    elif operation == 'filter':
        if not isinstance(state, list):
            filter_errors(state, path, errors)
        elif not 1 <= len(state) <= MAX_FILTERS:
            errors.add('%s: must be one filter or a list of 1 to %d filters' % (path, MAX_FILTERS))
        else:
            for index, item in enumerate(state):
                filter_errors(item, '%s[%d]' % (path, index), errors)
    elif operation == 'group':
        if exact_keys(state, ['column'], path, errors, ['collapsed']):
            kind = column_error(state['column'], path + '.column', errors)
            if kind and 'collapsed' in state:
                collapsed_errors(state['collapsed'], path + '.collapsed', errors)
    elif operation == 'expand':
        if exact_keys(state, ['key'], path, errors):
            value_error(state['key'], path + '.key', errors, MAX_CELL)
    elif exact_keys(state, ['size', 'index'], path, errors):
        if not (is_integer(state['size']) and 1 <= state['size'] <= MAX_PAGE_SIZE):
            errors.add('%s.size: must be an integer from 1 to %d' % (path, MAX_PAGE_SIZE))
        if not (is_integer(state['index']) and 0 <= state['index'] <= MAX_PAGE_INDEX):
            errors.add('%s.index: must be an integer from 0 to %d' % (path, MAX_PAGE_INDEX))


def source_shape_errors(value, operations, path):
    """Return the errors of the shape of a source value. Each error starts with path."""
    copied = []
    try:
        copy_errors(value, path, copied, [0], 0)
    except _ItemLimit:
        pass
    if copied:
        return copied[:MAX_ERRORS]
    errors = Errors()
    data_errors(value, path, errors, [0])
    if errors.items:
        return errors.items
    if not isinstance(value, dict):
        return [path + ': must be an object']
    for key in value:
        if key not in ('source', 'columns', 'view'):
            errors.add('%s: unknown key %s' % (path, shown(key)))
    name = value.get('source')
    if not (isinstance(name, str) and NAME.fullmatch(name)):
        errors.add(path + '.source: must be a source name, a lowercase name of 1 to 64 characters')
    columns = value.get('columns')
    if not isinstance(columns, list) or not 1 <= len(columns) <= MAX_COLUMNS:
        errors.add('%s.columns: must be a list of 1 to %d column names' % (path, MAX_COLUMNS))
    else:
        seen = set()
        for index, column in enumerate(columns):
            at = '%s.columns[%d]' % (path, index)
            if column_error(column, at, errors) and column in seen:
                errors.add('%s: the column %s is in the list two times' % (at, column))
            if isinstance(column, str):
                seen.add(column)
    if 'view' not in value:
        return errors.items
    view = value['view']
    if not isinstance(view, dict):
        errors.add(path + '.view: must be an object')
        return errors.items
    for operation, state in view.items():
        if operation not in VIEW_OPERATIONS:
            errors.add('%s.view: unknown view operation %s' % (path, shown(operation)))
        elif operation not in operations:
            errors.add('%s.view.%s: the component does not declare the operation %s' % (path, operation, operation))
        else:
            operation_errors(operation, state, '%s.view.%s' % (path, operation), errors)
    return errors.items
