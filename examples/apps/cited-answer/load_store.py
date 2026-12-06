#!/usr/bin/env python3
"""Load the synthetic pages of fixture.json into an aavanam backend, then compare its answers with the fixture.

Start aavanam-server first, with the write socket, the read listener, the collection `hours` in the section
`serving`, and the policy `example/accept` at the validator of this script (see README.md):

    python3 -B examples/apps/cited-answer/load_store.py --write-socket /path/to/write.sock --read-url http://127.0.0.1:8437

The script starts the validator on 127.0.0.1 (port 8771 by default). The validator accepts only the synthetic
receipt of the fixture, for the policy of the fixture. The script writes each object, checks that the store gives
the same reference as the canonical form, and publishes the snapshot as the head. If the head is already
published, it writes nothing. Then it asks each sample question through the read API and through the fixture,
and it gives 1 if an answer is different.

With --layers, the script also writes each layer of fixture.json and prints its reference, for the option --layer of
the answer service. The backend must then declare the profile `aavanam/layer/v1`.
"""
import argparse
import http.server
import json
from pathlib import Path
import sys
import threading

sys.path.insert(0, str(Path(__file__).resolve().parent))
import answer as rule  # noqa: E402
import store as stores  # noqa: E402

VALIDATOR_PORT = 8771
MAX_ANSWER = 1 << 12
# The sample questions of the comparison: two answers and two refusals.
QUESTIONS = (
    ('When does the east branch open on Saturday?', 'east'),
    ('Is the north branch open on Sunday?', 'north'),
    ('When does the west branch open on Saturday?', 'west'),
    ('Is the east branch open on Sunday?', 'east'),
)


def validator(policy, receipt, port=VALIDATOR_PORT):
    """Start the validator of the policy. It accepts a publish request only with the receipt of the fixture."""
    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            try:
                size = int(self.headers.get('Content-Length', ''))
                request = json.loads(self.rfile.read(size)) if 0 <= size <= MAX_ANSWER else None
            except ValueError:
                request = None
            accepted = isinstance(request, dict) and request.get('policy') == policy and request.get('receipt') == receipt
            body = json.dumps({'accepted': accepted}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def head_of(read, collection):
    """The head reference of the collection in the read API, or None if the collection has no head."""
    result = read.call('open_context', {'heads': [collection]})
    if result.get('status') != 'ok':
        return None
    read.call('close_context', {'context': result['context']})
    return result['items'][0]['ref']


def publish(write_socket, read=None, port=VALIDATOR_PORT, fixture=None):
    """Publish the fixture snapshot, if the read API does not already give it as the head. Gives the head."""
    fixture = fixture or stores.read_fixture()
    _written, snapshot, receipt = stores.objects(fixture)
    if read is not None and head_of(read, fixture['collection']) == stores.revision(snapshot):
        return stores.revision(snapshot)
    server = validator(fixture['policy'], receipt, port)
    try:
        return stores.load(stores.socket_call(write_socket), fixture)
    finally:
        server.shutdown()
        server.server_close()


def compare(read, fixture=None):
    """The sample questions whose answer through the read API is different from the answer of the fixture."""
    fixture = stores.FixtureStore(fixture)
    return [question for question, branch in QUESTIONS
            if rule.answer(read, question, fixture.collection, branch) != rule.answer(fixture, question, fixture.collection, branch)]


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--write-socket', required=True, help='the path of the write socket of aavanam-server')
    parser.add_argument('--read-url', default='http://127.0.0.1:8437', help='the origin of the read API (default %(default)s)')
    parser.add_argument('--validator-port', type=int, default=VALIDATOR_PORT, help='the port of the validator (default %(default)s)')
    parser.add_argument('--layers', action='store_true', help='also write each layer of the fixture and print its reference')
    args = parser.parse_args(argv)
    try:
        read = stores.HttpStore(args.read_url)
        read.about()
        head = publish(args.write_socket, read, args.validator_port)
        print('head: %s' % head)
        if args.layers:
            for label, ref in sorted(stores.load_layers(stores.socket_call(args.write_socket)).items()):
                print('layer: %s=%s' % (label, ref))
        different = compare(read)
    except (stores.StoreError, OSError) as error:
        print('The load stopped: %s' % error, file=sys.stderr)
        return 1
    for question in different:
        print('different answer: %s' % question, file=sys.stderr)
    print('%d of %d answers are the same as the fixture' % (len(QUESTIONS) - len(different), len(QUESTIONS)))
    return 1 if different else 0


if __name__ == '__main__':
    sys.exit(main())
