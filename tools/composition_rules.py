"""The composition rules of docs/contracts/composition.md, for the case runner.

src/render/rules.js is the same check in the kit. tests/composition-rules.json holds the shared cases, and a test
of each language reads them. Each error ends with "(rule <code>)".
"""

RULE_CODES = ('one-primary', 'heading-order', 'empty-section', 'grid-columns')
# The declared width of a region or a surface, and the maximum number of columns of a table or a data grid.
WIDTH_COLUMNS = {'narrow': 3, 'medium': 6, 'wide': 12}
# The layout parts of a Compose tree. A layout part with no children is an empty section.
LAYOUT_PARTS = {'stack', 'grid'}
MAX_HEADING = 3
MAX_DEPTH = 16


def is_fill(value):
    return isinstance(value, dict) and isinstance(value.get('component'), str) and isinstance(value.get('data'), dict)


def ruled(code, path, text):
    return '%s: %s (rule %s)' % (path, text, code)


def is_primary_action(fill):
    """Return True for a declared primary action: a button with the emphasis primary.

    A button with no emphasis is not counted. An action element declares no emphasis, so the rule does not count it.
    """
    return is_fill(fill) and fill['component'] == 'button' and fill['data'].get('emphasis') == 'primary'


def group_errors(fills, path):
    """Return the errors of one group: the items of a region, the children of a node or one list of a fill."""
    primary = [index for index, fill in enumerate(fills) if is_primary_action(fill)]
    return [ruled('one-primary', '%s[%d]' % (path, index),
                  'a group has one primary action at most, and %s[%d] is the primary action' % (path, primary[0]))
            for index in primary[1:]]


def skipped_heading(blocks):
    """Return the index of the first heading that skips a level, or None. The first heading has level 1."""
    level = 0
    for index, block in enumerate(blocks):
        if not is_fill(block) or block['component'] != 'rich-heading':
            continue
        value = block['data'].get('level')
        if not isinstance(value, int) or isinstance(value, bool) or value != min(value, level + 1, MAX_HEADING):
            return index
        level = value
    return None


def column_count(fill):
    """Return the number of columns of a table or a data grid: a list of columns, or a bound source with columns."""
    if fill['component'] not in ('table', 'data-grid'):
        return 0
    columns = fill['data'].get('columns')
    if isinstance(columns, list):
        return len(columns)
    if isinstance(columns, dict) and isinstance(columns.get('columns'), list):
        return len(columns['columns'])
    return 0


def fill_rule_errors(fill, path='', width=None, depth=0):
    """Return the errors of the composition rules in one fill and in each fill in its data."""
    if not is_fill(fill) or depth > MAX_DEPTH:
        return []
    errors = []
    name, data = fill['component'], fill['data']
    at = path + '.data' if path else 'data'
    if name == 'form-section' and data.get('lines') == []:
        errors.append(ruled('empty-section', at + '.lines', 'a section has one line or more'))
    if name == 'rich-text' and isinstance(data.get('blocks'), list):
        index = skipped_heading(data['blocks'])
        if index is not None:
            errors.append(ruled('heading-order', '%s.blocks[%d].data.level' % (at, index),
                                'a heading cannot skip a level'))
    limit = WIDTH_COLUMNS.get(width)
    if limit is not None and column_count(fill) > limit:
        errors.append(ruled('grid-columns', at + '.columns', 'a %s region shows %d columns at most' % (width, limit)))
    for key, value in data.items():
        if not isinstance(value, list):
            continue
        listed = '%s.%s' % (at, key)
        if any(is_fill(item) for item in value):
            errors += group_errors(value, listed)
        for index, item in enumerate(value):
            errors += fill_rule_errors(item, '%s[%d]' % (listed, index), None, depth + 1)
    return errors


def arrange_rule_errors(value, width=None):
    """Return the rule errors of an arrange fill. The region is one group."""
    items = value.get('items') if isinstance(value, dict) else None
    if not isinstance(items, list):
        return []
    errors = []
    for index, item in enumerate(items):
        errors += fill_rule_errors(item, 'items[%d]' % index, width)
    return errors + group_errors(items, 'items')


def tree_rule_errors(tree, width=None):
    """Return the rule errors of a Compose tree. The children of each node are one group."""
    errors = []
    nodes = [(tree.get('root') if isinstance(tree, dict) else None, 'root', 0)]
    while nodes:
        node, path, depth = nodes.pop(0)
        if not isinstance(node, dict) or depth > MAX_DEPTH:
            continue
        children = node.get('children', [])
        children = children if isinstance(children, list) else []
        if is_fill(node):
            errors += fill_rule_errors(node, path, width)
        if node.get('component') in LAYOUT_PARTS and not children:
            errors.append(ruled('empty-section', path + '.children', 'a layout part has one child or more'))
        errors += group_errors(children, path + '.children')
        nodes += [(child, '%s.children[%d]' % (path, index), depth + 1) for index, child in enumerate(children)]
    return errors
