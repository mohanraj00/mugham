"""The seam test of the cited answer example against a released aavanam backend.

The test runs only if MUGHAM_SEAM_READ_URL and MUGHAM_SEAM_WRITE_SOCKET name a running aavanam-server. The CI job
`store-seam` starts the published image of aavanam-server 1.0.0, pinned by its digest, with PostgreSQL. The test
loads examples/apps/cited-answer/fixture.json through the write socket, then reads the same synthetic content
through the read API `aavanam-read/v1`. The backend must give the same head, the same items and the same answers as
the fixture API of the example.

The host options (#310) have seam cases too. A snapshot that is not the head gives the answers of its own pages, and
no read goes to the head. The layer cases run only if MUGHAM_SEAM_LAYER is set, because the backend must declare the
profile `aavanam/layer/v1` (the option `--profile aavanam/layer/v1` of aavanam-server). The layered answers must be the
same as the answers of the fixture API with the same layer. The CI job `store-seam` sets MUGHAM_SEAM_LAYER and starts
the backend with the profile. A backend that does not declare the profile then fails the layer cases."""
import http.client
import json
import os
from pathlib import Path
import sys
import threading
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
sys.path.insert(0, str(ROOT / 'examples' / 'apps' / 'cited-answer'))
import answer as rule  # noqa: E402
import cited_answer_server  # noqa: E402
import load_store  # noqa: E402
import store as stores  # noqa: E402

READ_URL = os.environ.get('MUGHAM_SEAM_READ_URL')
WRITE_SOCKET = os.environ.get('MUGHAM_SEAM_WRITE_SOCKET')
VALIDATOR_PORT = int(os.environ.get('MUGHAM_SEAM_VALIDATOR_PORT', load_store.VALIDATOR_PORT))
LAYER = os.environ.get('MUGHAM_SEAM_LAYER')
NORTH = 'Is the north branch open on Sunday?'
WEST = 'When does the west branch open on Saturday?'


class RequiredTest(unittest.TestCase):
    def test_the_backend_is_set_when_the_job_needs_it(self):
        # The CI job sets MUGHAM_SEAM_REQUIRED, so that a missing backend fails and does not skip.
        if os.environ.get('MUGHAM_SEAM_REQUIRED'):
            self.assertTrue(READ_URL and WRITE_SOCKET, 'set MUGHAM_SEAM_READ_URL and MUGHAM_SEAM_WRITE_SOCKET')


@unittest.skipUnless(READ_URL and WRITE_SOCKET, 'no aavanam backend: set MUGHAM_SEAM_READ_URL and MUGHAM_SEAM_WRITE_SOCKET')
class SeamTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.read = stores.HttpStore(READ_URL)
        cls.about = cls.read.about()
        cls.fixture = stores.FixtureStore()
        cls.head = load_store.publish(WRITE_SOCKET, cls.read, VALIDATOR_PORT)

    def test_the_backend_publishes_the_same_head(self):
        self.assertEqual(self.about['api'], 'aavanam-read/v1')
        self.assertEqual(self.head, self.fixture.head)
        self.assertEqual(load_store.head_of(self.read, 'hours'), self.fixture.head)

    def test_the_backend_gives_the_same_items(self):
        stores_ = (self.read, self.fixture)
        contexts = [store.call('open_context', {'heads': ['hours']})['context'] for store in stores_]
        try:
            def items(operation, request):
                found = []
                for store, context in zip(stores_, contexts):
                    result = store.call(operation, dict(request, context=context))
                    self.assertEqual(result['status'], 'ok', operation)
                    found.append([{key: item.get(key) for key in ('status', 'ref', 'selector', 'descriptor', 'data')} for item in result['items']])
                self.assertEqual(found[0], found[1], operation)
                return found[1]
            for branch in ('east', 'north', 'west'):
                items('list_items', {'kinds': ['artifact'], 'filter': {'equals': {'branch': branch}}})
            for word in ('saturday', 'open', 'december'):
                items('search_text', {'query': word})
            for item in items('list_items', {'kinds': ['artifact']}):
                items('read', {'ref': item['ref']})
        finally:
            for store, context in zip(stores_, contexts):
                store.call('close_context', {'context': context})

    def test_the_backend_gives_the_same_answers(self):
        self.assertEqual(load_store.compare(self.read), [])
        result = rule.answer(self.read, load_store.QUESTIONS[0][0], 'hours', 'east')
        self.assertEqual((result['status'], len(result['parts'])), ('answered', 2))

    def test_a_pinned_snapshot_is_read_and_the_head_is_not(self):
        # A second snapshot of the collection has only the north page. The store does not publish it, so the head
        # stays the snapshot of the fixture.
        written, snapshot, _receipt = stores.objects(stores.read_fixture())
        north = [ref for ref in snapshot['units'] if any(
            item['ref'] == ref and item['descriptor']['logical_id'] == 'unit/hours/north/week' for item in written)]
        made = stores.socket_call(WRITE_SOCKET)('create_snapshot', {'collection': 'hours', 'units': north})
        self.assertEqual(made['status'], 'ok', made)
        pinned = made['items'][0]['ref']
        self.assertEqual(pinned, stores.revision(dict(snapshot, units=north)))
        self.assertEqual(load_store.head_of(self.read, 'hours'), self.fixture.head)
        result = rule.answer(self.read, NORTH, 'hours', 'north', snapshot=pinned)
        self.assertEqual((result['status'], result['head'], len(result['parts'])), ('answered', pinned, 1))
        # The head has the east pages, but the pinned snapshot does not.
        self.assertEqual(rule.answer(self.read, load_store.QUESTIONS[0][0], 'hours', 'east', snapshot=pinned)['reason'], 'no_match')
        self.assertEqual(rule.answer(self.read, NORTH, 'hours', 'north', snapshot=self.fixture.head),
                         rule.answer(self.fixture, NORTH, 'hours', 'north', snapshot=self.fixture.head))
        with self.assertRaises(stores.StoreError):
            rule.answer(self.read, NORTH, 'hours', 'north', snapshot='sha256:' + '0' * 64)


@unittest.skipUnless(READ_URL and WRITE_SOCKET and LAYER, 'no layer seam: set MUGHAM_SEAM_LAYER with a backend that declares aavanam/layer/v1')
class LayerSeamTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.read = stores.HttpStore(READ_URL)
        cls.fixture = stores.FixtureStore()
        load_store.publish(WRITE_SOCKET, cls.read, VALIDATOR_PORT)
        # A backend that does not declare the profile refuses the layer. That is a failure, not a skip.
        try:
            cls.layers = stores.load_layers(stores.socket_call(WRITE_SOCKET))
        except stores.StoreError as error:
            raise AssertionError('the backend refused the layer: start it with --profile aavanam/layer/v1 (%s)' % error) from None

    def test_the_backend_gives_the_same_layered_answers(self):
        layer = ('members', self.layers['members'])
        for question, branch in (*load_store.QUESTIONS, (WEST, 'west'), (WEST, None)):
            self.assertEqual(rule.answer(self.read, question, 'hours', branch, layer=layer),
                             rule.answer(self.fixture, question, 'hours', branch, layer=layer), question)
        result = rule.answer(self.read, WEST, 'hours', 'west', layer=layer)
        self.assertEqual((result['status'], len(result['parts'])), ('answered', 1))
        self.assertEqual(rule.answer(self.read, WEST, 'hours', 'west')['reason'], 'no_match')

    def test_the_layer_header_selects_the_layer(self):
        # The service reads the backend. The label comes from the header of --layer-header.
        replies = []
        for read_url in (READ_URL, None):
            server = cited_answer_server.make_server(0, read_url, route='/v1/answer', layers={'members': self.layers['members']},
                                                     layer_header='X-Scope')
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                connection = http.client.HTTPConnection('127.0.0.1', server.server_address[1], timeout=30)
                connection.request('POST', '/v1/answer', json.dumps({'v': 1, 'id': 'q1', 'message': WEST}),
                                   {'Content-Type': 'application/json', 'X-Scope': 'members'})
                response = connection.getresponse()
                replies.append((response.status, json.loads(response.read())))
                connection.close()
            finally:
                server.shutdown()
                server.server_close()
        self.assertEqual(replies[0], replies[1])
        self.assertIn('west branch is open from 09:00 to 12:00. [1]', replies[0][1]['reply'])

    def test_the_backend_checks_the_scope_of_the_layer(self):
        for store in (self.read, self.fixture):
            result = store.call('open_context', {'heads': ['hours'], 'layer': {'ref': self.layers['members'], 'scope': 'guests'}})
            self.assertEqual((result['status'], result['items'][1]['reasons'][0]['code']), ('incompatible', 'layer_scope_mismatch'))


if __name__ == '__main__':
    unittest.main()
