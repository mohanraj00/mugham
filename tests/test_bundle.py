"""Check the supported module forms and the release files."""
import base64
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import bundle


class BundleTests(unittest.TestCase):
    RELEASE_URL = 'https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.3.0'
    STARTER = '''<!doctype html>
<html lang="en">
<head>
  <title>Loan desk</title>
  <!-- tutorial-assets:start -->
  <script type="importmap">{"imports":{"mugham":"/src/mugham.js"}}</script>
  <!-- tutorial-assets:end -->
</head>
<body>
<main>Loan desk</main>
<script type="module">
import 'tutorial-checkpoint';
</script>
</body>
</html>
'''
    CHECKPOINT = 'export const step = 1;\n'

    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.git('init', '-q')
        self.put('conformance/v1/manifest.json', '{"kit":"1.3.0"}')
        self.put('src/tokens/tokens.css', ':root { --size: 2px; }')
        self.put('src/styles/page.css', 'body { margin: 0; }')

    def git(self, *args):
        subprocess.run(['git', '-C', str(self.root), *args], check=True, capture_output=True)

    def put(self, name, source, tracked=True):
        file = self.root / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(source, encoding='utf-8')
        if tracked:
            self.git('add', '--', name)
        return file

    def put_release_docs(self):
        for name in (*bundle.DOCS, bundle.TUTORIAL_DOC):
            self.put(name, 'Before\n<!-- one-file:start -->\nUse 1.2.1.\n<!-- one-file:end -->\nAfter\n')
        self.put(bundle.TUTORIAL_STARTER, self.STARTER)
        self.put(bundle.TUTORIAL_CHECKPOINT, self.CHECKPOINT)

    def test_graph_and_literals(self):
        self.put('catalog/data.json', '{"label":"</ScRiPt><!--"}')
        self.put('src/dep.js', """
import data from '../catalog/data.json' with { type: 'json' };
const local = data.label;
export { local as label };
""")
        self.put('src/mugham.js', r"""
import { /* import, export and from */ label as other } from './dep.js';
// import { a } from './absent.js';
const local = 'export from import';
const pattern = /[import]export from/;
const template = `export { from } ${other} import './absent.js';`;
const inline = `</sCRipt>${`<!--`}`;
const escaped = '\</SCRIPT>';
export { local, other, template, pattern, inline, escaped };
""")
        self.put('src/unused.js', 'export default 5;')
        first = bundle.assets(self.root)
        self.assertEqual(first, bundle.assets(self.root))
        script = first['mugham.js'].decode()
        for value in ("// import { a } from './absent.js';", "/* import, export and from */", "'export from import'",
                      '/[import]export from/', "`export { from } ${other} import './absent.js';`"):
            self.assertIn(value, script)
        self.assertNotIn('</script', script.lower())
        self.assertNotIn('<!--', script)
        self.assertIn('Apache-2.0', script.splitlines()[0])
        self.assertIn('1.3.0', script.splitlines()[0])
        self.assertIn(b':root { --size: 2px; }\nbody', first['mugham.css'])

    def test_unsafe_raw_text_is_refused(self):
        self.put('src/mugham.js', 'export const raw = String.raw`</script`;')
        with self.assertRaisesRegex(bundle.BundleError, 'tagged template.*raw value'):
            bundle.assets(self.root)

    def test_unsupported_forms(self):
        for source in ("import './dep.js';", "import * as d from './dep.js';",
                       "import defaultBinding from './dep.js';", "export * from './dep.js';",
                       "export default 3;", "export let count = 1;",
                       "const result = `${import('./dep.js')}`;", 'const url = import.meta.url;',
                       "import { a } from './dep.js' with { type: 'json' };"):
            with self.subTest(source=source):
                self.put('src/mugham.js', source)
                with self.assertRaisesRegex(bundle.BundleError, r'src/mugham\.js:.*unsupported (import|export)'):
                    bundle.assets(self.root)

    def test_invalid_graph(self):
        self.put('src/mugham.js', "export { name } from './dep.js';")
        self.put('src/dep.js', "export { name } from './mugham.js';")
        with self.assertRaisesRegex(bundle.BundleError, 'cycle.*mugham.js.*dep.js.*mugham.js'):
            bundle.assets(self.root)
        self.put('src/dep.js', 'export const name = 1;')
        self.put('src/mugham.js', "export { name, name } from './dep.js';")
        with self.assertRaisesRegex(bundle.BundleError, 'duplicate export name'):
            bundle.assets(self.root)
        self.put('src/mugham.js', "export { absent } from './dep.js';")
        with self.assertRaisesRegex(bundle.BundleError, 'does not export absent'):
            bundle.assets(self.root)
        self.put('src/mugham.js', "export { name } from './untracked.js';")
        self.put('src/untracked.js', "export const name = 'secret';", tracked=False)
        with self.assertRaisesRegex(bundle.BundleError, 'untracked.js.*not tracked'):
            bundle.assets(self.root)
        self.put('outside.js', 'export const name = 1;')
        self.put('src/mugham.js', "export { name } from '../outside.js';")
        with self.assertRaisesRegex(bundle.BundleError, 'outside src/ and catalog/'):
            bundle.assets(self.root)
        self.put('src/mugham.js', "export { name } from '../../src/dep.js';")
        with self.assertRaisesRegex(bundle.BundleError, 'outside src/ and catalog/'):
            bundle.assets(self.root)

    def test_tracked_link(self):
        self.put('src/mugham.js', "export { name } from './dep.js';")
        path = self.put('src/dep.js', 'export const name = 1;')
        target = self.put('src/secret.js', 'export const name = 2;', tracked=False)
        path.unlink()
        path.symlink_to(target)
        with self.assertRaisesRegex(SystemExit, 'not a regular file: src/dep.js'):
            bundle.assets(self.root)

    def test_release_preparation_and_check(self):
        self.put('src/mugham.js', 'export const value = 1;')
        self.put_release_docs()
        files = bundle.assets(self.root)
        bundle.release_files(self.root, files)
        with self.assertRaisesRegex(bundle.BundleError, 'dist/ is missing'):
            bundle.release_files(self.root, files, required=True)
        bundle.release_files(self.root, files, prepare=True)
        with self.assertRaisesRegex(bundle.BundleError, 'dist/mugham.js.*not tracked'):
            bundle.release_files(self.root, files, required=True)
        self.git('add', 'dist')
        bundle.release_files(self.root, files, required=True)
        for name in bundle.DOCS:
            doc = (self.root / name).read_text()
            self.assertTrue(doc.startswith('Before\n'))
            self.assertTrue(doc.endswith('After\n'))
            self.assertEqual(bundle.BLOCK.findall(doc), [bundle.include(
                'https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.3.0/dist', files)])
        self.check_import_map(bundle.include('http://127.0.0.1:8145/files', files),
                              'http://127.0.0.1:8145/files', files)
        path = self.root / bundle.DOCS[0]
        path.write_text(path.read_text().replace('sha256-', 'sha256-X', 1))
        with self.assertRaisesRegex(bundle.BundleError, 'marked block differs'):
            bundle.release_files(self.root, files)
        bundle.release_files(self.root, files, prepare=True)
        manifest = self.root / 'dist/manifest.json'
        self.assertEqual(json.loads(manifest.read_text())['kit'], '1.3.0')
        (self.root / 'dist/mugham.js').write_bytes(files['mugham.js'] + b' ')
        with self.assertRaisesRegex(bundle.BundleError, 'dist/mugham.js differs'):
            bundle.release_files(self.root, files)

    def test_tutorial_release_checks_pinned_files_and_keeps_the_application(self):
        self.put('src/mugham.js', 'export const value = 1;')
        self.put_release_docs()
        files = bundle.assets(self.root)
        bundle.release_files(self.root, files, prepare=True)
        self.git('add', 'dist')
        bundle.release_files(self.root, files)
        doc = (self.root / bundle.TUTORIAL_DOC).read_text()
        self.assertTrue(doc.startswith('Before\n'))
        self.assertTrue(doc.endswith('After\n'))
        self.assertIn('Save this page as `loan-desk.html`. ' + bundle.OPEN, doc)
        page = re.search(r'^```html\n(.*?)^```$', doc, re.M | re.S)[1]
        self.assertEqual(page.split('</head>')[1], self.STARTER.split('</head>')[1])
        self.assertIn('<title>Loan desk</title>', page)
        self.assertNotIn('/src/mugham.js', page)
        self.assertNotIn('tutorial-assets', page)
        import_map = json.loads(re.search(r'<script type="importmap">(.*?)</script>', page, re.S)[1])
        module = self.RELEASE_URL + '/dist/mugham.js'
        checkpoint = self.RELEASE_URL + '/examples/tutorial/checkpoint.js'
        sheet = self.RELEASE_URL + '/dist/mugham.css'

        def sri(data):
            return 'sha256-' + base64.b64encode(hashlib.sha256(data).digest()).decode('ascii')

        self.assertEqual(import_map, {
            'imports': {'mugham': module, 'tutorial-checkpoint': checkpoint},
            'integrity': {module: sri(files['mugham.js']), checkpoint: sri(self.CHECKPOINT.encode())},
        })
        self.assertIn(f'href="{sheet}"\n    integrity="{sri(files["mugham.css"])}" crossorigin="anonymous"', page)

        self.put(bundle.TUTORIAL_CHECKPOINT, 'export const step = 2;\n')
        with self.assertRaisesRegex(bundle.BundleError, 'examples/tutorial/README.md: the marked block differs'):
            bundle.release_files(self.root, files)
        bundle.release_files(self.root, files, prepare=True)
        bundle.release_files(self.root, files)
        for name, data in files.items():
            self.assertEqual((self.root / 'dist' / name).read_bytes(), data)

    def test_tutorial_assets_must_be_in_the_head(self):
        block = re.search(r'  <!-- tutorial-assets:start -->.*?  <!-- tutorial-assets:end -->\n', self.STARTER, re.S)[0]
        template = self.STARTER.replace(block, '')
        files = {'mugham.js': b'', 'mugham.css': b''}
        for starter in [template, template.replace('<head>', block + '<head>'),
                        template.replace('<body>\n', '<body>\n' + block)]:
            with self.subTest(starter=starter), self.assertRaisesRegex(bundle.BundleError, 'one asset block in the head'):
                bundle.tutorial_page(self.RELEASE_URL, files, starter, self.CHECKPOINT.encode())

    def check_import_map(self, block, base, files):
        url = base + '/mugham.js'
        integrity = {base + '/' + name: 'sha256-' + base64.b64encode(hashlib.sha256(data).digest()).decode()
                     for name, data in files.items()}
        match = re.search(r'<script type="importmap">\s*(.*?)\s*</script>\s*<script type="module">', block, re.S)
        self.assertIsNotNone(match)
        self.assertEqual(json.loads(match[1]), {'imports': {'mugham': url}, 'integrity': {url: integrity[url]}})
        self.assertIn("import { defineComponents, mount, onAction } from 'mugham';", block)
        self.assertNotRegex(block, r'<script[^>]*\bsrc=')
        self.assertIn(f'href="{base}/mugham.css"\n  integrity="{integrity[base + "/mugham.css"]}" crossorigin="anonymous"', block)
