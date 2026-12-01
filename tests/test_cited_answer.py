"""Tests of the cited answer example: the store objects of the fixture, the fixed answer rule, the read API adapter and
the answer service tools/cited_answer_server.py. Each expected result comes from issue #251: an answer comes only from
the content of the filter, each part has a citation, and a question with no match gives a refusal."""
import base64
import hashlib
import http.client
import http.server
import json
from pathlib import Path
import sys
import threading
import unittest
import unittest.mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
sys.path.insert(0, str(ROOT / 'examples' / 'apps' / 'cited-answer'))
import answer as rule  # noqa: E402
import cited_answer_server  # noqa: E402
import store as stores  # noqa: E402

# The head of the collection after a load of fixture.json into aavanam-server 1.0.0. A change of the fixture or of the
# objects changes it. The seam test (tests/test_cited_answer_seam.py) checks it against the backend.
HEAD = 'sha256:543b78d0a466741e52ff1287014ea6940072b4306d353075f6257f3f237bdff9'
EAST = 'When does the east branch open on Saturday?'


def serve(handler):
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def read_api(store, about=None, redirect=False, huge=False):
    """A local HTTP server with the paths of the read API in front of a FixtureStore."""
    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def reply(self, body):
            data = json.dumps(body).encode() if not huge else b'[' + b'0,' * (stores.MAX_RESPONSE // 2) + b'0]'
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if redirect:
                self.send_response(302)
                self.send_header('Location', 'http://127.0.0.1:9/v1/about')
                self.send_header('Content-Length', '0')
                return self.end_headers()
            return self.reply(about or store.about())

        def do_POST(self):
            request = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            return self.reply(store.call(self.path.rsplit('/', 1)[1], request))
    return serve(Handler)


class ObjectsTest(unittest.TestCase):
    def test_each_reference_is_the_digest_of_the_canonical_form(self):
        written, snapshot, receipt = stores.objects(stores.read_fixture())
        for item in written:
            self.assertEqual(item['ref'], 'sha256:' + hashlib.sha256(stores.canonical(item['descriptor'])).hexdigest())
        self.assertEqual(stores.revision(snapshot), HEAD)
        self.assertEqual(snapshot['units'], sorted(snapshot['units']))
        self.assertIn(receipt, [item['ref'] for item in written])

    def test_each_page_has_its_source_and_its_branch(self):
        written, _snapshot, _receipt = stores.objects(stores.read_fixture())
        artifacts = [item['descriptor'] for item in written if item['descriptor']['kind'] == 'artifact']
        self.assertEqual(len(artifacts), 3)
        for descriptor in artifacts:
            source = descriptor['ext'][stores.SOURCE_NS]
            self.assertTrue(source['locator'].startswith('https://library.example/'))
            self.assertTrue(source['title'])
        overlays = [item['descriptor']['values'] for item in written if item['descriptor']['kind'] == 'overlay']
        self.assertEqual(sorted(values['branch'] for values in overlays), ['east', 'east', 'north'])

    def test_the_fixture_store_gives_the_head(self):
        store = stores.FixtureStore()
        result = store.call('open_context', {'heads': ['hours']})
        self.assertEqual(result['status'], 'ok')
        self.assertEqual(result['items'][0]['ref'], HEAD)
        self.assertEqual(store.call('open_context', {'heads': ['other']})['status'] == 'ok', False)
        self.assertEqual(store.call('put', {})['status'], 'unsupported')


class RuleTest(unittest.TestCase):
    def test_key_words_remove_the_stop_words(self):
        self.assertEqual(rule.key_words(EAST), ['east', 'open', 'saturday'])
        self.assertEqual(rule.key_words('the of a'), [])

    def test_sentences_are_byte_ranges(self):
        data = b'One. Two 2.5 here.\nThree'
        self.assertEqual([data[a:b] for a, b in rule.sentences(data)], [b'One.', b'Two 2.5 here.', b'Three'])

    def test_an_answer_cites_each_part(self):
        result = rule.answer(stores.FixtureStore(), EAST, 'hours', 'east')
        self.assertEqual(result['status'], 'answered')
        self.assertEqual(result['head'], HEAD)
        self.assertEqual(sorted(part['title'] for part in result['parts']), ['East branch holiday notice', 'East branch opening hours'])
        for part in result['parts']:
            self.assertEqual(part['passage'][part['span_start']:part['span_end']], part['text'])
            self.assertIn('Saturday', part['text'])
            self.assertTrue(part['locator'].startswith('https://'))
            self.assertTrue(part['ref'].startswith('sha256:'))
        self.assertEqual([part['ref'] for part in result['parts']], sorted(part['ref'] for part in result['parts']))

    def test_the_filter_selects_the_content(self):
        north = rule.answer(stores.FixtureStore(), 'Is the north branch open on Sunday?', 'hours', 'north')
        self.assertEqual([part['text'] for part in north['parts']], ['On Sunday the north branch is open from 12:00 to 16:00.'])
        # The east pages say the same words, but the filter gives only the north page.
        self.assertEqual({part['logical_id'] for part in north['parts']}, {'hours/north/week'})

    def test_no_match_gives_a_refusal(self):
        for question, branch in ((EAST.replace('east', 'west'), 'west'), ('Is the east branch open on Sunday?', 'east'), ('the of', 'east')):
            result = rule.answer(stores.FixtureStore(), question, 'hours', branch)
            self.assertEqual((result['status'], result['reason'], result['parts']), ('refused', 'no_match', []), question)

    def test_only_ok_items_apply(self):
        class Partial(stores.FixtureStore):
            def call(self, operation, request):
                result = super().call(operation, request)
                if operation == 'list_items':
                    result = dict(result, status='partial', items=[dict(item, status='not_found') for item in result['items']])
                return result
        self.assertEqual(rule.answer(Partial(), EAST, 'hours', 'east')['reason'], 'no_match')

    def test_an_answer_stops_at_its_budget(self):
        # 20 pages of one branch match the question. The rule stops at MAX_PARTS parts and makes MAX_READS reads at most.
        fixture = stores.read_fixture()
        page = dict(fixture['pages'][0], text='The east branch is open on Saturday. Saturday hours are the same each week.')
        fixture = dict(fixture, pages=[dict(page, logical_id='hours/east/page-%02d' % index, locator='https://library.example/page/%d' % index)
                                       for index in range(20)])

        class Counted(stores.FixtureStore):
            reads = 0

            def call(self, operation, request):
                if operation == 'read':
                    Counted.reads += 1
                return super().call(operation, request)
        result = rule.answer(Counted(fixture), EAST, 'hours', 'east')
        self.assertEqual((result['status'], len(result['parts'])), ('answered', rule.MAX_PARTS))
        self.assertLessEqual(Counted.reads, rule.MAX_PARTS)

        class Empty(Counted):
            # Each search finds the key words, but each read gives no text. The read budget stops the rule.
            def call(self, operation, request):
                result = super().call(operation, request)
                if operation == 'read':
                    result = dict(result, items=[dict(item, data=None) for item in result['items']])
                return result
        Counted.reads = 0
        result = rule.answer(Empty(fixture), EAST, 'hours', 'east')
        self.assertEqual(Counted.reads, rule.MAX_READS)
        self.assertEqual((result['status'], result['reason']), ('refused', 'no_match'))

    def test_the_budget_applies_to_each_sentence_of_a_page(self):
        # One page has 50 sentences that match the question. The rule stops at MAX_PARTS parts, and after the deadline
        # it evaluates no other sentence.
        fixture = stores.read_fixture()
        text = ' '.join(['The east branch is open on Saturday.'] * 50)
        fixture = dict(fixture, pages=[dict(fixture['pages'][0], text=text)])
        seen = []
        original = rule.sentences

        def counted(data):
            for item in original(data):
                seen.append(item)
                yield item
        clock = {'late': False}

        class Clock:
            @staticmethod
            def monotonic():
                return 1e9 if clock['late'] else 0.0

        class Late(stores.FixtureStore):
            def call(self, operation, request):
                if operation == 'read':
                    clock['late'] = True
                return super().call(operation, request)
        with unittest.mock.patch.object(rule, 'sentences', counted):
            result = rule.answer(stores.FixtureStore(fixture), EAST, 'hours', 'east')
            self.assertEqual((result['status'], len(result['parts'])), ('answered', rule.MAX_PARTS))
            self.assertLessEqual(len(seen), rule.MAX_PARTS + 1)
            seen.clear()
            with unittest.mock.patch.object(rule, 'time', Clock):
                result = rule.answer(Late(fixture), EAST, 'hours', 'east')
            self.assertEqual(result['status'], 'refused')
            self.assertLessEqual(len(seen), 1)

    def test_a_bad_store_raises_and_closes_the_context(self):
        class Failing(stores.FixtureStore):
            def call(self, operation, request):
                if operation == 'search_text':
                    return stores.envelope(operation, 'invalid_request', [])
                return super().call(operation, request)
        store = Failing()
        with self.assertRaises(stores.StoreError):
            rule.answer(store, EAST, 'hours', 'east')
        self.assertEqual(store.contexts, set())

        class NoContext(stores.FixtureStore):
            def call(self, operation, request):
                return stores.envelope(operation, 'not_found', [])
        with self.assertRaises(stores.StoreError):
            rule.answer(NoContext(), EAST, 'hours', 'east')


class HttpStoreTest(unittest.TestCase):
    def test_the_adapter_gives_the_answer_of_the_fixture(self):
        fixture = stores.FixtureStore()
        server = read_api(stores.FixtureStore())
        try:
            remote = stores.HttpStore('http://127.0.0.1:%d' % server.server_address[1])
            self.assertEqual(remote.about()['api'], 'aavanam-read/v1')
            for question, branch in ((EAST, 'east'), ('Is the north branch open on Sunday?', 'north'), (EAST, 'west')):
                self.assertEqual(rule.answer(remote, question, 'hours', branch), rule.answer(fixture, question, 'hours', branch))
        finally:
            server.shutdown()
            server.server_close()

    def test_the_adapter_refuses_a_bad_url_or_response(self):
        for url in ('ftp://127.0.0.1', 'http://user@127.0.0.1', 'http://127.0.0.1/v1', 'not a url'):
            with self.assertRaises(stores.StoreError, msg=url):
                stores.HttpStore(url)
        cases = ({'redirect': True}, {'huge': True}, {'about': {'api': 'other'}},
                 {'about': {'api': 'aavanam-read/v1', 'operations': ['read']}})
        for case in cases:
            server = read_api(stores.FixtureStore(), **case)
            try:
                with self.assertRaises(stores.StoreError, msg=str(case)[:40]):
                    stores.HttpStore('http://127.0.0.1:%d' % server.server_address[1]).about()
            finally:
                server.shutdown()
                server.server_close()
        with self.assertRaises(stores.StoreError):
            stores.HttpStore('http://127.0.0.1:9').call('put', {})


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.server = cited_answer_server.make_server(0)
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()

    def call(self, method, path, body=None, headers=None):
        connection = http.client.HTTPConnection('127.0.0.1', self.port, timeout=10)
        connection.request(method, path, body=body, headers=headers if headers is not None else {'Content-Type': 'application/json'})
        response = connection.getresponse()
        data = response.read()
        connection.close()
        return response.status, data

    def ask(self, **request):
        status, data = self.call('POST', '/api/ask', json.dumps(dict({'collection': 'hours'}, **request)))
        return status, json.loads(data) if data else None

    def test_branches(self):
        status, data = self.call('GET', '/api/branches')
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(data), {'collection': 'hours', 'branches': ['east', 'north', 'west'], 'mode': 'fixture'})

    def test_an_answer_gives_the_thread_events(self):
        status, body = self.ask(question=EAST, branch='east')
        self.assertEqual((status, body['status'], body['head'], len(body['parts'])), (200, 'answered', HEAD, 2))
        fills = [event['content']['fill'] for event in body['events'] if event['type'] == 'ACTIVITY_SNAPSHOT']
        self.assertEqual([fill['component'] for fill in fills], ['citation', 'citation'])
        for fill, part, excerpt in zip(fills, body['parts'], body['excerpts']):
            self.assertEqual(fill['data']['quote'], part['text'])
            self.assertEqual(fill['slots']['citation']['locator'], part['locator'])
            self.assertIn(part['ref'][:19], fill['slots']['citation']['source'])
            self.assertLessEqual(len(fill['slots']['citation']['source']), 120)
            data = excerpt['content']['fill']['data']
            self.assertEqual(data['passage'][data['span_start']:data['span_end']], part['text'])
            self.assertEqual(excerpt['content']['fill']['slots']['citation'], fill['slots']['citation'])
        texts = [event['delta'] for event in body['events'] if event['type'] == 'TEXT_MESSAGE_CONTENT']
        self.assertEqual(texts[0], EAST)
        ids = [event['messageId'] for event in body['events'] + body['excerpts'] if event['type'] != 'TEXT_MESSAGE_CONTENT' and event['type'] != 'TEXT_MESSAGE_END']
        self.assertEqual(len(ids), len(set(ids)))

    def test_no_match_gives_a_refusal_card(self):
        status, body = self.ask(question=EAST, branch='west')
        self.assertEqual((status, body['status'], body['reason'], body['excerpts']), (200, 'refused', 'no_match', []))
        [card] = [event['content']['fill'] for event in body['events'] if event['type'] == 'ACTIVITY_SNAPSHOT']
        self.assertEqual((card['component'], card['data']['title'], card['data']['status']), ('card', 'No answer', 'Refused'))

    def test_a_store_error_gives_a_refusal(self):
        class Down:
            def call(self, operation, request):
                raise stores.StoreError('the read API gave no answer')
        self.server.store = Down()
        status, body = self.ask(question=EAST, branch='east')
        self.assertEqual((status, body['status'], body['reason']), (200, 'refused', 'store_error'))

    def test_bad_requests(self):
        for request in ({'question': EAST, 'branch': 'south'}, {'question': '', 'branch': 'east'}, {'question': 'x' * 301, 'branch': 'east'},
                        {'question': EAST, 'branch': 'east', 'collection': 'other'}, {'question': 3, 'branch': 'east'}):
            status, data = self.call('POST', '/api/ask', json.dumps(dict({'collection': 'hours'}, **request)))
            self.assertEqual(status, 400, request)
        self.assertEqual(self.call('POST', '/api/ask', '{')[0], 400)
        self.assertEqual(self.call('POST', '/api/ask', 'x' * 3000)[0], 413)
        self.assertEqual(self.call('POST', '/api/ask', '{}', {'Content-Type': 'text/plain'})[0], 415)
        self.assertEqual(self.call('POST', '/api/other', '{}')[0], 404)
        body = json.dumps({'question': EAST, 'branch': 'east', 'collection': 'hours'})
        self.assertEqual(self.call('POST', '/api/ask', body, {'Content-Type': 'application/json', 'Origin': 'http://example.test'})[0], 403)
        self.assertEqual(self.call('POST', '/api/ask', body, {'Content-Type': 'application/json', 'Host': 'example.test'})[0], 403)
        self.assertEqual(self.call('GET', '/api/branches', headers={'Host': 'example.test'})[0], 403)

    def test_a_public_host_name_is_accepted_only_if_the_server_names_it(self):
        self.assertEqual(self.call('GET', '/api/branches', headers={'Host': 'answers.example.test'})[0], 403)
        self.server.hosts = frozenset(['answers.example.test'])
        self.assertEqual(self.call('GET', '/api/branches', headers={'Host': 'answers.example.test'})[0], 200)
        body = json.dumps({'question': EAST, 'branch': 'east', 'collection': 'hours'})
        headers = {'Content-Type': 'application/json', 'Host': 'answers.example.test', 'Origin': 'http://answers.example.test'}
        self.assertEqual(self.call('POST', '/api/ask', body, headers)[0], 200)
        self.assertEqual(self.call('POST', '/api/ask', body, dict(headers, Origin='http://other.example.test'))[0], 403)
        # Behind a gateway that ends TLS, the page of the public host has an https origin.
        self.assertEqual(self.call('POST', '/api/ask', body, dict(headers, Origin='https://answers.example.test'))[0], 200)
        # A local host name never accepts an https origin.
        local = {'Content-Type': 'application/json', 'Origin': 'https://127.0.0.1:%d' % self.port}
        self.assertEqual(self.call('POST', '/api/ask', body, local)[0], 403)

    def test_files(self):
        self.assertEqual(self.call('GET', '/examples/apps/cited-answer/')[0], 200)
        self.assertEqual(self.call('GET', '/examples/apps/cited-answer/store.py')[0], 404)
        self.assertEqual(self.call('GET', '/tools/cited_answer_server.py')[0], 404)
        self.assertEqual(self.call('GET', '/')[0], 302)


if __name__ == '__main__':
    unittest.main()
