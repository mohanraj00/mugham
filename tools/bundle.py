#!/usr/bin/env python3
"""Build or check the one-file kit from the tracked source."""
import argparse
import base64
from dataclasses import dataclass
import hashlib
import json
import os
from pathlib import Path
import posixpath
import re
import subprocess
import sys

import build

ENTRY = 'src/mugham.js'
MANIFEST = 'conformance/v1/manifest.json'
STYLES = ('src/tokens/tokens.css', 'src/styles/page.css')
DOCS = ('README.md', 'docs/guides/one-file.md')
TUTORIAL_DOC = 'examples/tutorial/README.md'
TUTORIAL_STARTER = 'examples/tutorial/starter/index.html'
TUTORIAL_CHECKPOINT = 'examples/tutorial/checkpoint.js'
# An earlier supported browser ignores the integrity values of an import map.
OPEN = ('Open it in Chrome or Edge 127, Firefox 138, Safari 18 or a later version. An earlier version can run the online'
        ' module without its integrity check.')
BLOCK = re.compile(r'(?<=<!-- one-file:start -->\n).*?(?=<!-- one-file:end -->)', re.S)
TUTORIAL_ASSETS = re.compile(r'  <!-- tutorial-assets:start -->\n.*?  <!-- tutorial-assets:end -->\n', re.S)
HAZARD = re.compile(r'</script|<!--', re.I | re.ASCII)
ESCAPE_HTML = re.compile(r'(\\*)<(?=/script|!--)', re.I | re.ASCII)
WORD = re.compile(r'[A-Za-z_$][\w$]*', re.ASCII)
NUMBER = re.compile(r'(?:0[xob][0-9a-f_]+|(?:[0-9][0-9_]*(?:\.[0-9_]*)?|\.[0-9][0-9_]*)(?:e[+-]?[0-9_]+)?)n?',
                    re.I | re.ASCII)
PUNCT = re.compile(r'\.\.\.|\?\.|\+\+|--|=>|[^\s]')
PREFIX_WORDS = set('await case delete do else in instanceof new of return throw typeof void yield'.split())
CONTROL = set('if while for with switch catch'.split())


class BundleError(Exception):
    """A source or release file does not meet a build rule."""


def quoted(value):
    return json.dumps(value, ensure_ascii=True).replace('<', r'\u003c')


def safe_text(value):
    # An odd last backslash already escapes the less-than sign. Keep the preceding pairs.
    return ESCAPE_HTML.sub(lambda match: '\\' * (len(match[1]) // 2 * 2) + r'\x3c', value)


def edited(source, edits):
    parts = []
    start = 0
    for first, end, value in sorted(edits):
        if first < start:
            raise BundleError('overlapping source edits')
        parts.extend((source[start:first], value))
        start = end
    return ''.join([*parts, source[start:]])


@dataclass
class Token:
    text: str
    start: int
    end: int
    depth: int
    kind: str


class Scan:
    """Find module tokens and protect literal text. Keep the rest of the source byte for byte."""

    def __init__(self, path, source, prefix):
        self.path = path
        self.source = source
        self.prefix = prefix
        self.pos = 0
        self.tokens = []
        self.comments = []
        self.edits = []
        self.code()
        self.tokens.append(Token('', len(source), len(source), 0, 'end'))

    def stop(self, message, pos=None):
        line = self.source.count('\n', 0, self.pos if pos is None else pos) + 1
        raise BundleError(f'{self.path}:{line}: {message}')

    def protect(self, start, kind, tagged=False):
        raw = self.source[start:self.pos]
        if not HAZARD.search(raw):
            return
        if kind == 'regex':
            pattern, flags = raw[1:].rsplit('/', 1)
            replacement = f'(new {self.prefix}regex({quoted(pattern)}, {quoted(flags)}))'
        elif tagged:
            self.stop('inline HTML text in a tagged template changes its raw value', start)
        elif kind == 'comment':
            replacement = HAZARD.sub(lambda match: r'\x3c' + match[0][1:], raw)
        else:
            replacement = safe_text(raw)
        self.edits.append((start, self.pos, replacement))

    def literal(self, kind):
        source = self.source
        start = self.pos
        end = source[start]
        in_class = False
        self.pos += 1
        while self.pos < len(source):
            char = source[self.pos]
            self.pos += 1
            if char == '\\':
                self.pos += 1
                if source[self.pos - 1:self.pos + 1] == '\r\n':
                    self.pos += 1
            elif char in '\r\n\u2028\u2029':
                break
            elif char == end and not in_class:
                if kind == 'regex':
                    while self.pos < len(source) and source[self.pos].isascii() and source[self.pos].isalpha():
                        self.pos += 1
                self.protect(start, kind)
                return
            elif kind == 'regex' and char in '[]':
                in_class = char == '['
        self.stop(f'unclosed {kind}', start)

    def template(self, depth, tagged):
        source = self.source
        start = raw = self.pos
        self.pos += 1
        while self.pos < len(source):
            char = source[self.pos]
            self.pos += 1
            if char == '\\':
                self.pos += 1
            elif char == '`':
                self.protect(raw, 'template', tagged)
                return
            elif char == '$' and source.startswith('{', self.pos):
                self.protect(raw, 'template', tagged)
                self.pos += 1
                self.code(depth + 1)
                raw = self.pos
        self.stop('unclosed template', start)

    def code(self, interpolation=0):
        source = self.source
        stack = []
        previous = ''
        operand = True
        while self.pos < len(source):
            start = self.pos
            char = source[start]
            depth = len(stack) + interpolation
            if char.isspace() or char == '\ufeff':
                self.pos += 1
                continue
            if source.startswith(('//', '/*'), start):
                if source[start + 1] == '/':
                    end = re.search(r'[\r\n\u2028\u2029]', source[start + 2:])
                    self.pos = start + 2 + end.start() if end else len(source)
                else:
                    end = source.find('*/', start + 2)
                    if end < 0:
                        self.stop('unclosed comment')
                    self.pos = end + 2
                self.protect(start, 'comment')
                self.comments.append((start, self.pos))
                continue
            if char == '}' and interpolation and not stack:
                self.pos += 1
                return
            kind = 'punct'
            if char in "'\"":
                kind = 'string'
                self.literal(kind)
            elif char == '`':
                kind = 'template'
                self.template(depth, not operand)
            elif char == '/' and operand:
                kind = 'regex'
                self.literal(kind)
            else:
                match = WORD.match(source, start) or NUMBER.match(source, start)
                if match:
                    kind = 'word' if WORD.fullmatch(match[0]) else 'number'
                else:
                    match = PUNCT.match(source, start)
                self.pos = match.end()

            value = source[start:self.pos]
            if kind == 'template':
                value = '`'
            self.tokens.append(Token(value, start, self.pos, depth, kind))
            if kind == 'word':
                operand = value in PREFIX_WORDS and previous not in ('.', '?.')
            elif kind != 'punct':
                operand = False
            elif value in ('(', '[', '{'):
                # A slash can start a statement after a control condition or a block.
                block = value == '{' and (not previous or previous in (';', ')', '=>', 'else', 'try', 'finally', 'do', '{'))
                stack.append((value, block or (value == '(' and previous in CONTROL)))
                operand = True
            elif value in (')', ']', '}'):
                if not stack or stack[-1][0] != {')': '(', ']': '[', '}': '{'}[value]:
                    self.stop('unmatched ' + value, start)
                _, operand = stack.pop()
            elif value not in ('++', '--'):
                operand = value not in ('.', '?.')
            if value == '<' and HAZARD.match(source, start):
                self.edits.append((self.pos, self.pos, ' '))
            previous = value
        if stack or interpolation:
            self.stop('unclosed expression')


@dataclass
class Reference:
    path: str | None
    name: str


class Module:
    """Read the named module declarations. Keep imports in their source order."""

    def __init__(self, scan):
        self.scan = scan
        self.tokens = sorted(scan.tokens, key=lambda token: token.start)
        self.pos = 0
        self.form = ''
        self.imports = {}
        self.exports = {}
        self.dependencies = {}
        self.edits = list(scan.edits)
        while self.peek():
            word = self.peek()
            token = self.tokens[self.pos]
            previous = self.tokens[self.pos - 1].text if self.pos else ''
            if word == 'mughamKit' and token.kind == 'word':
                scan.stop('mughamKit is reserved for the inline namespace', token.start)
            if word in ('import', 'export') and previous not in ('.', '?.') and self.peek(1) != ':':
                if not token.depth:
                    self.form = word
                    self.declaration()
                    continue
                if word == 'import' and self.peek(1) in ('(', '.'):
                    scan.stop('unsupported import form', token.start)
            if word == 'await' and not token.depth and previous not in ('.', '?.'):
                scan.stop('unsupported top-level await', token.start)
            self.pos += 1

    def peek(self, offset=0):
        index = self.pos + offset
        return self.tokens[index].text if index < len(self.tokens) else ''

    def take(self, expected=None, kind=None):
        value = self.peek()
        token = self.tokens[self.pos]
        if not value or (expected is not None and value != expected) or (kind and token.kind != kind):
            self.scan.stop(f'unsupported {self.form} form near {value!r}', token.start)
        self.pos += 1
        return value

    def path(self, suffix):
        spec = self.take(kind='string')[1:-1]
        path = posixpath.normpath(posixpath.join(posixpath.dirname(self.scan.path), spec))
        if not spec.startswith(('./', '../')) or not path.startswith(('src/', 'catalog/')):
            self.scan.stop(f'path outside src/ and catalog/: {spec}', self.tokens[self.pos - 1].start)
        if not re.fullmatch(r'[A-Za-z0-9_./-]+', spec) or not path.endswith(suffix):
            self.scan.stop(f'unsupported {self.form} path: {spec}', self.tokens[self.pos - 1].start)
        self.dependencies[path] = None
        return path

    def names(self):
        names = []
        self.take('{')
        while self.peek() != '}':
            name = self.take(kind='word')
            alias = name
            if self.peek() == 'as':
                self.take('as')
                alias = self.take(kind='word')
            names.append((name, alias))
            if self.peek() != ',':
                break
            self.take(',')
        self.take('}')
        return names

    def add(self, name, reference):
        bindings = self.imports if self.form == 'import' else self.exports
        if name in bindings:
            self.scan.stop(f'duplicate {self.form} {name}', self.tokens[self.pos - 1].start)
        bindings[name] = reference

    def declaration(self):
        first = self.pos
        start = self.tokens[first]
        self.take(self.form)
        if self.peek() == '{':
            names = self.names()
            path = None
            if self.form == 'import' or self.peek() == 'from':
                self.take('from')
                path = self.path('.js')
            self.take(';')
            for name, alias in names:
                self.add(alias, Reference(path, name))
        elif self.form == 'import':
            local = self.take(kind='word')
            self.take('from')
            path = self.path('.json')
            for word in ('with', '{', 'type', ':'):
                self.take(word)
            attribute = self.take(kind='string')
            if attribute[1:-1] != 'json':
                self.scan.stop('unsupported import attribute', self.tokens[self.pos - 1].start)
            self.take('}')
            self.take(';')
            self.add(local, Reference(path, 'default'))
        else:
            declaration = self.take(kind='word')
            if declaration == 'async':
                declaration = self.take('function')
            if declaration not in ('const', 'class', 'function'):
                self.scan.stop(f'unsupported export form: {declaration}', start.start)
            name = self.take(kind='word')
            self.add(name, Reference(None, name))
            if declaration == 'const':
                # Find each additional name in a const declaration.
                self.take('=')
                for index in range(self.pos, len(self.tokens) - 1):
                    token = self.tokens[index]
                    if token.depth:
                        continue
                    if token.text == ';':
                        break
                    if token.text == ',':
                        self.pos = index + 1
                        name = self.take(kind='word')
                        self.take('=')
                        self.add(name, Reference(None, name))
                self.pos = first + 1
            self.edits.append((start.start, start.end, ''))
            return
        end = self.tokens[self.pos - 1].end
        cursor = start.start
        for comment, after in self.scan.comments:
            if cursor <= comment < end:
                self.erase(cursor, comment)
                cursor = after
        self.erase(cursor, end)

    def erase(self, start, end):
        self.edits.append((start, end, '\n' * self.scan.source.count('\n', start, end)))

    def body(self, bindings):
        imports = [f'const {name} = {bindings[ref.path] if ref.path.endswith(".json") else self.value(ref, bindings)};'
                   for name, ref in self.imports.items()]
        values = [f'[{quoted(name)}]: {self.value(ref, bindings)}' for name, ref in self.exports.items()]
        body = edited(self.scan.source, self.edits)
        return '\n'.join(['(() => {', *imports, body, 'return { ' + ', '.join(values) + ' };', '})();'])

    @staticmethod
    def value(ref, bindings):
        return ref.name if ref.path is None else f'{bindings[ref.path]}[{quoted(ref.name)}]'


class Tracked:
    """Read only files that Git tracks, with the same path checks as the archive build."""

    def __init__(self, root, inputs):
        self.root = root
        self.names = set(build.tracked_files(root, inputs))

    def read(self, name):
        if name not in self.names:
            raise BundleError(name + ' is not tracked by Git')
        return build.checked_path(self.root, name).read_bytes()

    def text(self, name):
        return self.read(name).decode('utf-8')


def javascript(files):
    sources = {}
    modules = {}
    active = []
    prefix = '__mugham_'

    def visit(path):
        if path in active:
            raise BundleError('module cycle: ' + ' -> '.join([*active, path]))
        if path in sources:
            return
        active.append(path)
        source = files.text(path)
        if path.endswith('.json'):
            json.loads(source)
        else:
            module = Module(Scan(path, source, prefix))
            modules[path] = module
            for other in module.dependencies:
                visit(other)
            for ref in [*module.imports.values(), *module.exports.values()]:
                if ref.path in modules and ref.name not in modules[ref.path].exports:
                    raise BundleError(f'{path}: {ref.path} does not export {ref.name}')
        sources[path] = source
        active.pop()

    visit(ENTRY)
    while any(prefix in source for source in sources.values()):
        prefix += '_'
    if prefix != '__mugham_':
        modules = {path: Module(Scan(path, sources[path], prefix)) for path in modules}

    bindings = {path: prefix + str(index) for index, path in enumerate(sources)}
    parts = ['const mughamKit = (() => {']
    if any(f'new {prefix}regex(' in value for module in modules.values() for _, _, value in module.edits):
        parts.append(f'const {prefix}regex = /(?:)/.constructor;')
    for path, source in sources.items():
        body = modules[path].body(bindings) if path in modules else f'JSON.parse({quoted(source)});'
        parts.extend((f'// {path}', f'const {bindings[path]} = {body}'))
    parts.extend((f'return {bindings[ENTRY]};', '})();'))
    for index, name in enumerate(modules[ENTRY].exports):
        local = f'{prefix}export{index}'
        parts.extend((f'const {local} = mughamKit[{quoted(name)}];', f'export {{ {local} as {name} }};'))
    result = '\n'.join(parts) + '\n'
    if HAZARD.search(result):
        raise BundleError('the JavaScript still contains inline HTML text')
    return result


def version(files):
    manifest = json.loads(files.text(MANIFEST))
    value = manifest.get('kit') if isinstance(manifest, dict) else None
    if not isinstance(value, str) or not build.RELEASE.fullmatch(value):
        raise BundleError(MANIFEST + ' must name one kit release')
    return value


def assets(root):
    files = Tracked(root, ['src', 'catalog', MANIFEST])
    header = 'mugham ' + version(files) + ' | Apache-2.0'
    style = '\n'.join(files.text(path).rstrip('\n') for path in STYLES)
    return {
        'mugham.js': ('// ' + header + '\n' + javascript(files)).encode('utf-8'),
        'mugham.css': ('/* ' + header + ' */\n' + style + '\n').encode('utf-8'),
    }


def write_assets(out, files):
    out.mkdir(parents=True, exist_ok=True)
    for name, data in files.items():
        (out / name).write_bytes(data)


def integrity_value(data):
    return 'sha256-' + base64.b64encode(hashlib.sha256(data).digest()).decode('ascii')


def include(base, files):
    integrity = {name: integrity_value(data) for name, data in files.items()}
    module = base + '/mugham.js'
    import_map = json.dumps({'imports': {'mugham': module}, 'integrity': {module: integrity['mugham.js']}}, indent=2)
    return f'''Save this page as `loan.html`. {OPEN}

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Library loan</title>
<link rel="stylesheet" href="{base}/mugham.css"
  integrity="{integrity['mugham.css']}" crossorigin="anonymous">
<main></main>
<script type="importmap">
{import_map}
</script>
<script type="module">
import {{ defineComponents, mount, onAction }} from 'mugham';
defineComponents();
const card = mount('card', {{ title: 'Field guide to moss' }}, {{
  actor: {{ type: 'agent', id: 'loan-helper' }}, parent: document.querySelector('main')
}});
onAction(card, (tool) => ({{ ok: tool === 'loan.renew', message: 'The service processed the request.' }}));
mount('action-button', {{ label: 'Renew' }}, {{
  parent: card, slot: 'actions', action: {{ tool: 'loan.renew', label: 'Renew' }}
}});
</script>
</html>
```

'''


def tutorial_page(base, files, starter, checkpoint):
    """Replace the local asset declarations with the checked release URLs."""
    imports = {'mugham': base + '/dist/mugham.js', 'tutorial-checkpoint': base + '/' + TUTORIAL_CHECKPOINT}
    integrity = {imports['mugham']: integrity_value(files['mugham.js']),
                 imports['tutorial-checkpoint']: integrity_value(checkpoint)}
    import_map = json.dumps({'imports': imports, 'integrity': integrity}, indent=2)
    declarations = f'''  <link rel="stylesheet" href="{base}/dist/mugham.css"
    integrity="{integrity_value(files['mugham.css'])}" crossorigin="anonymous">
  <script type="importmap">
{import_map}
  </script>
'''
    before, start, rest = starter.partition('<head>')
    head, end, body = rest.partition('</head>')
    start_marker = '<!-- tutorial-assets:start -->'
    end_marker = '<!-- tutorial-assets:end -->'
    result, count = TUTORIAL_ASSETS.subn(lambda _: declarations, head)
    if not start or not end or count != 1 or starter.count(start_marker) != 1 or starter.count(end_marker) != 1:
        raise BundleError(TUTORIAL_STARTER + ' must have one asset block in the head')
    return before + start + result + end + body


def release_files(root, files, *, prepare=False, required=False):
    dist = root / 'dist'
    if not prepare and not dist.is_symlink() and not dist.exists():
        if required:
            raise BundleError('dist/ is missing. Run tools/bundle.py --prepare-release before the tag.')
        return
    if dist.is_symlink() or (dist.exists() and not dist.is_dir()):
        raise BundleError('dist/ must be a directory at its path in the checkout')
    tracked = Tracked(root, [MANIFEST, *DOCS, TUTORIAL_DOC, TUTORIAL_STARTER, TUTORIAL_CHECKPOINT,
                             *([] if prepare else ['dist'])])
    release = version(tracked)
    manifest = {'format': 1, 'kit': release, 'files': {name: hashlib.sha256(data).hexdigest() for name, data in files.items()}}
    outputs = {**files, 'manifest.json': (json.dumps(manifest, indent=2, sort_keys=True) + '\n').encode('utf-8')}
    if dist.exists() and set(path.name for path in dist.iterdir()) - outputs.keys():
        raise BundleError('dist/ contains extra files')
    base = f'https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v{release}'
    blocks = dict.fromkeys(DOCS, include(base + '/dist', files))
    starter = tutorial_page(base, files, tracked.text(TUTORIAL_STARTER), tracked.read(TUTORIAL_CHECKPOINT))
    blocks[TUTORIAL_DOC] = f'Save this page as `loan-desk.html`. {OPEN}\n\n```html\n{starter}```\n\n'
    docs = {}
    for name, content in blocks.items():
        source = tracked.text(name)
        if len(BLOCK.findall(source)) != 1 or source.count('<!-- one-file:start -->') != 1 or source.count('<!-- one-file:end -->') != 1:
            raise BundleError(name + ' must have one marked block')
        docs[name] = BLOCK.sub(lambda _: content, source)
        if not prepare and docs[name] != source:
            raise BundleError(name + ': the marked block differs from the release files')
    if prepare:
        for name in outputs:
            path = dist / name
            if path.is_symlink() or (path.exists() and not path.is_file()):
                raise BundleError(f'dist/{name} must be a regular file')
        write_assets(dist, outputs)
        for name, source in docs.items():
            build.checked_path(root, name).write_text(source, encoding='utf-8')
    else:
        for name, data in outputs.items():
            if tracked.read('dist/' + name) != data:
                raise BundleError(f'dist/{name} differs from the source')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--out', type=Path, help='build into an empty directory')
    mode.add_argument('--check', action='store_true', help='compare two builds and check dist/ if present')
    mode.add_argument('--require-release', action='store_true', help='compare two builds and require the checked release files')
    mode.add_argument('--prepare-release', action='store_true', help='write dist/ and the marked blocks')
    args = parser.parse_args()
    try:
        root = build.ROOT
        files = assets(root)
        if args.out is not None:
            dist = root / 'dist'
            outputs = (Path(os.path.abspath(args.out)), args.out.resolve())
            if any(directory in (out, *out.parents) for directory in (dist, dist.resolve()) for out in outputs):
                raise BundleError('use --prepare-release to write dist/')
            if args.out.exists() and (not args.out.is_dir() or any(args.out.iterdir())):
                raise BundleError('the output directory must be empty')
            write_assets(args.out, files)
        elif args.prepare_release:
            release_files(root, files, prepare=True)
        else:
            if files != assets(root):
                raise BundleError('two builds give different bytes')
            release_files(root, files, required=args.require_release)
            print('bundle: two builds give the same bytes')
    except (BundleError, OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f'bundle: {error}\n')


if __name__ == '__main__':
    sys.exit(main())
