"""Tests of the host options of the cited answer example (#310): a pinned snapshot, a host answer function, a route
with the line adapter and a layer for a label. Each option is off by default, and each test of a refusal sends a value
that the option must not accept."""
import contextlib
import http.client
import io
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
sys.path.insert(0, str(ROOT / 'examples' / 'apps' / 'cited-answer'))
import answer as rule  # noqa: E402
import cited_answer_server  # noqa: E402
import host as hosting  # noqa: E402
import store as stores  # noqa: E402

HEAD = 'sha256:543b78d0a466741e52ff1287014ea6940072b4306d353075f6257f3f237bdff9'
# The layer `members` of fixture.json. A change of the layer pages changes it.
LAYER = 'sha256:8414d4a7263cfe0c272096585f36f0828331dd62d55c261ee7d443be7067cd1b'
UNKNOWN = 'sha256:' + '0' * 64
EAST = 'When does the east branch open on Saturday?'
WEST = 'When does the west branch open on Saturday?'


class Recorded(stores.FixtureStore):
    """A fixture store that keeps each request of open_context."""

    def __init__(self, *args):
        super().__init__(*args)
        self.opened = []

    def call(self, operation, request):
        if operation == 'open_context':
            self.opened.append(request)
        return super().call(operation, request)


def part(passage, text, **fields):
    start = passage.index(text)
    return dict({'text': text, 'ref': UNKNOWN, 'logical_id': 'rows/2026', 'title': 'Opening rows',
                 'locator': 'https://library.example/rows', 'passage': passage, 'span_start': start, 'span_end': start + len(text)}, **fields)


ROW = 'north, 2026-03-02, open from 10:00 to 18:00.'


def rows_answer(read, request):
    """A host answer function: one part from a data row, with its citation."""
    return {'status': 'answered', 'parts': [part(ROW, ROW)]}


class FixtureViewTest(unittest.TestCase):
    def test_a_snapshot_root_opens_the_snapshot(self):
        result = stores.FixtureStore().call('open_context', {'roots': [HEAD]})
        self.assertEqual((result['status'], result['items'][0]['ref']), ('ok', HEAD))

    def test_a_bad_root_or_request_fails(self):
        store = stores.FixtureStore()
        unit = sorted(store.objects[HEAD]['descriptor']['units'])[0]
        self.assertEqual(store.call('open_context', {'roots': [UNKNOWN]})['items'][0]['reasons'][0]['code'], 'unknown_ref')
        self.assertEqual(store.call('open_context', {'roots': [unit]})['status'], 'unsupported')
        for request in ({'roots': [HEAD], 'heads': ['hours']}, {'roots': HEAD}, {'roots': []}, {'heads': ['other']},
                        {'heads': ['hours'], 'layer': {'ref': LAYER}}, {'heads': ['hours'], 'layer': {'ref': LAYER, 'scope': ''}},
                        {'heads': ['hours'], 'other': 1}):
            self.assertEqual(store.call('open_context', request)['status'], 'failed', request)
        self.assertEqual(store.contexts, {})

    def test_a_layer_replaces_and_adds_members(self):
        store = stores.FixtureStore()
        layered = store.call('open_context', {'roots': [HEAD], 'layer': {'ref': LAYER, 'scope': 'members'}})
        self.assertEqual([item['ref'] for item in layered['items']], [HEAD, LAYER])
        base = store.call('open_context', {'heads': ['hours']})

        def artifacts(context):
            return {item['logical_id']: item['ref'] for item in store.call('list_items', {'context': context, 'kinds': ['artifact']})['items']}
        in_base, in_layer = artifacts(base['context']), artifacts(layered['context'])
        self.assertEqual(sorted(in_base), ['hours/east/notice', 'hours/east/week', 'hours/north/week'])
        self.assertEqual(sorted(in_layer), ['hours/east/notice', 'hours/east/week', 'hours/north/week', 'hours/west/week'])
        self.assertNotEqual(in_base['hours/east/week'], in_layer['hours/east/week'])
        # A replaced member is not in the layered context, and a layer member is not in the base context.
        replaced = store.call('read', {'context': layered['context'], 'ref': in_base['hours/east/week']})
        self.assertEqual(replaced['items'][0]['reasons'][0]['code'], 'unknown_ref')
        added = store.call('read', {'context': base['context'], 'ref': in_layer['hours/west/week']})
        self.assertEqual(added['items'][0]['reasons'][0]['code'], 'not_in_context')
        search = store.call('search_text', {'context': layered['context'], 'query': 'west'})
        self.assertEqual({item['ref']: item['snapshots'] for item in search['items']}, {in_layer['hours/west/week']: []})

    def test_each_layer_check(self):
        store = stores.FixtureStore()
        layer = dict(store.objects[LAYER]['descriptor'], base='other')
        other = stores.revision(layer)
        store.objects[other] = {'ref': other, 'descriptor': layer, 'data': None}
        for ref, scope, status, code in ((UNKNOWN, 'members', 'not_found', 'unknown_ref'), (HEAD, 'members', 'unsupported', 'unsupported_target_kind'),
                                         (LAYER, 'guests', 'incompatible', 'layer_scope_mismatch'), (other, 'members', 'incompatible', 'layer_base_mismatch')):
            result = store.call('open_context', {'heads': ['hours'], 'layer': {'ref': ref, 'scope': scope}})
            self.assertEqual((result['status'], result.get('context'), result['items'][1]['reasons'][0]['code']), (status, None, code))
        self.assertEqual(store.contexts, {})

    def test_the_layer_objects_are_not_in_the_snapshot(self):
        [(written, layer)] = stores.layer_objects(stores.read_fixture())
        self.assertEqual((stores.revision(layer), layer['base'], layer['scope']), (LAYER, 'hours', 'members'))
        _written, snapshot, _receipt = stores.objects(stores.read_fixture())
        self.assertEqual(stores.revision(snapshot), HEAD)
        self.assertFalse(set(layer['units']) & set(snapshot['units']))

        calls = []

        def call(operation, request):
            calls.append(operation)
            descriptor = json.loads(request['descriptors'][0])
            return {'status': 'ok', 'items': [{'status': 'ok', 'ref': stores.revision(descriptor)}]}
        self.assertEqual(stores.load_layers(call), {'members': LAYER})
        self.assertEqual(calls, ['put'] * (len(written) + 1))


class SnapshotTest(unittest.TestCase):
    def test_each_read_opens_on_the_snapshot(self):
        store = Recorded()
        pinned = rule.answer(store, EAST, 'hours', 'east', snapshot=HEAD)
        self.assertEqual(pinned, rule.answer(stores.FixtureStore(), EAST, 'hours', 'east'))
        self.assertEqual(store.opened, [{'roots': [HEAD]}])

    def test_an_unknown_snapshot_stops_the_answer_and_the_start(self):
        with self.assertRaises(stores.StoreError):
            rule.answer(stores.FixtureStore(), EAST, 'hours', 'east', snapshot=UNKNOWN)
        with self.assertRaises(stores.StoreError):
            cited_answer_server.make_server(0, snapshot=UNKNOWN)
        for value in ('s-42', HEAD.upper(), HEAD[:-1], HEAD + '0', 'sha256:' + 'g' * 64):
            with self.assertRaises(ValueError, msg=value):
                hosting.reference(value)


class AnswerFunctionTest(unittest.TestCase):
    def test_a_value_that_is_not_module_function_is_refused(self):
        for value in ('hours', 'hours:', ':answer', 'a:b:c', 'a b:c', '../x:f', 'x/y:f', 'x.:f', 'os.path:sep',
                      'no_such_module_310:answer', 'json:no_such_function'):
            with self.assertRaises(ValueError, msg=value):
                hosting.load_function(value)
        self.assertIs(hosting.load_function('json:dumps'), json.dumps)

    def test_the_module_comes_from_the_import_path(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'hours_host_310.py').write_text('def answer(read, request):\n    return request\n')
            sys.path.insert(0, folder)
            try:
                function = hosting.load_function('hours_host_310:answer')
            finally:
                sys.path.remove(folder)
                sys.modules.pop('hours_host_310', None)
        self.assertEqual(function(None, {'question': 'q'}), {'question': 'q'})

    def test_the_function_gets_the_read_and_the_request(self):
        seen = {}

        def answer(read, request):
            seen['request'] = request
            seen['items'] = read.call('list_items', {'kinds': ['artifact']})['status']
            with self.assertRaises(stores.StoreError):
                read.call('open_context', {'heads': ['hours']})
            return rows_answer(read, request)
        store = Recorded()
        result = rule.answer(store, 'When does the north branch open on 2026-03-02?', 'hours', 'north', snapshot=HEAD, function=answer)
        self.assertEqual(seen, {'request': {'question': 'When does the north branch open on 2026-03-02?', 'collection': 'hours',
                                            'branch': 'north', 'label': None}, 'items': 'ok'})
        self.assertEqual((result['status'], result['head'], result['filter']), ('answered', HEAD, {'collection': 'hours', 'branch': 'north'}))
        self.assertEqual(result['parts'], [part(ROW, ROW)])
        self.assertEqual(store.opened, [{'roots': [HEAD]}])
        self.assertEqual(store.contexts, {})

    def test_a_result_of_a_different_form_is_refused(self):
        bad = (None, [], {'status': 'other'}, {'status': 'answered', 'parts': []},
               {'status': 'answered', 'parts': [part(ROW, ROW)] * (rule.MAX_PARTS + 1)},
               {'status': 'answered', 'parts': [dict(part(ROW, ROW), text='north')]},
               {'status': 'answered', 'parts': [dict(part(ROW, ROW), span_end=len(ROW) + 1)]},
               {'status': 'answered', 'parts': [dict(part(ROW, ROW), span_start=True)]},
               {'status': 'answered', 'parts': [part(ROW, ROW, locator='javascript:alert(1)')]},
               {'status': 'answered', 'parts': [part(ROW, ROW, locator='row 3')]},
               {'status': 'answered', 'parts': [part(ROW, ROW, title='')]},
               {'status': 'answered', 'parts': [part(ROW, ROW, logical_id=3)]},
               {'status': 'refused', 'reason': 'no_row'}, {'status': 'refused', 'reason': 'x' * 65, 'text': 'No row.'})
        for result in bad:
            with self.assertRaises(ValueError, msg=str(result)[:60]):
                rule.check_result(result)
        self.assertEqual(rule.check_result({'status': 'refused', 'reason': 'no_row', 'text': 'No row.', 'other': 1}),
                         {'status': 'refused', 'reason': 'no_row', 'text': 'No row.', 'parts': []})


class Served(unittest.TestCase):
    """A server with host options on a free port."""
    host = {}

    def setUp(self):
        self.server = cited_answer_server.make_server(0, **self.host)
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()

    def call(self, path, body, headers=None):
        connection = http.client.HTTPConnection('127.0.0.1', self.port, timeout=10)
        connection.request('POST', path, body=body, headers=headers if headers is not None else {'Content-Type': 'application/json'})
        response = connection.getresponse()
        data = response.read()
        connection.close()
        return response.status, json.loads(data) if data else None

    def ask(self, **request):
        return self.call('/api/ask', json.dumps(dict({'collection': 'hours'}, **request)))

    def line(self, **request):
        return self.call('/v1/answer', json.dumps(dict({'v': 1, 'id': 'q1'}, **request)))


class DefaultServerTest(Served):
    def test_no_route_and_no_label_by_default(self):
        self.assertEqual(self.line(message=EAST)[0], 404)
        self.assertEqual(self.ask(question=EAST, branch='east', label='members'), (400, {'error': 'The label is not configured.'}))
        self.assertEqual(cited_answer_server.options(self.server), [])


class AnswerServerTest(Served):
    host = {'function': rows_answer, 'snapshot': HEAD}

    def test_the_page_shows_the_answer_of_the_function(self):
        status, body = self.ask(question='When does the north branch open on 2026-03-02?', branch='north')
        # The function made no read, so the answer names no snapshot.
        self.assertEqual((status, body['status'], body['head'], body['parts'][0]['text']), (200, 'answered', None, ROW))
        fills = [event['content']['fill'] for event in body['events'] if event['type'] == 'ACTIVITY_SNAPSHOT']
        self.assertEqual(fills[0]['slots']['citation']['locator'], 'https://library.example/rows')

    def test_an_error_of_the_function_is_a_refusal_with_no_details(self):
        def failing(read, request):
            raise RuntimeError('a secret detail')
        for function in (failing, lambda read, request: {'status': 'answered', 'parts': []}):
            self.server.function = function
            with contextlib.redirect_stderr(io.StringIO()):
                status, body = self.ask(question=EAST, branch='east')
            self.assertEqual((status, body['status'], body['reason']), (200, 'refused', 'answer_error'))
            self.assertNotIn('secret', json.dumps(body))


class RouteTest(Served):
    host = {'route': '/v1/answer'}

    def test_a_line_request_gets_a_reply_with_its_id(self):
        status, body = self.line(message=EAST, session='s1', history=[])
        self.assertEqual((status, sorted(body), body['v'], body['id']), (200, ['id', 'reply', 'v'], 1, 'q1'))
        self.assertIn('On Saturday the east branch is open from 09:00 to 13:00. [', body['reply'])
        self.assertIn('Sources:\n[1] ', body['reply'])
        self.assertIn('https://library.example/hours/east', body['reply'])
        # A request with no branch reads each branch. The key words still select the content.
        status, body = self.line(message='Is the north branch open on Sunday?')
        self.assertEqual(body['reply'].splitlines()[0], 'On Sunday the north branch is open from 12:00 to 16:00. [1]')
        status, body = self.line(message=EAST, branch='west')
        self.assertEqual((status, body['reply']), (200, 'No answer: The store has no content for branch west in the collection hours.'))

    def test_a_store_error_is_an_error_line(self):
        class Down:
            def call(self, operation, request):
                raise stores.StoreError('the read API gave no answer')
        self.server.store = Down()
        status, body = self.line(message=EAST)
        self.assertEqual((status, body['id'], body['error']), (200, 'q1', 'The store gave no usable result: the read API gave no answer'))

    def test_bad_line_requests(self):
        for request, id in (({'v': 2}, 'q1'), ({'v': True}, 'q1'), ({'id': ''}, None), ({'id': 7}, None), ({'id': 'x' * 129}, None),
                            ({'message': ''}, 'q1'), ({'message': 'x' * 301}, 'q1'), ({'branch': 'south'}, 'q1'),
                            ({'label': 'members'}, 'q1'), ({'label': 3}, 'q1')):
            status, body = self.line(**dict({'message': EAST}, **request))
            self.assertEqual((status, body['v'], body['id']), (400, 1, id), request)
            self.assertTrue(body['error'])
        self.assertEqual(self.call('/v1/answer', '[1]')[1]['id'], None)

    def test_each_check_of_the_page_route_applies(self):
        body = json.dumps({'v': 1, 'id': 'q1', 'message': EAST})
        self.assertEqual(self.call('/v1/answer', '{')[0], 400)
        self.assertEqual(self.call('/v1/answer', 'x' * 3000)[0], 413)
        self.assertEqual(self.call('/v1/answer', body, {'Content-Type': 'text/plain'})[0], 415)
        self.assertEqual(self.call('/v1/answer', body, {'Content-Type': 'application/json', 'Origin': 'http://example.test'})[0], 403)
        self.assertEqual(self.call('/v1/answer', body, {'Content-Type': 'application/json', 'Host': 'example.test'})[0], 403)
        self.assertEqual(self.call('/v1/answer/', body)[0], 404)
        # The page keeps its route.
        self.assertEqual(self.ask(question=EAST, branch='east')[1]['status'], 'answered')

    def test_a_route_of_the_page_or_the_files_is_refused(self):
        for value in ('v1', '/', '/api/ask', '/api/branches', '/examples/x', '/src/x', '/catalog/x', '/api/cited-answer',
                      '/api/cited-answer/x', '/a/../b', '/a/./b', '/.hidden', '/a b', '/a//b', '/a/', '/a?b'):
            with self.assertRaises(ValueError, msg=value):
                hosting.check_route(value)
        self.assertEqual(hosting.check_route('/v1/answer'), '/v1/answer')


class LayerTest(Served):
    host = {'route': '/v1/answer', 'layers': {'members': LAYER}}

    def test_a_label_reads_its_layer(self):
        status, body = self.ask(question=WEST, branch='west', label='members')
        self.assertEqual((status, body['status'], [part['text'] for part in body['parts']]),
                         (200, 'answered', ['On Saturday the west branch is open from 09:00 to 12:00.']))
        status, body = self.ask(question=EAST, branch='east', label='members')
        self.assertIn('On Saturday the east branch is open from 08:00 to 16:00 for members.', [part['text'] for part in body['parts']])
        status, body = self.line(message=WEST, label='members')
        self.assertIn('west branch is open from 09:00 to 12:00. [1]', body['reply'])

    def test_no_label_reads_no_layer(self):
        status, body = self.ask(question=WEST, branch='west')
        self.assertEqual((status, body['status'], body['reason']), (200, 'refused', 'no_match'))
        status, body = self.ask(question=EAST, branch='east')
        self.assertNotIn('for members', json.dumps(body['parts']))

    def test_a_label_that_is_not_configured_is_an_error(self):
        self.assertEqual(self.ask(question=WEST, branch='west', label='guests'), (400, {'error': 'The label is not configured.'}))
        status, body = self.line(message=WEST, label='guests')
        self.assertEqual((status, body), (400, {'v': 1, 'id': 'q1', 'error': 'the label is not configured'}))

    def test_bad_layer_values_are_refused(self):
        for values in (['members'], ['=' + LAYER], ['members=abc'], ['members=' + LAYER, 'members=' + LAYER], ['a b=' + LAYER], ['-x=' + LAYER]):
            with self.assertRaises(ValueError, msg=values):
                hosting.parse_layers(values)
        self.assertEqual(hosting.parse_layers(['members=' + LAYER]), {'members': LAYER})
        with self.assertRaises(stores.StoreError):
            cited_answer_server.make_server(0, layers={'members': UNKNOWN})
        with self.assertRaises(stores.StoreError):
            cited_answer_server.make_server(0, layers={'guests': LAYER})

    def test_the_start_lines_name_each_option(self):
        self.assertEqual(cited_answer_server.options(self.server), ['  route: /v1/answer', '  layer: members=%s' % LAYER])


class MainTest(unittest.TestCase):
    def test_a_bad_option_stops_the_start(self):
        for argv in (['--snapshot', 's-42'], ['--answer', 'hours'], ['--answer', 'no_such_module_310:answer'],
                     ['--route', '/api/ask'], ['--layer', 'members'], ['--layer', 'members=abc']):
            with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit, msg=argv) as stop:
                cited_answer_server.main(['--port', '0', *argv])
            self.assertEqual(stop.exception.code, 2)
        with contextlib.redirect_stderr(io.StringIO()) as error:
            self.assertEqual(cited_answer_server.main(['--port', '0', '--snapshot', UNKNOWN]), 1)
        self.assertIn('open_context gave no context on the snapshot', error.getvalue())


if __name__ == '__main__':
    unittest.main()
