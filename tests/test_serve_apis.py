"""Tests of the fixture APIs that tools/serve.py mounts on one origin. Each expected result comes from issue #288:
the server starts an API on the first request, an API that does not start gives a clear error with its command,
each API stops when the server stops, a path outside the served set gives 404, and --list gives each API, its path
and its state."""
import http.client
import importlib
import io
import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import serve  # noqa: E402
import thread_server  # noqa: E402

RENEW = {'id': 'req-1', 'tool': 'library.renew', 'arguments': {'loan_id': 'L-0001'}}
# A fake API: it prints its URL, then it streams two events with a pause between them.
STREAM = r'''
import http.server, sys, time
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.end_headers()
        self.wfile.write(b'data: 1\n\n'); self.wfile.flush()
        time.sleep(3)
        self.wfile.write(b'data: 2\n\n'); self.wfile.flush()
s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H)
print('http://127.0.0.1:%d/' % s.server_address[1], flush=True)
s.serve_forever()
'''
BROKEN = "import sys; print('the fixture file is missing', file=sys.stderr); sys.exit(3)"


def free_port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


class Running:
    """A serve.py server in a thread of the test."""

    def __init__(self, apis=None):
        self.server = serve.make_server(0, apis)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()

    def call(self, method, path, body=None, headers=None):
        connection = http.client.HTTPConnection('127.0.0.1', self.port, timeout=30)
        headers = dict(headers or {})
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            headers.setdefault('Content-Type', 'application/json')
        connection.request(method, path, body=data, headers=headers)
        response = connection.getresponse()
        payload = response.read()
        connection.close()
        return response.status, payload

    def api(self, name):
        return next(api for api in self.server.apis if api.name == name)


class MountTest(unittest.TestCase):
    def test_the_index_gives_one_api_for_each_server_script(self):
        names = [api.name for api in serve.apis_from_index()]
        self.assertEqual(sorted(names), ['approval', 'apps', 'cited-answer', 'queue', 'thread', 'upload'])
        self.assertEqual(len(names), len(set(names)))
        for api in serve.apis_from_index():
            self.assertEqual(api.path, '/api/%s/' % api.name)
            self.assertEqual(api.state, 'stopped')
            self.assertIsNone(api.process)

    def test_each_server_alone_accepts_its_paths_below_its_mount(self):
        # One page path works with serve.py and with the server alone.
        for api in serve.apis_from_index():
            module = importlib.import_module(Path(api.argv[2]).stem)
            with self.subTest(api=api.name):
                self.assertEqual(module.Handler.mount + '/', api.path)
        self.assertEqual(thread_server.FileHandler.mount, '')

    def test_a_server_alone_answers_on_its_mount_and_on_its_old_path(self):
        server = thread_server.make_server(0, 0.0)
        port = server.server_address[1]
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            for path in ['/actions', '/api/thread/actions']:
                connection = http.client.HTTPConnection('127.0.0.1', port, timeout=10)
                connection.request('POST', path, body=json.dumps(RENEW), headers={'Content-Type': 'application/json'})
                response = connection.getresponse()
                self.assertEqual((path, response.status, json.loads(response.read())['ok']), (path, 200, True))
                connection.close()
            connection = http.client.HTTPConnection('127.0.0.1', port, timeout=10)
            connection.request('GET', '/api/thread/examples/thread/thread.html')
            self.assertEqual(connection.getresponse().status, 200)
            connection.close()
        finally:
            server.shutdown()
            server.server_close()

    def test_the_readme_gives_the_command_and_the_path_of_each_api(self):
        readme = (ROOT / 'README.md').read_text(encoding='utf-8')
        for api in serve.apis_from_index():
            with self.subTest(api=api.name):
                row = next((line for line in readme.splitlines() if '`%s`' % api.needs in line), '')
                self.assertTrue(row.endswith('| `%s` |' % api.path), row)
        self.assertIn('python3 tools/serve.py --list', readme)

    def test_the_index_refuses_a_command_that_is_not_a_server_script(self):
        for needs in ['rm -rf build', 'python3 tools/serve.py', 'python3 tools/../evil_server.py', 'python3 tools/missing_server.py',
                      'python3 tools/thread_server.py tools/queue_server.py', 'sh tools/thread_server.py']:
            with tempfile.TemporaryDirectory() as folder:
                index = Path(folder) / 'examples.json'
                index.write_text(json.dumps({'groups': [{'examples': [{'path': 'a.html', 'needs': needs}]}]}), encoding='utf-8')
                with self.subTest(needs=needs), self.assertRaises(ValueError):
                    serve.apis_from_index(index)


class StartTest(unittest.TestCase):
    def setUp(self):
        self.running = Running()
        self.addCleanup(self.running.close)

    def test_an_api_starts_on_the_first_request_and_stops_with_the_server(self):
        api = self.running.api('thread')
        self.assertEqual((api.state, api.process), ('stopped', None))
        origin = {'Origin': 'http://127.0.0.1:%d' % self.running.port}
        status, body = self.running.call('POST', '/api/thread/actions', RENEW, origin)
        self.assertEqual(status, 200, body)
        self.assertTrue(json.loads(body)['ok'])
        self.assertEqual(api.state, 'running')
        process = api.process
        self.assertIsNone(process.poll())
        # The second request goes to the same process.
        self.assertEqual(self.running.call('POST', '/api/thread/actions', RENEW, origin)[0], 200)
        self.assertIs(api.process, process)
        listed = json.loads(self.running.call('GET', '/api/')[1])['apis']
        self.assertEqual({record['name']: record['state'] for record in listed}['thread'], 'running')
        self.assertTrue(all(record['state'] == 'stopped' for record in listed if record['name'] != 'thread'))
        self.running.close()
        self.assertIsNotNone(process.poll())
        self.assertEqual((api.state, api.process), ('stopped', None))

    def test_a_proxied_file_of_an_api_keeps_its_type(self):
        status, body = self.running.call('GET', '/api/thread/examples/thread/thread.html')
        self.assertEqual(status, 200)
        self.assertIn(b'<html', body)

    def test_a_different_origin_or_host_is_refused_and_starts_no_api(self):
        status, _ = self.running.call('POST', '/api/thread/actions', RENEW, {'Origin': 'http://example.test'})
        self.assertEqual(status, 403)
        status, _ = self.running.call('GET', '/api/thread/events', headers={'Host': 'example.test:%d' % self.running.port})
        self.assertEqual(status, 403)
        self.assertEqual(self.running.api('thread').state, 'stopped')

    def test_a_large_body_is_refused_before_the_api_starts(self):
        connection = http.client.HTTPConnection('127.0.0.1', self.running.port, timeout=10)
        connection.putrequest('POST', '/api/upload/api/tickets/T-2041/files')
        connection.putheader('Content-Length', str(serve.MAX_BODY + 1))
        connection.endheaders()
        self.assertEqual(connection.getresponse().status, 413)
        connection.close()
        self.assertEqual(self.running.api('upload').state, 'stopped')


# The API path that each page names, and one request on that path. The page builds the request from this path.
PAGES = [
    ('examples/thread/thread.js', "'/api/thread/events'", 'GET', '/api/thread/events'),
    ('examples/thread/thread.js', "'/api/thread/actions'", 'POST', '/api/thread/actions'),
    ('examples/cards/approval.js', "const API = '/api/approval/api';", 'GET', '/api/approval/api/decisions'),
    ('examples/cards/queue.js', "const API = '/api/queue/api';", 'GET', '/api/queue/api/tools'),
    ('examples/forms/upload.js', '`/api/upload/api/tickets/${TICKET}/files`', 'GET', '/api/upload/api/tickets/T-2041/files'),
    ('examples/apps/app.js', "'/api/apps/api' + path", 'GET', '/api/apps/api/support/tickets'),
    ('examples/apps/app.js', "'/api/apps/api/actions'", 'POST', '/api/apps/api/actions'),
    ('examples/apps/cited-answer/cited-answer.js', "'/api/cited-answer/api/ask'", 'POST', '/api/cited-answer/api/ask'),
    ('examples/apps/cited-answer/cited-answer.js', "'/api/cited-answer/api/branches'", 'GET', '/api/cited-answer/api/branches'),
]


class PageTest(unittest.TestCase):
    def test_each_page_path_resolves_through_serve(self):
        running = Running()
        self.addCleanup(running.close)
        origin = {'Origin': 'http://127.0.0.1:%d' % running.port}
        for page, text, method, path in PAGES:
            with self.subTest(page=page, path=path):
                self.assertIn(text, (ROOT / page).read_text(encoding='utf-8'))
                connection = http.client.HTTPConnection('127.0.0.1', running.port, timeout=30)
                headers = dict(origin, **({'Content-Type': 'application/json'} if method == 'POST' else {}))
                connection.request(method, path, body=b'{}' if method == 'POST' else None, headers=headers)
                response = connection.getresponse()
                # The API answers the request: a POST with an empty request gives the error of the API, not of the proxy.
                self.assertIn(response.status, (200, 400) if method == 'POST' else (200,), path)
                self.assertNotIn(response.status, (403, 404, 502), path)
                connection.close()
        self.assertTrue(all(api.state == 'running' for api in running.server.apis))

    def test_no_page_calls_an_api_path_outside_its_mount(self):
        for page in sorted({item[0] for item in PAGES}):
            text = (ROOT / page).read_text(encoding='utf-8')
            with self.subTest(page=page):
                self.assertNotRegex(text, r"""fetch\(['`]/(api/(ask|branches|actions|tickets)|actions|events)""")
                self.assertNotRegex(text, r"""(API|FILES) = ['`]/api['`/](?!(thread|approval|queue|upload|apps|cited-answer)/)""")


class PathTest(unittest.TestCase):
    def test_a_path_outside_the_served_set_gives_404(self):
        running = Running()
        self.addCleanup(running.close)
        for method, path in [('GET', '/api/missing/events'), ('GET', '/api/thread'), ('GET', '/api'), ('POST', '/actions'),
                             ('POST', '/examples/'), ('GET', '/events'), ('GET', '/tools/serve.py'), ('POST', '/api/missing/actions'),
                             ('GET', '/api/../tools/serve.py')]:
            with self.subTest(method=method, path=path):
                self.assertEqual(running.call(method, path, {} if method == 'POST' else None)[0], 404)
        self.assertTrue(all(api.state == 'stopped' for api in running.server.apis))


class FakeApiTest(unittest.TestCase):
    def test_an_api_that_does_not_start_gives_a_clear_error_with_its_command(self):
        api = serve.Api('broken', 'python3 tools/broken_server.py', [sys.executable, '-c', BROKEN])
        running = Running([api])
        self.addCleanup(running.close)
        status, body = running.call('GET', '/api/broken/events')
        self.assertEqual(status, 502)
        text = body.decode()
        self.assertIn('The broken API did not start: the fixture file is missing.', text)
        self.assertIn('Run it alone with this command', text)
        self.assertTrue(text.endswith('python3 tools/broken_server.py'), text)
        self.assertEqual(api.state, 'failed')
        listed = json.loads(running.call('GET', '/api/')[1])['apis']
        self.assertEqual(listed, [{'name': 'broken', 'path': '/api/broken/', 'state': 'failed', 'command': 'python3 tools/broken_server.py'}])

    def test_a_stream_goes_through_the_proxy_part_by_part(self):
        api = serve.Api('stream', 'python3 tools/stream_server.py', [sys.executable, '-c', STREAM])
        running = Running([api])
        self.addCleanup(running.close)
        connection = http.client.HTTPConnection('127.0.0.1', running.port, timeout=30)
        connection.request('GET', '/api/stream/events')
        response = connection.getresponse()
        started = time.monotonic()
        self.assertEqual(response.readline(), b'data: 1\n')
        # The first event comes before the pause of the API ends.
        self.assertLess(time.monotonic() - started, 2.5)
        response.read()
        connection.close()


class CommandTest(unittest.TestCase):
    def test_list_with_no_server_gives_each_api_as_stopped(self):
        port = free_port()
        result = subprocess.run([sys.executable, '-B', str(ROOT / 'tools' / 'serve.py'), '--list', '--port', str(port)],
                                capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
        lines = result.stdout.strip().splitlines()
        self.assertEqual(lines[0], 'No example server answers on port %d, so each API is stopped.' % port)
        rows = [line.split('\t') for line in lines[1:]]
        self.assertEqual([row[:3] for row in rows], [[api.name, api.path, 'stopped'] for api in serve.apis_from_index()])
        self.assertIn(['thread', '/api/thread/', 'stopped', 'python3 tools/thread_server.py'], rows)

    def test_list_gives_the_state_of_the_running_server(self):
        running = Running()
        self.addCleanup(running.close)
        running.call('POST', '/api/thread/actions', RENEW)
        out = io.StringIO()
        serve.list_apis(running.port, out)
        rows = [line.split('\t') for line in out.getvalue().strip().splitlines()]
        self.assertEqual({row[0]: row[2] for row in rows}, {api.name: 'running' if api.name == 'thread' else 'stopped'
                                                             for api in serve.apis_from_index()})

    @unittest.skipIf(os.name != 'posix', 'pgrep and signals of a POSIX system')
    def test_each_api_stops_when_the_server_gets_a_stop_signal(self):
        process = subprocess.Popen([sys.executable, '-B', str(ROOT / 'tools' / 'serve.py'), '--port', '0'],
                                   stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        try:
            url = process.stdout.readline().strip()
            port = int(url.split(':')[2].split('/')[0])
            connection = http.client.HTTPConnection('127.0.0.1', port, timeout=30)
            connection.request('POST', '/api/thread/actions', body=json.dumps(RENEW), headers={'Content-Type': 'application/json'})
            self.assertEqual(connection.getresponse().status, 200)
            connection.close()
            children = subprocess.run(['pgrep', '-P', str(process.pid)], capture_output=True, text=True).stdout.split()
            self.assertEqual(len(children), 1, children)
            child = int(children[0])
            process.send_signal(signal.SIGTERM)
            self.assertEqual(process.wait(20), 0)
            with self.assertRaises(ProcessLookupError):
                os.kill(child, 0)
        finally:
            if process.poll() is None:
                process.kill()
            process.communicate()


if __name__ == '__main__':
    unittest.main()
