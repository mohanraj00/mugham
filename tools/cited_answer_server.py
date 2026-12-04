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
"""
import argparse
import itertools
import json
from pathlib import Path
import sys
import threading

ROOT = Path(__file__).resolve().parents[1]
# The answer rule and the stores are part of the example app.
sys.path.insert(0, str(ROOT / 'examples' / 'apps' / 'cited-answer'))

from thread_server import FileHandler, Server  # noqa: E402  the file server of the examples
import answer as rule  # noqa: E402
import store as stores  # noqa: E402

DEFAULT_PORT = 8772
MAX_BODY = 2048
COLLECTION = 'hours'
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
    where = 'the collection %s, %s %s' % (result['filter']['collection'], rule.FILTER_KEY, result['filter'][rule.FILTER_KEY])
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
                ('Branch', result['filter'][rule.FILTER_KEY]))]}))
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
        if self.path != '/api/ask':
            return self.send(404, b'', 'text/plain')
        # Only a page of this server can send a question. Behind a gateway that ends TLS, the page of a public host
        # name that --host gives has an https origin.
        origin = self.headers.get('Origin')
        host = self.headers.get('Host', '')
        allowed = {'http://' + host} | ({'https://' + host} if host in self.server.hosts else set())
        if origin is not None and origin not in allowed:
            return self.send(403, b'', 'text/plain')
        if self.headers.get('Content-Type', '').split(';')[0].strip() != 'application/json':
            return self.send(415, b'', 'text/plain')
        try:
            size = int(self.headers.get('Content-Length', ''))
        except ValueError:
            return self.send(411, b'', 'text/plain')
        if size < 0 or size > MAX_BODY:
            return self.send(413, b'', 'text/plain')
        try:
            request = json.loads(self.rfile.read(size))
        except (ValueError, UnicodeDecodeError):
            return self.send(400, b'', 'text/plain')
        question = request.get('question') if isinstance(request, dict) else None
        branch = request.get('branch') if isinstance(request, dict) else None
        if (not isinstance(question, str) or not question.strip() or len(question) > rule.MAX_QUESTION
                or branch not in self.server.branches or request.get('collection') != COLLECTION):
            return self.json(400, {'error': 'Give a question of 1 to %d characters and a branch of the list.' % rule.MAX_QUESTION})
        question = question.strip()
        with self.server.lock:
            number = next(self.server.numbers)
        try:
            result = rule.answer(self.server.store, question, COLLECTION, branch)
        except stores.StoreError as error:
            result = rule.refusal('store_error', 'The store gave no usable result: %s' % error,
                                  {'collection': COLLECTION, rule.FILTER_KEY: branch})
        events, excerpts = thread_events(number, question, result)
        self.json(200, {'status': result['status'], 'reason': result.get('reason'), 'head': result.get('head'),
                        'parts': [{key: part[key] for key in ('ref', 'logical_id', 'title', 'locator', 'text')} for part in result['parts']],
                        'events': events, 'excerpts': excerpts})


def make_server(port=0, read_url=None, bind='127.0.0.1', hosts=()):
    fixture = stores.read_fixture()
    server = Server((bind, port), Handler)
    server.hosts = frozenset(hosts)
    if read_url:
        server.store = stores.HttpStore(read_url)
        server.store.about()
        server.mode = 'aavanam-read/v1 at %s' % server.store.base
    else:
        server.store = stores.FixtureStore(fixture)
        server.mode = 'fixture'
    server.branches = fixture['branches']
    server.numbers = itertools.count(1)
    server.lock = threading.Lock()
    return server


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--port', type=int, help='the port, or 0 for a free port. The default is %d, or a free port if it is busy' % DEFAULT_PORT)
    parser.add_argument('--read-url', help='the origin of the read API of an aavanam backend. The default is the fixture')
    parser.add_argument('--bind', default='127.0.0.1', help='the address to listen on (default %(default)s)')
    parser.add_argument('--host', action='append', default=[], help='a public host name and port that the server accepts in the Host header, for example answers.example.test')
    args = parser.parse_args(argv)
    try:
        server = make_server(DEFAULT_PORT if args.port is None else args.port, args.read_url, args.bind, args.host)
    except stores.StoreError as error:
        print('The read API cannot be used: %s' % error, file=sys.stderr)
        return 1
    except OSError as error:
        if args.port is not None:
            print('The server cannot use port %d: %s. Choose a different port with the --port option.' % (args.port, error.strerror or error), file=sys.stderr)
            return 1
        server = make_server(0, args.read_url, args.bind, args.host)
    print('http://127.0.0.1:%d/examples/apps/cited-answer/' % server.server_address[1], flush=True)
    print('  store: %s' % server.mode, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == '__main__':
    sys.exit(main())
