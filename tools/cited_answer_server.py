#!/usr/bin/env python3
"""The answer service of the cited answer example, with the Python standard library only.

Run it from the root of a checkout:

    python3 -B tools/cited_answer_server.py

Then open the URL that the server gives on its first line. In the default mode, the service reads the synthetic pages
of examples/apps/cited-answer/fixture.json through a fixture of the read API. With --read-url, it reads the read API `aavanam-read/v1` of an
aavanam backend, for example http://127.0.0.1:8437.

POST /api/ask takes one question and the filter of the page, and it gives the events of the thread: the question,
then the answer or a refusal. The service makes the answer by the fixed rule of examples/apps/cited-answer/answer.py. Each part of the answer is
a citation component with the source, the locator and the reference of the content version. The response also gives
one excerpt event for each part. The page shows an excerpt in the thread after a press on its citation.

Other GET paths give the files of src/, catalog/ and examples/ only. By default the server listens on 127.0.0.1 only.
For a deploy, --bind gives a different address, and each --host gives a public host name that the server accepts in
the Host header, in addition to 127.0.0.1 and localhost with the port.

The host options --snapshot, --answer, --route, --layer and --layer-header are off by default (#310).
examples/apps/cited-answer/host.py describes them.
"""
import argparse
import itertools
import json
from pathlib import Path
import sys
import threading
import traceback

ROOT = Path(__file__).resolve().parents[1]
# The answer rule and the stores are part of the example app.
sys.path.insert(0, str(ROOT / 'examples' / 'apps' / 'cited-answer'))

from thread_server import FileHandler, Server  # noqa: E402  the file server of the examples
import catalog as catalogs  # noqa: E402
import answer as rule  # noqa: E402
import host as hosting  # noqa: E402
import store as stores  # noqa: E402

DEFAULT_PORT = 8772
MAX_BODY = 2048
COLLECTION = 'hours'
SCOPE_ERROR = 'The request has no configured label in its scope header.'
# body() gives this value after an error response. JSON null is a body, so None cannot be the sign.
FAILED = object()
VISITOR = {'type': 'human', 'id': 'u-visitor', 'name': 'Visitor'}
SERVICE = {'type': 'system', 'id': 'answer-service', 'name': 'Answer service'}


def text(message_id, actor, words):
    meta = {'mugham': {'actor': actor}}
    return [{'type': 'TEXT_MESSAGE_START', 'messageId': message_id, 'role': 'user' if actor['type'] == 'human' else 'assistant', 'metadata': meta},
            {'type': 'TEXT_MESSAGE_CONTENT', 'messageId': message_id, 'delta': words},
            {'type': 'TEXT_MESSAGE_END', 'messageId': message_id}]


def snapshot(message_id, actor, component, data, **slots):
    fill = {'component': component, 'version': '1.0.0', 'data': data, 'slots': {'authorship': actor, **slots}}
    return {'type': 'ACTIVITY_SNAPSHOT', 'messageId': message_id, 'activityType': 'mugham.fill',
            'metadata': {'mugham': {'actor': actor}}, 'content': {'format': 2, 'fill': fill}}


def version(ref):
    """A short form of a reference for a source name. The full reference is in the response."""
    return ref[:len('sha256:') + 12]


def thread_events(number, question, result):
    """The events of one question and its answer or refusal, and one excerpt event for each part of the answer."""
    base = 'q%d' % number
    events = text(base + '-question', VISITOR, question)
    excerpts = []
    # A line request with no branch reads each branch.
    branch = result['filter'][rule.FILTER_KEY]
    branch = '%s %s' % (rule.FILTER_KEY, branch) if branch else 'each branch'
    where = 'the collection %s, %s' % (result['filter']['collection'], branch)
    if result['status'] == 'answered':
        count = len(result['parts'])
        events += text(base + '-answer', SERVICE, 'The answer has %d %s from %s. Each part quotes its source. '
                       'Press Open source on a part to see its excerpt first.' % (count, 'part' if count == 1 else 'parts', where))
        for index, part in enumerate(result['parts'], 1):
            citation = {'source': '%d. %s, version %s' % (index, part['title'], version(part['ref'])), 'locator': part['locator']}
            events.append(snapshot('%s-part%d' % (base, index), SERVICE, 'citation', {'quote': part['text']}, citation=citation))
            excerpts.append(snapshot('%s-excerpt%d' % (base, index), SERVICE, 'excerpt', {
                'passage': part['passage'], 'span_start': part['span_start'], 'span_end': part['span_end']}, citation=citation))
    else:
        events.append(snapshot(base + '-refusal', SERVICE, 'card', {
            'title': 'No answer', 'status': 'Refused', 'summary': result['text'],
            'facts': [{'component': 'fact', 'version': '1.0.0', 'data': {'label': label, 'value': value}} for label, value in (
                ('Reason', result['reason']), ('Collection', result['filter']['collection']),
                ('Branch', result['filter'][rule.FILTER_KEY] or 'each branch'))]}))
    return events, excerpts


class Handler(FileHandler):
    server_version = 'mugham-cited-answer-example'
    mount = '/api/cited-answer'

    def host_ok(self):
        return super().host_ok() or self.headers.get('Host') in self.server.hosts

    def json(self, status, body):
        self.send(status, json.dumps(body).encode(), 'application/json')

    def do_GET(self):
        if not self.host_ok():
            return self.send(403, b'', 'text/plain')
        path = self.path.split('?', 1)[0]
        if path == '/api/branches':
            return self.json(200, {'collection': COLLECTION, 'branches': self.server.branches, 'mode': self.server.mode})
        if path == '/':
            self.send_response(302)
            self.send_header('Location', '/examples/apps/cited-answer/')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return None
        return super().do_GET()

    def do_POST(self):
        if not self.host_ok():
            return self.send(403, b'', 'text/plain')
        if self.path == '/api/ask':
            return self.page()
        if self.server.route is not None and self.path == self.server.route:
            return self.line()
        return self.send(404, b'', 'text/plain')

    def body(self):
        """The JSON body of a POST request, or FAILED after an error response. Each route has these checks."""
        # Only a page of this server can send a question. Behind a gateway that ends TLS, the page of a public host
        # name that --host gives has an https origin.
        origin = self.headers.get('Origin')
        host = self.headers.get('Host', '')
        allowed = {'http://' + host} | ({'https://' + host} if host in self.server.hosts else set())
        if origin is not None and origin not in allowed:
            return self.fail(403)
        if self.headers.get('Content-Type', '').split(';')[0].strip() != 'application/json':
            return self.fail(415)
        try:
            size = int(self.headers.get('Content-Length', ''))
        except ValueError:
            return self.fail(411)
        if size < 0 or size > MAX_BODY:
            return self.fail(413)
        try:
            return json.loads(self.rfile.read(size))
        except (ValueError, UnicodeDecodeError):
            return self.fail(400)

    def fail(self, status):
        """Send an error response with no body, and give FAILED."""
        self.send(status, b'', 'text/plain')
        return FAILED

    def answer(self, question, branch, label):
        """The result of one question. A store error or an error of the host answer function is a refusal."""
        layer = (label, self.server.layers[label]) if label is not None else None
        where = {'collection': COLLECTION, rule.FILTER_KEY: branch}
        try:
            result = rule.answer(self.server.store, question, COLLECTION, branch, self.server.snapshot, layer, self.server.function)
            if self.server.function is not None:
                # The page shows each part in a fill. A part that a component contract refuses is an error of the function.
                events, excerpts = thread_events(0, question, result)
                errors = [error for event in events + excerpts if event['type'] == 'ACTIVITY_SNAPSHOT'
                          for error in catalogs.fill_errors(event['content']['fill'], self.server.catalog)]
                if errors:
                    raise ValueError('the result gives fills that the catalog refuses: %s' % '; '.join(errors))
            return result
        except stores.StoreError as error:
            return rule.refusal('store_error', 'The store gave no usable result: %s' % error, where)
        except Exception:  # noqa: BLE001  the code of the host can raise each error
            if self.server.function is None:
                raise
            # The log has the details. The reply does not show them.
            traceback.print_exc(file=sys.stderr)
            return rule.refusal('answer_error', 'The answer function gave no usable result.', where)

    def header_label(self):
        """The label of --layer-header: the one value of that header, if it is a configured label. Else None."""
        values = self.headers.get_all(self.server.layer_header) or []
        # A proxy can append a second value. The server does not choose one of them.
        if len(values) != 1 or values[0] not in self.server.layers:
            return None
        return values[0]

    def page(self):
        request = self.body()
        if request is FAILED:
            return None
        question = request.get('question') if isinstance(request, dict) else None
        branch = request.get('branch') if isinstance(request, dict) else None
        label = request.get('label') if isinstance(request, dict) else None
        if (not isinstance(question, str) or not question.strip() or len(question) > rule.MAX_QUESTION
                or branch not in self.server.branches or request.get('collection') != COLLECTION):
            return self.json(400, {'error': 'Give a question of 1 to %d characters and a branch of the list.' % rule.MAX_QUESTION})
        if self.server.layer_header:
            if 'label' in request:
                return self.json(400, {'error': 'The label comes from a request header, not from the body.'})
            label = self.header_label()
            if label is None:
                return self.json(403, {'error': SCOPE_ERROR, 'reason': hosting.UNKNOWN_SCOPE})
        elif label is not None and not isinstance(label, str):
            return self.json(400, {'error': 'The label must be a string.'})
        elif label is not None and label not in self.server.layers:
            return self.json(400, {'error': 'The label is not configured.'})
        question = question.strip()
        with self.server.lock:
            number = next(self.server.numbers)
        result = self.answer(question, branch, label)
        events, excerpts = thread_events(number, question, result)
        self.json(200, {'status': result['status'], 'reason': result.get('reason'), 'head': result.get('head'),
                        'parts': [{key: part[key] for key in ('ref', 'logical_id', 'title', 'locator', 'text')} for part in result['parts']],
                        'events': events, 'excerpts': excerpts})

    def line(self):
        """The line adapter: one JSON request with an id, and one JSON reply with the same id."""
        request = self.body()
        if request is FAILED:
            return None
        try:
            id, question, branch, label = hosting.line_request(request, self.server.branches, rule.MAX_QUESTION,
                                                               body_label=not self.server.layer_header)
            if label is not None and label not in self.server.layers:
                raise hosting.LineError('the label is not configured', id)
        except hosting.LineError as error:
            return self.json(400, {'v': 1, 'id': error.id, 'error': str(error)})
        if self.server.layer_header:
            label = self.header_label()
            if label is None:
                return self.json(403, {'v': 1, 'id': id, 'error': SCOPE_ERROR, 'reason': hosting.UNKNOWN_SCOPE})
        result = self.answer(question, branch, label)
        return self.json(200, hosting.line_reply(id, result, version, self.server.snapshot))


def check_views(store, snapshot, layers):
    """Open and close each read context that the options name, so that a bad snapshot or layer stops the start."""
    for layer in [None, *sorted(layers.items())] if snapshot or layers else []:
        read = rule.Read(store, COLLECTION, snapshot, layer)
        try:
            read.open()
        finally:
            read.close()


def make_server(port=0, read_url=None, bind='127.0.0.1', hosts=(), snapshot=None, function=None, route=None, layers=None,
                layer_header=None):
    """The service. `snapshot`, `function`, `route`, `layers` and `layer_header` are the host options, all off by
    default. `layer_header` needs `layers`."""
    fixture = stores.read_fixture()
    layers = dict(layers or {})
    if layer_header is not None:
        hosting.check_header(layer_header)
        if not layers:
            raise ValueError('--layer-header needs --layer')
    if read_url:
        store = stores.HttpStore(read_url)
        store.about()
        mode = 'aavanam-read/v1 at %s' % store.base
    else:
        store = stores.FixtureStore(fixture)
        mode = 'fixture'
    check_views(store, snapshot, layers)
    server = Server((bind, port), Handler)
    server.hosts = frozenset(hosts)
    server.store, server.mode = store, mode
    server.snapshot, server.function, server.route, server.layers = snapshot, function, route, layers
    server.layer_header = layer_header
    server.catalog = catalogs.load_catalog(ROOT / 'catalog')[0]
    server.branches = fixture['branches']
    server.numbers = itertools.count(1)
    server.lock = threading.Lock()
    return server


def options(server):
    """The host options of a server, for its start lines."""
    found = []
    if server.snapshot:
        found.append('  snapshot: %s' % server.snapshot)
    if server.function is not None:
        found.append('  answer: %s.%s' % (server.function.__module__, server.function.__qualname__))
    if server.route:
        found.append('  route: %s' % server.route)
    found += ['  layer: %s=%s' % item for item in sorted(server.layers.items())]
    if server.layer_header:
        found.append('  layer header: %s' % server.layer_header)
    return found


def value(check):
    """An argparse type from a check of host.py."""
    def parse(text):
        try:
            return check(text)
        except ValueError as error:
            raise argparse.ArgumentTypeError(str(error)) from None
    return parse


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--port', type=int, help='the port, or 0 for a free port. The default is %d, or a free port if it is busy' % DEFAULT_PORT)
    parser.add_argument('--read-url', help='the origin of the read API of an aavanam backend. The default is the fixture')
    parser.add_argument('--bind', default='127.0.0.1', help='the address to listen on (default %(default)s)')
    parser.add_argument('--host', action='append', default=[], help='a public host name and port that the server accepts in the Host header, for example answers.example.test')
    parser.add_argument('--snapshot', type=value(hosting.reference), help='a snapshot reference. Each read opens on it, and the server does not read the head')
    parser.add_argument('--answer', help='the answer function of the host as MODULE:FUNCTION. The module must be on PYTHONPATH')
    parser.add_argument('--route', type=value(hosting.check_route), help='a POST path with the line adapter, for example /v1/answer')
    parser.add_argument('--layer', action='append', default=[], help='LABEL=LAYER: the layer reference for a label of a request. The option can occur more than one time')
    parser.add_argument('--layer-header', type=value(hosting.check_header),
                        help='the request header that gives the label, for example X-Scope. A label in the body is then an error. Needs --layer')
    args = parser.parse_args(argv)
    try:
        layers = hosting.parse_layers(args.layer)
        if args.layer_header and not layers:
            raise ValueError('--layer-header needs --layer')
        function = hosting.load_function(args.answer) if args.answer else None
    except ValueError as error:
        parser.error(str(error))
    host = {'snapshot': args.snapshot, 'function': function, 'route': args.route, 'layers': layers, 'layer_header': args.layer_header}
    try:
        server = make_server(DEFAULT_PORT if args.port is None else args.port, args.read_url, args.bind, args.host, **host)
    except stores.StoreError as error:
        print('The read API cannot be used: %s' % error, file=sys.stderr)
        return 1
    except OSError as error:
        if args.port is not None:
            print('The server cannot use port %d: %s. Choose a different port with the --port option.' % (args.port, error.strerror or error), file=sys.stderr)
            return 1
        server = make_server(0, args.read_url, args.bind, args.host, **host)
    print('http://127.0.0.1:%d/examples/apps/cited-answer/' % server.server_address[1], flush=True)
    print('  store: %s' % server.mode, flush=True)
    for line in options(server):
        print(line, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == '__main__':
    sys.exit(main())
