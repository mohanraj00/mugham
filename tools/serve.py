#!/usr/bin/env python3
"""One local server for the examples and their fixture APIs, with the Python standard library only.

GET gives the files of src/, catalog/ and examples/ only. Each fixture API that an example needs is mounted on
/api/<name>/ of the same origin. The server starts an API the first time that a page asks for it, and it stops
each API when it stops. GET /api/ gives the list of the APIs and their states. Each other path gives 404.
The server listens on 127.0.0.1 only.

Do not use `python3 -m http.server` for the examples. Its queue holds 5 connections, and a browser
opens a new connection for each module of a page. The queue becomes full and some modules do not load.
"""
import argparse
import http.client
import json
from pathlib import Path
import re
import shlex
import signal
import subprocess
import sys
import threading
import time

# The README command has no -B option. Do not write a __pycache__ folder to the checkout.
sys.dont_write_bytecode = True
from thread_server import FileHandler, Server  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / 'examples' / 'examples.json'
DEFAULT_PORT = 8000
# The index page of the examples. The README quickstart starts there.
START = '/examples/'
PREFIX = '/api/'
# The needs field of examples/examples.json names a server script of tools/. serve.py runs only such a script,
# with the Python of serve.py. It never runs other text of the field.
SCRIPT = re.compile(r'^tools/([a-z][a-z_]*)_server\.py$')
# A server prints its URL on its first line. The port of that URL is the port of the API.
URL = re.compile(r'^http://127\.0\.0\.1:(\d+)/')
START_TIMEOUT = 10.0
STOP_TIMEOUT = 5.0
# The upload API discards a body up to 8 MB, so the proxy accepts that size. A larger body gives 413.
MAX_BODY = 8000000
READ_TIMEOUT = 300.0
CHUNK = 65536
REQUEST_HEADERS = ('Content-Type', 'Accept', 'X-Request-Id', 'X-File-Name', 'Last-Event-ID')
RESPONSE_HEADERS = ('Content-Type', 'Content-Length', 'Cache-Control', 'X-Content-Type-Options')
MAX_LOG = 4096


def mount_name(script):
    """The name of the mount of a server script, for example thread for tools/thread_server.py."""
    return SCRIPT.match(script).group(1).replace('_', '-')


class Api:
    """One fixture API: its name, its mount path, its command and its child process."""

    def __init__(self, name, needs, argv):
        self.name = name
        self.path = PREFIX + name + '/'
        self.needs = needs
        self.argv = list(argv)
        self.process = None
        self.port = None
        self.state = 'stopped'
        self.error = ''
        self.lock = threading.Lock()

    def ensure(self):
        """Start the API if it does not run. Gives its port, or None if the API did not start."""
        with self.lock:
            if self.process is not None and self.process.poll() is None:
                return self.port
            self.halt()
            self.state = 'starting'
            try:
                process = subprocess.Popen(self.argv, cwd=ROOT, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                           stderr=subprocess.PIPE, text=True)
            except OSError as error:
                return self.fail(str(error))
            self.process = process
            found = threading.Event()
            result = {}
            log = []

            # Two threads read the output of the API, so a full pipe never stops it.
            def read_out():
                with process.stdout as stream:
                    for line in stream:
                        match = URL.match(line.strip())
                        if match and 'port' not in result:
                            result['port'] = int(match.group(1))
                            found.set()

            def read_err():
                with process.stderr as stream:
                    for line in stream:
                        log.append(line)
                        while sum(len(item) for item in log) > MAX_LOG:
                            log.pop(0)

            threading.Thread(target=read_out, daemon=True).start()
            errors = threading.Thread(target=read_err, daemon=True)
            errors.start()
            deadline = time.monotonic() + START_TIMEOUT
            while not found.wait(0.05):
                if process.poll() is not None or time.monotonic() > deadline:
                    break
            if 'port' not in result:
                self.halt()
                # The error output ends when the process ends. Wait a short time for its last line.
                errors.join(1.0)
                lines = ''.join(log).strip().splitlines()
                return self.fail(lines[-1] if lines else 'the API printed no URL in %d s' % START_TIMEOUT)
            self.port = result['port']
            self.state = 'running'
            self.error = ''
            return self.port

    def fail(self, reason):
        self.state = 'failed'
        self.error = reason
        return None

    def stop(self):
        with self.lock:
            self.halt()
            if self.state != 'failed':
                self.state = 'stopped'

    def halt(self):
        process, self.process, self.port = self.process, None, None
        if process is None or process.poll() is not None:
            return
        process.terminate()
        try:
            process.wait(STOP_TIMEOUT)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()

    def message(self):
        return ('The %s API did not start: %s. Run it alone with this command, and open the URL that it prints: %s'
                % (self.name, self.error or 'no reason', self.needs))

    def record(self):
        return {'name': self.name, 'path': self.path, 'state': self.state, 'command': self.needs}


def apis_from_index(index=INDEX):
    """The fixture APIs of the needs fields of examples/examples.json, one for each server script, in order."""
    groups = json.loads(Path(index).read_text(encoding='utf-8'))['groups']
    found = {}
    for group in groups:
        for example in group.get('examples', []):
            needs = example.get('needs')
            if not needs:
                continue
            words = shlex.split(needs)
            scripts = [word for word in words if SCRIPT.match(word)]
            if len(scripts) != 1 or words[0] != 'python3':
                raise ValueError('needs must be one python3 command of a tools/*_server.py script: %r' % needs)
            script = scripts[0]
            if script in found:
                continue
            if not (ROOT / script).is_file():
                raise ValueError('the server script does not exist: %s' % script)
            found[script] = Api(mount_name(script), needs, [sys.executable, '-B', str(ROOT / script), '--port', '0'])
    return list(found.values())


class Handler(FileHandler):
    """The files of the examples, and a proxy to each mounted API."""

    def do_GET(self):
        if not self.host_ok():
            return self.send(403, b'', 'text/plain')
        path = self.path.split('?', 1)[0]
        if path == PREFIX:
            body = {'apis': [api.record() for api in self.server.apis]}
            return self.send(200, json.dumps(body).encode(), 'application/json')
        if path.startswith(PREFIX):
            return self.proxy('GET')
        return super().do_GET()

    def do_POST(self):
        if not self.host_ok():
            return self.send(403, b'', 'text/plain')
        return self.proxy('POST')

    def proxy(self, method):
        path, mark, query = self.path.partition('?')
        name, slash, rest = path[len(PREFIX):].partition('/') if path.startswith(PREFIX) else ('', '', '')
        api = next((item for item in self.server.apis if item.name == name and slash), None)
        if api is None:
            return self.send(404, b'', 'text/plain')
        # Only a page of this origin can send a request to an API.
        origin = self.headers.get('Origin')
        if origin is not None and origin != 'http://%s' % self.headers.get('Host', ''):
            return self.send(403, b'', 'text/plain')
        body = None
        if method == 'POST':
            try:
                size = int(self.headers.get('Content-Length', ''))
            except ValueError:
                return self.send(411, b'', 'text/plain')
            if size < 0 or size > MAX_BODY:
                self.close_connection = True
                return self.send(413, b'', 'text/plain')
            body = self.rfile.read(size)
        port = api.ensure()
        if port is None:
            return self.send(502, api.message().encode(), 'text/plain')
        # The API checks its own host name and origin, so the proxy gives the values of the API.
        host = '127.0.0.1:%d' % port
        headers = {'Host': host}
        for header in REQUEST_HEADERS:
            value = self.headers.get(header)
            if value is not None:
                headers[header] = value
        if origin is not None:
            headers['Origin'] = 'http://' + host
        if body is not None:
            headers['Content-Length'] = str(len(body))
        connection = http.client.HTTPConnection('127.0.0.1', port, timeout=READ_TIMEOUT)
        try:
            connection.request(method, '/' + rest + mark + query, body=body, headers=headers, encode_chunked=False)
            response = connection.getresponse()
        except (OSError, http.client.HTTPException):
            connection.close()
            return self.send(502, api.message().encode(), 'text/plain')
        try:
            self.send_response(response.status)
            for header in RESPONSE_HEADERS:
                value = response.getheader(header)
                if value is not None:
                    self.send_header(header, value)
            # A redirect of an API stays on this origin: only a path of the same origin goes to the page.
            location = response.getheader('Location')
            if location is not None and location.startswith('/') and not location.startswith('//'):
                self.send_header('Location', location)
            self.end_headers()
            # read1 gives each part when it comes, so the proxy does not hold a stream of server-sent events.
            while True:
                chunk = response.read1(CHUNK)
                if not chunk:
                    break
                self.wfile.write(chunk)
                self.wfile.flush()
        except (OSError, http.client.HTTPException):
            self.close_connection = True
        finally:
            connection.close()


class OneServer(Server):
    def __init__(self, address, handler, apis):
        self.apis = apis
        super().__init__(address, handler)

    def server_close(self):
        for api in self.apis:
            api.stop()
        super().server_close()


def make_server(port=0, apis=None):
    return OneServer(('127.0.0.1', port), Handler, apis_from_index() if apis is None else apis)


def list_apis(port, out=None):
    """Print each API, its path, its state and its command. The state comes from the server on the port."""
    out = out or sys.stdout
    records = None
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=2)
    try:
        connection.request('GET', PREFIX, headers={'Host': '127.0.0.1:%d' % port})
        response = connection.getresponse()
        if response.status == 200 and response.getheader('Content-Type', '').startswith('application/json'):
            records = json.loads(response.read())['apis']
            if not all(isinstance(record, dict) and all(isinstance(record.get(key), str) for key in ('name', 'path', 'state', 'command'))
                       for record in records):
                records = None
    except (OSError, ValueError, KeyError, TypeError, http.client.HTTPException):
        records = None
    finally:
        connection.close()
    if records is None:
        records = [api.record() for api in apis_from_index()]
        print('No example server answers on port %d, so each API is stopped.' % port, file=out)
    for record in records:
        print('%s\t%s\t%s\t%s' % (record['name'], record['path'], record['state'], record['command']), file=out)
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--port', type=int, help='the port, or 0 for a free port. The default is %d, or a free port if it is busy' % DEFAULT_PORT)
    parser.add_argument('--list', action='store_true', help='print each API, its path and its state on the server of the port, then stop')
    args = parser.parse_args(argv)
    if args.list:
        return list_apis(DEFAULT_PORT if args.port is None else args.port)
    try:
        server = make_server(DEFAULT_PORT if args.port is None else args.port)
    except OSError as error:
        if args.port is not None:
            print('The server cannot use port %d: %s. Choose a different port with the --port option.' % (args.port, error.strerror or error), file=sys.stderr)
            return 1
        server = make_server(0)

    # A stop signal stops the server in the same way as Ctrl+C, so each API also stops.
    def interrupt(signum, frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, interrupt)
    print('http://127.0.0.1:%d%s' % (server.server_address[1], START), flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == '__main__':
    sys.exit(main())
