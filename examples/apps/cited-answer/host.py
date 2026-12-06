"""The host options of the cited answer service (#310). Each option is off by default.

- `--snapshot ID`: each read context opens on this snapshot. The service does not read the head.
- `--answer MODULE:FUNCTION`: the answer function of the host. The service loads it one time, at the start, from the
  command line value only. A request never names a module.
- `--route PATH`: a second POST route with the line adapter. The adapter reads one JSON object
  `{"v": 1, "id": ..., "message": ...}` and writes one JSON object with the same `id` and a `reply` or an `error`.
- `--layer LABEL=LAYER`: the layer reference for a label. A request with that label reads the layered context of the
  layer, with the label as the scope. A label that is not configured gives an error, not a read of a different layer.
- `--layer-header NAME`: the label comes only from this request header, for example a header that an auth proxy sets.
  A label in the body is an error. A request with no configured label in the header gets HTTP 403 with the reason
  `unknown_scope`.

This module checks the values and has the line adapter. The answer rule is in answer.py.
"""
import importlib
import re

REF = re.compile(r'sha256:[0-9a-f]{64}\Z')
FUNCTION = re.compile(r'[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*:[A-Za-z_][A-Za-z0-9_]*\Z')
LABEL = re.compile(r'[A-Za-z0-9][A-Za-z0-9._-]{0,63}\Z')
# Each segment starts with a letter, a digit, '_' or '-', so a route has no '.' or '..' segment.
ROUTE = re.compile(r'(?:/[A-Za-z0-9_-][A-Za-z0-9._-]{0,63}){1,8}\Z')
# The paths that the service or its file server already uses, and the mount of tools/serve.py.
RESERVED = ('/api/ask', '/api/branches')
RESERVED_PREFIXES = ('/src/', '/catalog/', '/examples/', '/api/cited-answer/')
MAX_ID = 128
# A header name is a token of RFC 9110. The server reads these headers for other checks, so a label cannot use them.
HEADER = re.compile(r"[!#$%&'*+.^_`|~0-9A-Za-z-]{1,64}\Z")
RESERVED_HEADERS = frozenset(('host', 'origin', 'content-type', 'content-length'))
# The reason of a request that has no configured label in the header of --layer-header.
UNKNOWN_SCOPE = 'unknown_scope'


def reference(value):
    """A snapshot or layer reference: sha256: and 64 lower case hex digits."""
    if not REF.match(value):
        raise ValueError('give a reference of the form sha256:<64 lower case hex digits>')
    return value


def load_function(value):
    """Import MODULE and give its attribute FUNCTION. The module must be on the import path, for example in a folder
    of PYTHONPATH. Raises ValueError for a value that is not MODULE:FUNCTION, or for a name that is not callable."""
    if not FUNCTION.match(value):
        raise ValueError('give the answer function as MODULE:FUNCTION, for example hours_host:answer')
    module, name = value.split(':')
    try:
        found = getattr(importlib.import_module(module), name)
    except (ImportError, AttributeError) as error:
        raise ValueError('cannot load %s: %s' % (value, error)) from None
    if not callable(found):
        raise ValueError('%s is not callable' % value)
    return found


def parse_layers(values):
    """{label: layer reference} from the values LABEL=LAYER. Each label occurs one time."""
    layers = {}
    for value in values:
        label, sep, ref = value.partition('=')
        if not sep or not LABEL.match(label):
            raise ValueError('give a layer as LABEL=LAYER, with a label of 1 to 64 letters, digits, ".", "_" or "-": %s' % value)
        if label in layers:
            raise ValueError('the label %s occurs more than one time' % label)
        layers[label] = reference(ref)
    return layers


def check_route(value):
    """A route path for the line adapter. It must not be a path of the page or of the file server."""
    if not ROUTE.match(value) or value in RESERVED or value.startswith(RESERVED_PREFIXES) or value == '/api/cited-answer':
        raise ValueError('give a route such as /v1/answer: segments of letters, digits, ".", "_" or "-", '
                         'and not /api/ask, /api/branches or a path of the files')
    return value


def check_header(value):
    """The name of the request header that gives the layer label."""
    if not HEADER.match(value) or value.lower() in RESERVED_HEADERS:
        raise ValueError('give a header name of 1 to 64 token characters, for example X-Scope, '
                         'and not Host, Origin, Content-Type or Content-Length')
    return value


class LineError(ValueError):
    """A line request that the adapter cannot use. `id` is the id of the request, or None."""

    def __init__(self, message, id=None):
        super().__init__(message)
        self.id = id


def line_request(request, branches, max_question, body_label=True):
    """Read one line request: {"v": 1, "id": ..., "message": ...}, and optional `branch` and `label`.

    The adapter ignores the other fields of the line, for example `session` and `history`. Gives
    (id, question, branch, label). A request with no branch reads each branch. If `body_label` is false, the label
    comes from a header, and a `label` key in the line is an error."""
    if not isinstance(request, dict):
        raise LineError('the request is not a JSON object')
    id = request.get('id')
    if not isinstance(id, str) or not 0 < len(id) <= MAX_ID:
        raise LineError('give an id of 1 to %d characters' % MAX_ID)
    if type(request.get('v')) is not int or request['v'] != 1:
        raise LineError('the version v must be 1', id)
    message = request.get('message')
    if not isinstance(message, str) or not message.strip() or len(message) > max_question:
        raise LineError('give a message of 1 to %d characters' % max_question, id)
    if not body_label and 'label' in request:
        raise LineError('the label comes from a request header, not from the line', id)
    branch, label = request.get('branch'), request.get('label')
    if branch is not None and branch not in branches:
        raise LineError('give a branch of the list, or no branch', id)
    if label is not None and not isinstance(label, str):
        raise LineError('the label must be a string', id)
    return id, message.strip(), branch, label


def line_text(result, version):
    """The reply text of an answer: each part with its number, then the source of each number."""
    parts = result['parts']
    lines = ['%s [%d]' % (part['text'], index) for index, part in enumerate(parts, 1)]
    lines += ['', 'Sources:']
    lines += ['[%d] %s, %s, version %s' % (index, part['title'], part['locator'], version(part['ref'])) for index, part in enumerate(parts, 1)]
    return '\n'.join(lines)


def line_reply(id, result, version, snapshot=None):
    """The line reply of a result. A refusal is a reply. A store or answer function error is an error.

    A reply also has `snapshot`, the snapshot that the context of the request opened, and `citations`, one
    {source, locator} for each number of the reply text. `snapshot` is the `snapshot` argument, or null, if the
    request made no read. The reply fields of a host function follow. check_result has checked them."""
    if result['status'] == 'refused' and result['reason'] in ('store_error', 'answer_error'):
        return {'v': 1, 'id': id, 'error': result['text']}
    answered = result['status'] == 'answered'
    reply = {'v': 1, 'id': id, 'reply': line_text(result, version) if answered else 'No answer: %s' % result['text'],
             'snapshot': result.get('snapshot') or snapshot,
             'citations': [{'source': part['title'], 'locator': part['locator']} for part in result['parts']] if answered else []}
    reply.update(result.get('reply_fields') or {})
    return reply
