"""The fixed answer rule of the cited answer example. It uses no model.

1. The words of the question, with the words of a fixed stop list removed, are the key words.
2. The service opens a read context on the head of the collection of the filter. If the host gives a snapshot, the
   context opens on that snapshot, and the service does not read the head. If the request has a configured label, the
   context also has the layer of that label.
3. `list_items` with the filter `{"equals": {"branch": ...}}` gives the artifacts of the branch. With no branch, it
   gives each artifact. The store applies the
   filter as an exact match on declared metadata. An item that is not `ok` does not apply, and it does not fail to apply.
   The service uses only the `ok` items.
4. `search_text` gives the location of each key word. The service keeps only the locations in the artifacts of step 3.
5. `read` gives the bytes and the descriptor of each such artifact. A sentence of the text that has each key word is one
   part of the answer. The part quotes the sentence. Its citation has the source title, the locator and the reference of
   the content version, from the descriptor.
6. If no sentence has each key word, the answer is a refusal with the reason `no_match`. An answer never has a part
   with no citation.

Each answer has a budget, so that one question cannot make a large number of store reads. The rule stops when it has
MAX_PARTS parts, after MAX_READS reads, or after MAX_SECONDS seconds. It checks the parts and the time before
each page and before each sentence. It gives the parts that it found in the budget.

A host can give a different answer function (#310). The function gets a `Read` and the request, and gives a result
in the form of `respond`. `check_result` checks that form.
"""
import base64
import json
import time
import urllib.parse

from store import SOURCE_NS, StoreError, words

# Words that do not select content. The rule removes them from the key words.
STOP = frozenset((
    'a', 'an', 'and', 'are', 'at', 'be', 'branch', 'can', 'do', 'does', 'for', 'from', 'has', 'have', 'how', 'i', 'in',
    'is', 'it', 'library', 'me', 'my', 'of', 'on', 'or', 'please', 'tell', 'the', 'there', 'to', 'we', 'what', 'when',
    'where', 'which', 'will', 'you',
))
MAX_KEY_WORDS = 8
MAX_PARTS = 4
MAX_READS = 8
MAX_SECONDS = 15
MAX_QUESTION = 300
FILTER_KEY = 'branch'
# The limits of a result of a host answer function.
MAX_TEXT = 2000
MAX_PASSAGE = 1 << 16
MAX_REASON = 64
MAX_FIELDS = 1 << 14
MAX_DEPTH = 32
# The keys of a line reply. The reply fields of a host function cannot use them.
REPLY_KEYS = frozenset(('v', 'id', 'reply', 'snapshot', 'citations', 'error'))


def key_words(question):
    """The folded key words of the question, in their order, with no duplicate."""
    found = []
    for _start, _end, word in words(question.encode('utf-8')):
        text = word.decode('utf-8', 'replace')
        if text not in STOP and text not in found:
            found.append(text)
    return found[:MAX_KEY_WORDS]


def sentences(data):
    """The byte ranges of the sentences of a text. A sentence ends after a full stop that a space, a line end or
    the end of the text follows, or at a line end."""
    found, start = [], 0
    for index, byte in enumerate(data):
        end = None
        if byte == 0x2E and (index + 1 == len(data) or data[index + 1] in b' \n\r\t'):
            end = index + 1
        elif byte == 0x0A:
            end = index
        if end is not None:
            if data[start:end].strip():
                found.append((start, end))
            start = index + 1
    if data[start:].strip():
        found.append((start, len(data)))
    # Remove the white space at the start of each sentence.
    return [(start + len(data[start:end]) - len(data[start:end].lstrip()), end) for start, end in found]


def _ok(read, operation, request):
    result = read.call(operation, request)
    if result.get('status') not in ('ok', 'partial'):
        raise StoreError('%s gave the status %s' % (operation, result.get('status')))
    return [item for item in result.get('items', []) if isinstance(item, dict) and item.get('status') == 'ok']


class Read:
    """The read context of one answer. The context opens at the first call, so that a question with no key word
    makes no read. It opens on the head of the collection, or on the snapshot of the host. With a layer
    (scope, reference), it is a layered context of that layer. `call` adds the context to each request."""

    def __init__(self, store, collection, snapshot=None, layer=None):
        self.store, self.collection, self.snapshot, self.layer = store, collection, snapshot, layer
        self.context = None
        self.root = None

    def open(self):
        if self.context is None:
            request = {'roots': [self.snapshot]} if self.snapshot else {'heads': [self.collection]}
            if self.layer:
                request['layer'] = {'ref': self.layer[1], 'scope': self.layer[0]}
            result = self.store.call('open_context', request)
            context, items = result.get('context'), result.get('items')
            if (result.get('status') != 'ok' or not isinstance(context, str) or not isinstance(items, list)
                    or len(items) != (2 if self.layer else 1)
                    or not all(isinstance(item, dict) and item.get('status') == 'ok' and isinstance(item.get('ref'), str) for item in items)):
                raise StoreError('open_context gave no context on %s%s' % (
                    'the snapshot %s' % self.snapshot if self.snapshot else 'the head of %s' % self.collection,
                    ' with the layer of %s' % self.layer[0] if self.layer else ''))
            self.context, self.root = context, items[0]['ref']
        return self.context

    def call(self, operation, request):
        """Call one read operation in the context. The context is the only view of this answer."""
        if operation in ('open_context', 'close_context'):
            raise StoreError('an answer function does not call %s' % operation)
        return self.store.call(operation, dict(request, context=self.open()))

    def close(self):
        if self.context is not None:
            try:
                self.store.call('close_context', {'context': self.context})
            except StoreError:
                pass
            self.context = None


def refusal(reason, text, request):
    return {'status': 'refused', 'reason': reason, 'text': text, 'filter': request, 'parts': []}


def _where(request, collection=True):
    if request[FILTER_KEY] is None:
        return 'the collection %s' % request['collection']
    return '%s %s' % (FILTER_KEY, request[FILTER_KEY]) + (' in the collection %s' % request['collection'] if collection else '')


def answer(store, question, collection, branch, snapshot=None, layer=None, function=None):
    """Gives the answer to one question, as a dict. Raises StoreError if the store gives no usable result.

    `snapshot` is a snapshot reference, or None for the head. `layer` is (label, layer reference) or None.
    `function(read, request)` is the answer function of the host, or None for `respond`. The request has the keys
    `question`, `collection`, `branch` and `label`. A result of a host function must pass `check_result`."""
    request = {'question': question, 'collection': collection, FILTER_KEY: branch, 'label': layer[0] if layer else None}
    read = Read(store, collection, snapshot, layer)
    try:
        if function is None:
            result = respond(read, request)
        else:
            result = check_result(function(read, request))
            result['filter'] = {'collection': collection, FILTER_KEY: branch}
            if result['status'] == 'answered':
                result['head'] = read.root
        # The snapshot that the context opened, or None if the answer made no read.
        result['snapshot'] = read.root
        return result
    finally:
        read.close()


def respond(read, request):
    """The fixed rule: the default answer function."""
    where = {'collection': request['collection'], FILTER_KEY: request[FILTER_KEY]}
    keys = key_words(request['question'])
    if not keys:
        return refusal('no_match', 'The question has no word that can select content.', where)
    return _answer(read, keys, where)


def _text(value, limit):
    return isinstance(value, str) and 0 < len(value) <= limit


def _url(value):
    if not _text(value, MAX_TEXT):
        return False
    parts = urllib.parse.urlsplit(value)
    return parts.scheme in ('http', 'https') and bool(parts.hostname)


def check_result(result):
    """Check the result of a host answer function. Gives a copy with only the known keys, or raises ValueError.

    An answer has 1 to MAX_PARTS parts. Each part quotes `passage[span_start:span_end]` as `text`, and cites a
    title, an http or https locator and the reference of the content version. A refusal has a reason and a text.
    Both can have `reply_fields`: a JSON object of at most MAX_FIELDS bytes and MAX_DEPTH levels of objects and lists,
    with no key of REPLY_KEYS. The line adapter copies these fields into its reply."""
    if not isinstance(result, dict):
        raise ValueError('the result is not an object')
    fields = _fields(result.get('reply_fields'))
    if result.get('status') == 'refused':
        reason, text = result.get('reason'), result.get('text')
        if not _text(reason, MAX_REASON) or not _text(text, MAX_TEXT):
            raise ValueError('a refusal needs a reason and a text')
        return _with(fields, {'status': 'refused', 'reason': reason, 'text': text, 'parts': []})
    parts = result.get('parts')
    if result.get('status') != 'answered' or not isinstance(parts, list) or not 0 < len(parts) <= MAX_PARTS:
        raise ValueError('an answer needs the status answered and 1 to %d parts' % MAX_PARTS)
    checked = []
    for part in parts:
        if not isinstance(part, dict):
            raise ValueError('a part is not an object')
        passage, start, end = part.get('passage'), part.get('span_start'), part.get('span_end')
        if (not _text(part.get('text'), MAX_TEXT) or not _text(part.get('ref'), MAX_TEXT) or not _text(part.get('title'), MAX_TEXT)
                or not (part.get('logical_id') is None or _text(part.get('logical_id'), MAX_TEXT)) or not _url(part.get('locator'))
                or not _text(passage, MAX_PASSAGE) or type(start) is not int or type(end) is not int
                or not 0 <= start < end <= len(passage) or passage[start:end] != part['text']):
            raise ValueError('a part needs a text that is the span of its passage, a ref, a title and an http or https locator')
        checked.append({key: part.get(key) for key in ('text', 'ref', 'logical_id', 'title', 'locator', 'passage', 'span_start', 'span_end')})
    return _with(fields, {'status': 'answered', 'key_words': [], 'parts': checked})


def _depth(value):
    """The number of levels of lists and objects in a value. It stops after MAX_DEPTH + 1 levels."""
    level, values = 0, [value]
    while level <= MAX_DEPTH:
        values = [found for found in values if isinstance(found, (dict, list, tuple))]
        if not values:
            break
        level += 1
        values = [item for found in values for item in (found.values() if isinstance(found, dict) else found)]
    return level


def _with(fields, result):
    if fields is not None:
        result['reply_fields'] = fields
    return result


def _fields(fields):
    """The reply fields of a host result: None, or a JSON object with no key of REPLY_KEYS."""
    if fields is None:
        return None
    if not isinstance(fields, dict):
        raise ValueError('the reply fields are not an object')
    if _depth(fields) > MAX_DEPTH:
        raise ValueError('the reply fields have more than %d levels' % MAX_DEPTH)
    try:
        encoded = json.dumps(fields, allow_nan=False)
    except (TypeError, ValueError, RecursionError):
        raise ValueError('the reply fields are not JSON values') from None
    # A round trip must give the same value. A key that is not a string or a tuple value does not.
    if len(encoded.encode('utf-8')) > MAX_FIELDS or json.loads(encoded) != fields:
        raise ValueError('the reply fields are not JSON values of at most %d bytes' % MAX_FIELDS)
    used = sorted(REPLY_KEYS.intersection(fields))
    if used:
        raise ValueError('the reply fields cannot use the keys %s' % ', '.join(used))
    return json.loads(encoded)


def _answer(read, keys, request):
    deadline = time.monotonic() + MAX_SECONDS
    listing = {'kinds': ['artifact']}
    if request[FILTER_KEY] is not None:
        listing['filter'] = {'equals': {FILTER_KEY: request[FILTER_KEY]}}
    allowed = {item['ref'] for item in _ok(read, 'list_items', listing)}
    if not allowed:
        return refusal('no_match', 'The store has no content for %s.' % _where(request), request)
    # The locations of each key word, in the allowed artifacts: {ref: {key word: [(start, end), ...]}}.
    located = {}
    for key in keys:
        if time.monotonic() > deadline:
            break
        for item in _ok(read, 'search_text', {'query': key}):
            selector = item.get('selector') or {}
            if item.get('ref') in allowed and selector.get('selector_profile') == 'aavanam/bytes/v1':
                located.setdefault(item['ref'], {}).setdefault(key, []).append((selector['start'], selector['end']))
    parts = []
    # The store gives the items in ascending order of the reference (CRD-ORD-1). The parts keep that order.
    for ref in sorted(ref for ref, found in located.items() if len(found) == len(keys))[:MAX_READS]:
        if len(parts) >= MAX_PARTS or time.monotonic() > deadline:
            break
        [item] = _ok(read, 'read', {'ref': ref}) or [None]
        if item is None or not isinstance(item.get('data'), str):
            continue
        data = base64.b64decode(item['data'])
        descriptor = item.get('descriptor') or {}
        source = (descriptor.get('ext') or {}).get(SOURCE_NS) or {}
        if not isinstance(source.get('title'), str) or not isinstance(source.get('locator'), str):
            continue
        try:
            passage = data.decode('utf-8')
        except UnicodeDecodeError:
            continue
        for start, end in sentences(data):
            if len(parts) >= MAX_PARTS or time.monotonic() > deadline:
                break
            if all(any(start <= a and b <= end for a, b in located[ref][key]) for key in keys):
                span_start = len(data[:start].decode('utf-8'))
                span_end = len(data[:end].decode('utf-8'))
                parts.append({'text': passage[span_start:span_end], 'ref': ref, 'logical_id': descriptor.get('logical_id'),
                              'title': source['title'], 'locator': source['locator'], 'passage': passage,
                              'span_start': span_start, 'span_end': span_end})
    if not parts:
        return refusal('no_match', 'No content for %s has each key word: %s.' % (_where(request, False), ', '.join(keys)), request)
    return {'status': 'answered', 'filter': request, 'head': read.root, 'key_words': keys, 'parts': parts[:MAX_PARTS]}
