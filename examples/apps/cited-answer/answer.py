"""The fixed answer rule of the cited answer example. It uses no model.

1. The words of the question, with the words of a fixed stop list removed, are the key words.
2. The service opens a read context on the head of the collection of the filter.
3. `list_items` with the filter `{"equals": {"branch": ...}}` gives the artifacts of the branch. The store applies the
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
"""
import base64
import time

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


def _ok(store, operation, request):
    result = store.call(operation, request)
    if result.get('status') not in ('ok', 'partial'):
        raise StoreError('%s gave the status %s' % (operation, result.get('status')))
    return [item for item in result.get('items', []) if isinstance(item, dict) and item.get('status') == 'ok']


def refusal(reason, text, request):
    return {'status': 'refused', 'reason': reason, 'text': text, 'filter': request, 'parts': []}


def answer(store, question, collection, branch):
    """Gives the answer to one question, as a dict. Raises StoreError if the store gives no usable result."""
    request = {'collection': collection, FILTER_KEY: branch}
    keys = key_words(question)
    if not keys:
        return refusal('no_match', 'The question has no word that can select content.', request)
    # One read context on the head of the collection, for each read of this answer.
    result = store.call('open_context', {'heads': [collection]})
    context = result.get('context')
    items = result.get('items') or [{}]
    if result.get('status') != 'ok' or not isinstance(context, str) or not isinstance(items[0].get('ref'), str):
        raise StoreError('open_context gave no context on the head of %s' % collection)
    try:
        return _answer(store, context, items[0]['ref'], keys, request)
    finally:
        try:
            store.call('close_context', {'context': context})
        except StoreError:
            pass


def _answer(store, context, head, keys, request):
    deadline = time.monotonic() + MAX_SECONDS
    allowed = {item['ref'] for item in _ok(store, 'list_items', {
        'context': context, 'kinds': ['artifact'], 'filter': {'equals': {FILTER_KEY: request[FILTER_KEY]}}})}
    if not allowed:
        return refusal('no_match', 'The store has no content for %s %s in the collection %s.'
                       % (FILTER_KEY, request[FILTER_KEY], request['collection']), request)
    # The locations of each key word, in the allowed artifacts: {ref: {key word: [(start, end), ...]}}.
    located = {}
    for key in keys:
        if time.monotonic() > deadline:
            break
        for item in _ok(store, 'search_text', {'context': context, 'query': key}):
            selector = item.get('selector') or {}
            if item.get('ref') in allowed and selector.get('selector_profile') == 'aavanam/bytes/v1':
                located.setdefault(item['ref'], {}).setdefault(key, []).append((selector['start'], selector['end']))
    parts = []
    # The store gives the items in ascending order of the reference (CRD-ORD-1). The parts keep that order.
    for ref in sorted(ref for ref, found in located.items() if len(found) == len(keys))[:MAX_READS]:
        if len(parts) >= MAX_PARTS or time.monotonic() > deadline:
            break
        [item] = _ok(store, 'read', {'context': context, 'ref': ref}) or [None]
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
        return refusal('no_match', 'No content for %s %s has each key word: %s.'
                       % (FILTER_KEY, request[FILTER_KEY], ', '.join(keys)), request)
    return {'status': 'answered', 'filter': request, 'head': head, 'key_words': keys, 'parts': parts[:MAX_PARTS]}
