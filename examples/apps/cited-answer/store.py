"""The store side of the cited answer example, with the Python standard library only.

The answer service reads content through the read API `aavanam-read/v1` of an aavanam store. This module has two
stores with the same interface, `call(operation, request)`, which gives the result envelope of the operation:

- `FixtureStore`: the default. It keeps the synthetic pages of fixture.json in memory and gives the operations
  that the answer service uses: `open_context` (one head or one snapshot root, and an optional layer),
  `list_items` (kinds and a filter with `equals`), `search_text`, `read` and `close_context`. It makes the
  descriptors and their references by the rules of the base profile, so a released store that has the same pages
  gives the same references. The layers of fixture.json follow the layer profile `aavanam/layer/v1`.
- `HttpStore`: an adapter for the read API of a released aavanam backend: POST /v1/op/<operation>.

`load` writes the pages of fixture.json to a store through its write operations, and `load_layers` writes its
layers. The seam test uses them.
"""
import base64
import hashlib
import http.client
import json
import socket
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

FIXTURE = Path(__file__).resolve().parent / 'fixture.json'
PROFILE = 'aavanam/base/v1'
API = 'aavanam-read/v1'
# The operations of the read API that the answer service calls (NET-SCP-1).
OPERATIONS = ('close_context', 'list_items', 'open_context', 'read', 'search_text')
# The extension namespace of the source of a page: its title and its locator (KND-OPQ-3).
SOURCE_NS = 'example.source'
# The largest response of the read API that the adapter reads.
MAX_RESPONSE = 1 << 20


class StoreError(RuntimeError):
    """The store gave no result that the answer service can use."""


def read_fixture(path=FIXTURE):
    fixture = json.loads(Path(path).read_text(encoding='utf-8'))
    if fixture.get('format') != 'mugham-cited-answer-fixture/v1':
        raise StoreError('the fixture format is not mugham-cited-answer-fixture/v1')
    return fixture


def canonical(descriptor):
    """The canonical form of a descriptor (IDN-CAN-1). The descriptors of this module have only strings, integers,
    objects and lists, with ASCII keys, so sorted keys and no white space give the JSON Canonicalization Scheme."""
    return json.dumps(descriptor, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode('utf-8')


def revision(descriptor):
    """The reference of a descriptor (IDN-CAN-2)."""
    return 'sha256:' + hashlib.sha256(canonical(descriptor)).hexdigest()


def payload(data, media_type):
    return {'digest': 'sha256:' + hashlib.sha256(data).hexdigest(), 'media_type': media_type, 'size': len(data)}


def _page_unit(add, fixture, page, empty):
    """Add the objects of one page: an artifact with a text payload, an overlay with the branch of the page as
    metadata, so that a filter of `list_items` can select it (DSC-FLT-2), and one knowledge unit. Gives the unit."""
    data = page['text'].encode('utf-8')
    artifact = add({'descriptor_profile': PROFILE, 'kind': 'artifact', 'artifact_type': fixture['artifact_type'],
                    'logical_id': page['logical_id'], 'payload': payload(data, fixture['media_type']),
                    'ext': {SOURCE_NS: {'title': page['title'], 'locator': page['locator']}}}, data)
    overlay = add({'descriptor_profile': PROFILE, 'kind': 'overlay', 'subject': artifact, 'origin': fixture['origin'],
                   'values': {'branch': page['branch']}})
    overlays = add({'descriptor_profile': PROFILE, 'kind': 'overlay-set', 'members': [overlay]})
    return add({'descriptor_profile': PROFILE, 'kind': 'knowledge-unit', 'logical_id': 'unit/' + page['logical_id'],
                'binding_set': empty, 'narratives': [artifact], 'overlay_sets': [overlays]})


def _writer():
    written = []

    def add(descriptor, data=None):
        ref = revision(descriptor)
        written.append({'ref': ref, 'descriptor': descriptor, 'data': data})
        return ref
    return written, add


def objects(fixture):
    """The descriptors of the fixture in the order of their writes, and the snapshot of the collection.

    Each page is an artifact with a text payload in one knowledge unit. A set of references is sorted (KND-SCH-5)."""
    written, add = _writer()
    empty = add({'descriptor_profile': PROFILE, 'kind': 'binding-set'})
    units = [_page_unit(add, fixture, page, empty) for page in fixture['pages']]
    data = b'Synthetic review: accepted.'
    receipt = add({'descriptor_profile': PROFILE, 'kind': 'receipt', 'producer': fixture['producer'],
                   'payload': payload(data, 'text/plain')}, data)
    snapshot = {'descriptor_profile': PROFILE, 'kind': 'snapshot', 'collection': fixture['collection'], 'units': sorted(units)}
    return written, snapshot, receipt


def layer_objects(fixture):
    """For each layer of the fixture: the descriptors of its pages in the order of their writes, and the layer
    (LYR-DEF-1). The base of each layer is the collection of the fixture, and its scope is the name of the layer. A
    page of a layer with the `logical_id` of a base page replaces the unit of that page in a layered read (LYR-PRE-1)."""
    found = []
    for layer in fixture.get('layers', []):
        written, add = _writer()
        empty = add({'descriptor_profile': PROFILE, 'kind': 'binding-set'})
        units = [_page_unit(add, fixture, page, empty) for page in layer['pages']]
        found.append((written, {'descriptor_profile': PROFILE, 'kind': 'layer', 'base': fixture['collection'],
                                'scope': layer['scope'], 'units': sorted(units)}))
    return found


# The word rule of a text search (CRD-TXT-3). A word byte is an ASCII letter, an ASCII digit or a byte of 128 or more.
def _word_byte(byte):
    return byte >= 128 or 48 <= byte <= 57 or 65 <= byte <= 90 or 97 <= byte <= 122


def words(data):
    """The words of the bytes: (start, end, folded form) for each word (CRD-TXT-3)."""
    found, start = [], None
    for index, byte in enumerate(data + b' '):
        if _word_byte(byte) and index < len(data):
            if start is None:
                start = index
        elif start is not None:
            found.append((start, index, data[start:index].lower()))
            start = None
    return found


def is_text(media_type):
    """The text media type rule of CRD-TXT-2."""
    value = media_type.split(';', 1)[0].strip(' ')
    value = ''.join(chr(ord(c) + 32) if 'A' <= c <= 'Z' else c for c in value)
    return value.startswith('text/') and len(value) > len('text/')


def envelope(operation, status, items, context=None):
    body = {'status': status, 'operation': operation, 'items': items}
    if context is not None:
        body['context'] = context
    return body


class FixtureStore:
    """A fixture of the read API with the synthetic pages of fixture.json, in memory. It gives the result
    envelopes of the operations that the answer service uses. A read context has the members of the published
    snapshot, or of a snapshot root, and of one layer of the fixture if the request names it (LYR-PRE-2)."""

    def __init__(self, fixture=None):
        fixture = fixture or read_fixture()
        written, snapshot, _receipt = objects(fixture)
        self.collection = fixture['collection']
        self.head = revision(snapshot)
        self.objects = {item['ref']: item for item in written}
        self.objects[self.head] = {'ref': self.head, 'descriptor': snapshot, 'data': None}
        for layer_written, layer in layer_objects(fixture):
            for item in layer_written:
                self.objects.setdefault(item['ref'], item)
            self.objects[revision(layer)] = {'ref': revision(layer), 'descriptor': layer, 'data': None}
        # The members of a context on the head: the snapshot and the closure of its units.
        self.members = {self.head} | self._closure(snapshot['units'])
        self.layers = any(item['descriptor']['kind'] == 'layer' for item in self.objects.values())
        # The open contexts: {identity: {'members': set, 'base': set, 'layered': bool}}.
        self.contexts = {}
        self.next = 1

    def _closure(self, units):
        members = set(units)
        for ref in units:
            unit = self.objects[ref]['descriptor']
            members.update([unit['binding_set'], *unit['narratives'], *unit['overlay_sets']])
            for overlays in unit['overlay_sets']:
                members.update(self.objects[overlays]['descriptor']['members'])
        return members

    def about(self):
        return {'api': API, 'api_minor': 1, 'profile': PROFILE, 'operations': sorted(OPERATIONS)}

    def call(self, operation, request):
        handler = getattr(self, '_' + operation, None) if operation in OPERATIONS else None
        if handler is None:
            return envelope(operation, 'unsupported', [])
        return handler(request)

    def _member(self, request):
        return self.contexts.get(request.get('context'))

    @staticmethod
    def _item(status, code, ref):
        return {'status': status, 'reasons': [{'code': code, 'refs': [ref]}]}

    def _open_context(self, request):
        """One head or one snapshot root, and an optional layer (CTX-OPN-1, LYR-OPN-1, LYR-OPN-2)."""
        roots, heads, layer = request.get('roots', []), request.get('heads', []), request.get('layer')
        allowed = {'roots', 'heads'} | ({'layer'} if self.layers else set())
        if (set(request) - allowed or not isinstance(roots, list) or not isinstance(heads, list)
                or len(roots) + len(heads) != 1 or heads not in ([], [self.collection])
                or ('layer' in request and not (isinstance(layer, dict) and set(layer) == {'ref', 'scope'}
                                                and isinstance(layer['ref'], str) and isinstance(layer['scope'], str) and layer['scope']))):
            return envelope('open_context', 'failed', [], None)
        root = roots[0] if roots else self.head
        descriptor = (self.objects.get(root) or {}).get('descriptor')
        if descriptor is None:
            items = [self._item('not_found', 'unknown_ref', root)]
        elif descriptor['kind'] != 'snapshot':
            items = [self._item('unsupported', 'unsupported_target_kind', root)]
        else:
            items = [{'status': 'ok', 'ref': root, 'removed': []}]
        base = {root} | self._closure(descriptor['units']) if items[0]['status'] == 'ok' else set()
        members = base
        if layer is not None:
            found = (self.objects.get(layer['ref']) or {}).get('descriptor')
            if found is None:
                items.append(self._item('not_found', 'unknown_ref', layer['ref']))
            elif found['kind'] != 'layer':
                items.append(self._item('unsupported', 'unsupported_target_kind', layer['ref']))
            elif found['scope'] != layer['scope']:
                items.append(self._item('incompatible', 'layer_scope_mismatch', layer['ref']))
            elif items[0]['status'] == 'ok' and descriptor['collection'] != found['base']:
                items.append(self._item('incompatible', 'layer_base_mismatch', layer['ref']))
            else:
                items.append({'status': 'ok', 'ref': layer['ref']})
                added = {(self.objects[ref]['descriptor']['kind'], self.objects[ref]['descriptor'].get('logical_id')) for ref in found['units']}
                kept = [ref for ref in descriptor['units']
                        if (self.objects[ref]['descriptor']['kind'], self.objects[ref]['descriptor'].get('logical_id')) not in added]
                members = {root, layer['ref']} | self._closure(kept) | self._closure(found['units'])
        statuses = [item['status'] for item in items if item['status'] != 'ok']
        if statuses:
            status = min(statuses, key=('failed', 'unsupported', 'incompatible', 'ambiguous', 'unresolved', 'not_found').index)
            return envelope('open_context', status, items, None)
        context = 'fixture-context-%d' % self.next
        self.next += 1
        self.contexts[context] = {'members': members, 'base': base, 'layered': layer is not None}
        return envelope('open_context', 'ok', items, context)

    def _close_context(self, request):
        self.contexts.pop(request.get('context'), None)
        return envelope('close_context', 'ok', [], request.get('context'))

    def _values(self, members, ref):
        """The declared metadata of a member: the values of each overlay in the context that has it as subject."""
        values = {}
        for member in members:
            descriptor = self.objects[member]['descriptor']
            if descriptor['kind'] == 'overlay' and descriptor['subject'] == ref:
                values.update(descriptor['values'])
        return values

    def _list_items(self, request):
        context = self._member(request)
        if context is None:
            return envelope('list_items', 'failed', [], request.get('context'))
        kinds = set(request.get('kinds') or [])
        equals = (request.get('filter') or {}).get('equals', {})
        items = []
        for ref in sorted(context['members']):
            descriptor = self.objects[ref]['descriptor']
            if kinds and descriptor['kind'] not in kinds:
                continue
            values = self._values(context['members'], ref)
            if any(key not in values for key in equals):
                items.append({'status': 'unresolved', 'reasons': [{'code': 'no_metadata', 'refs': [ref]}]})
            elif all(values[key] == value for key, value in equals.items()):
                items.append({'status': 'ok', 'ref': ref, 'kind': descriptor['kind'], 'logical_id': descriptor.get('logical_id')})
        status = 'ok' if all(item['status'] == 'ok' for item in items) else 'partial'
        return envelope('list_items', status, items, request['context'])

    def _search_text(self, request):
        context = self._member(request)
        query = [word for _start, _end, word in words(str(request.get('query', '')).encode('utf-8'))]
        if context is None or not query:
            return envelope('search_text', 'failed', [], request.get('context'))
        items = []
        # The snapshot of a match: the root, if the root closure has the object. Else no snapshot (CRD-TXT-6).
        root = [ref for ref in context['base'] if self.objects[ref]['descriptor']['kind'] == 'snapshot']
        for ref in sorted(context['members']):
            item = self.objects[ref]
            descriptor = item['descriptor']
            if descriptor['kind'] != 'artifact' or not is_text(descriptor['payload']['media_type']):
                continue
            found = words(item['data'])
            for index in range(len(found) - len(query) + 1):
                if [word for _s, _e, word in found[index:index + len(query)]] == query:
                    items.append({'status': 'ok', 'ref': ref, 'snapshots': root if ref in context['base'] else [], 'selector': {
                        'selector_profile': 'aavanam/bytes/v1', 'start': found[index][0], 'end': found[index + len(query) - 1][1]}})
        return envelope('search_text', 'ok', items, request['context'])

    def _read(self, request):
        context = self._member(request)
        if context is None:
            return envelope('read', 'failed', [], request.get('context'))
        ref = request.get('ref')
        if ref not in context['members']:
            # A layered context does not show that the store has the object (LYR-ISO-2).
            code = 'unknown_ref' if context['layered'] else 'not_in_context'
            return envelope('read', 'not_found', [self._item('not_found', code, ref)], request['context'])
        item = self.objects[ref]
        data = None if item['data'] is None else base64.b64encode(item['data']).decode('ascii')
        return envelope('read', 'ok', [{'status': 'ok', 'ref': ref, 'kind': item['descriptor']['kind'],
                                        'descriptor': item['descriptor'], 'selector': None, 'data': data, 'row': None}], request['context'])


class HttpStore:
    """An adapter for the read API `aavanam-read/v1` of an aavanam backend (document 22 of aavanam).

    The base URL is the origin of the read listener, for example http://127.0.0.1:8437. Each operation is a POST of
    one JSON object, and each result is the envelope of the operation with the HTTP status 200 (NET-TRN-3)."""

    def __init__(self, base_url, timeout=10):
        parsed = urllib.parse.urlsplit(base_url)
        if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.path not in ('', '/'):
            raise StoreError('the read API URL must be an http or https origin with no user part and no path')
        self.base = '%s://%s' % (parsed.scheme, parsed.netloc)
        self.timeout = timeout
        # The redirect handler of urllib would follow a redirect to a different host. The adapter follows none.
        self.opener = urllib.request.build_opener(_NoRedirect)

    def _json(self, request):
        try:
            with self.opener.open(request, timeout=self.timeout) as response:
                body = response.read(MAX_RESPONSE + 1)
                kind = response.headers.get('Content-Type', '').split(';')[0].strip()
        except OSError as error:
            # An HTTP error, for example a redirect that the adapter does not follow, holds the open response.
            if isinstance(error, urllib.error.HTTPError):
                error.close()
            raise StoreError('the read API gave no answer: %s' % error) from None
        if len(body) > MAX_RESPONSE or kind != 'application/json':
            raise StoreError('the read API gave a response that is too large or not JSON')
        try:
            return json.loads(body)
        except ValueError:
            raise StoreError('the read API gave a body that is not JSON') from None

    def about(self):
        about = self._json(urllib.request.Request(self.base + '/v1/about'))
        if not isinstance(about, dict) or about.get('api') != API:
            raise StoreError('the server is not %s' % API)
        missing = [name for name in OPERATIONS if name not in about.get('operations', [])]
        if missing:
            raise StoreError('the read API does not have: %s' % ', '.join(missing))
        return about

    def call(self, operation, request):
        if operation not in OPERATIONS:
            raise StoreError('the answer service does not call %s' % operation)
        body = json.dumps(request).encode('utf-8')
        result = self._json(urllib.request.Request(self.base + '/v1/op/' + operation, data=body, method='POST',
                                                   headers={'Content-Type': 'application/json'}))
        if not isinstance(result, dict) or not isinstance(result.get('status'), str) or not isinstance(result.get('items', []), list):
            raise StoreError('the read API gave an envelope of a different form')
        return result


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class _UnixConnection(http.client.HTTPConnection):
    def __init__(self, path, timeout):
        super().__init__('localhost', timeout=timeout)
        self.path = path

    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect(self.path)


def socket_call(path, timeout=30):
    """A call function for the write listener of aavanam-server, a Unix socket with the same HTTP paths."""
    def call(operation, request):
        connection = _UnixConnection(path, timeout)
        try:
            connection.request('POST', '/v1/op/' + operation, json.dumps(request), {'Content-Type': 'application/json'})
            response = connection.getresponse()
            body = response.read(MAX_RESPONSE + 1)
        finally:
            connection.close()
        if response.status != 200:
            raise StoreError('%s gave the HTTP status %d' % (operation, response.status))
        return json.loads(body)
    return call


def load(call, fixture=None):
    """Write the pages of the fixture to a store and publish the snapshot as the head of the collection.

    `call(operation, request)` sends one write operation. The store must declare the collection with the section
    `serving` and the policy of the fixture, with a validator that accepts the receipt. Gives the head reference."""
    fixture = fixture or read_fixture()
    written, snapshot, receipt = objects(fixture)
    ok = _ok(call)
    _put(ok, written)
    request = {key: value for key, value in snapshot.items() if key not in ('descriptor_profile', 'kind')}
    [made] = ok('create_snapshot', request)
    if made.get('ref') != revision(snapshot):
        raise StoreError('the store gave the snapshot %s, not %s' % (made.get('ref'), revision(snapshot)))
    [candidate] = ok('create_candidate', {'snapshot': made['ref'], 'policy': fixture['policy'], 'expected_head': None})
    [published] = ok('publish', {'candidate': candidate['candidate'], 'receipt': receipt})
    return published['head']


def _ok(call):
    def ok(operation, request):
        result = call(operation, request)
        if result.get('status') != 'ok':
            raise StoreError('%s is not ok: %s' % (operation, json.dumps(result)[:400]))
        return result['items']
    return ok


def _put(ok, written):
    """Write each object with `put`, in order, and check its reference."""
    for item in written:
        payloads = {}
        if item['data'] is not None:
            payloads[item['descriptor']['payload']['digest']] = base64.b64encode(item['data']).decode('ascii')
        [put] = ok('put', {'descriptors': [canonical(item['descriptor']).decode('utf-8')], 'payloads': payloads})
        if put.get('ref') != item['ref']:
            raise StoreError('the store gave the reference %s for %s' % (put.get('ref'), item['ref']))


def load_layers(call, fixture=None):
    """Write each layer of the fixture to a store, after its members (LYR-DEF-3). The store must declare the profile
    `aavanam/layer/v1`. A layer has no head, so the application keeps its reference. Gives {scope: layer reference}."""
    ok = _ok(call)
    found = {}
    for written, layer in layer_objects(fixture or read_fixture()):
        _put(ok, written + [{'ref': revision(layer), 'descriptor': layer, 'data': None}])
        found[layer['scope']] = revision(layer)
    return found
