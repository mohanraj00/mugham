"""Tests of tools/build.py. Each expected result comes from docs/decisions/0001-build-tools.md.

The expected results of the conformance archive come from docs/decisions/0008-stable-contract.md, section 3.
"""
import hashlib
import posixpath
import re
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import shutil
import tarfile
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import build  # noqa: E402


def git(root, *args):
    subprocess.run(['git', '-C', str(root), *args], check=True, capture_output=True)


class BuildTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / 'repo'
        (self.root / 'src/kit').mkdir(parents=True)
        (self.root / 'catalog').mkdir()
        (self.root / 'LICENSE').write_text('License text.\n')
        (self.root / 'src/kit/b.js').write_text('export const b = 2;\n')
        (self.root / 'src/kit/a.js').write_text('export const a = 1;\n')
        (self.root / 'catalog/card.json').write_text('{"name": "card"}\n')
        (self.root / 'src/untracked.js').write_text('not in git\n')
        (self.root / 'conformance/v1/catalog').mkdir(parents=True)
        (self.root / 'conformance/run.py').write_text('print(1)\n')
        (self.root / 'conformance/v1/catalog/fills.json').write_text('{"cases": []}\n')
        (self.root / 'conformance/untracked.json').write_text('not in git\n')
        self.write_set_manifest()
        git(self.root, 'init', '-q')
        git(self.root, 'add', 'LICENSE', 'src/kit', 'catalog', 'conformance/run.py', 'conformance/v1')

    def tearDown(self):
        self.tmp.cleanup()

    def out(self, name):
        return Path(self.tmp.name) / name

    def write_set_manifest(self, kit='1.2.3', files=None):
        if files is None:
            data = (self.root / 'conformance/v1/catalog/fills.json').read_bytes()
            files = {'catalog/fills.json': hashlib.sha256(data).hexdigest()}
        manifest = {'format': 1, 'set': 1, 'kit': kit, 'files': files}
        (self.root / 'conformance/v1/manifest.json').write_text(json.dumps(manifest))

    def test_two_builds_give_the_same_bytes(self):
        first = build.build(self.root, self.out('one'), epoch=1700000000)
        os.utime(self.root / 'src/kit/a.js', (1, 1))
        second = build.build(self.root, self.out('two'), epoch=1700000000)
        self.assertEqual(first.read_bytes(), second.read_bytes())

    def test_only_tracked_files_in_sorted_order(self):
        archive = build.build(self.root, self.out('one'), epoch=0)
        with tarfile.open(archive) as tar:
            names = tar.getnames()
        self.assertEqual(names, ['mugham/LICENSE', 'mugham/catalog/card.json', 'mugham/manifest.json',
                                 'mugham/src/kit/a.js', 'mugham/src/kit/b.js'])

    def test_fixed_metadata(self):
        archive = build.build(self.root, self.out('one'), epoch=1234)
        with tarfile.open(archive) as tar:
            for member in tar.getmembers():
                self.assertEqual((member.uid, member.gid, member.uname, member.gname), (0, 0, '', ''))
                self.assertEqual((member.mode, member.mtime), (0o644, 1234))

    def test_manifest_has_the_sha256_of_each_file(self):
        archive = build.build(self.root, self.out('one'), epoch=0)
        with tarfile.open(archive) as tar:
            manifest = json.load(tar.extractfile('mugham/manifest.json'))
        self.assertEqual(sorted(manifest['files']), ['LICENSE', 'catalog/card.json', 'src/kit/a.js', 'src/kit/b.js'])
        self.assertEqual(manifest['files']['src/kit/a.js'], hashlib.sha256(b'export const a = 1;\n').hexdigest())

    def test_a_source_change_changes_the_bytes(self):
        first = build.build(self.root, self.out('one'), epoch=0).read_bytes()
        (self.root / 'src/kit/a.js').write_text('export const a = 3;\n')
        second = build.build(self.root, self.out('two'), epoch=0).read_bytes()
        self.assertNotEqual(first, second)

    def test_check_passes_for_a_clean_tree(self):
        self.assertEqual(build.check(self.root, epoch=0, stream=io.StringIO()), 0)

    def test_check_fails_and_keeps_both_archives_if_the_bytes_differ(self):
        real = build.build
        calls = []

        def unstable(root, out, epoch):
            calls.append(out)
            return real(root, out, epoch + len(calls))
        stream = io.StringIO()
        try:
            build.build = unstable
            self.assertEqual(build.check(self.root, epoch=0, stream=stream), 1)
        finally:
            build.build = real
        report = json.loads(stream.getvalue())
        self.assertFalse(report['passed'])
        # Two archives of each build: the kit and the conformance set.
        self.assertEqual(len(report['kept']), 4)
        for path in report['kept']:
            self.assertTrue(Path(path).is_file())
        shutil.rmtree(Path(report['kept'][0]).parents[1])

    def test_the_conformance_set_is_a_second_archive_with_the_kit_release_in_its_name(self):
        kit, archive = build.build_all(self.root, self.out('one'), epoch=1234)
        self.assertEqual((kit.name, archive.name), ('mugham.tar', 'mugham-conformance-1.2.3.tar'))
        with tarfile.open(archive) as tar:
            self.assertEqual(tar.getnames(), ['conformance/run.py', 'conformance/v1/catalog/fills.json',
                                              'conformance/v1/manifest.json'])
            for member in tar.getmembers():
                self.assertEqual((member.uid, member.gid, member.uname, member.gname), (0, 0, '', ''))
                self.assertEqual((member.mode, member.mtime), (0o644, 1234))
        # The kit archive does not contain the conformance set (decision 0004).
        with tarfile.open(kit) as tar:
            self.assertFalse([name for name in tar.getnames() if 'conformance' in name])

    def test_two_builds_of_the_conformance_set_give_the_same_bytes(self):
        first = build.build_set(self.root, self.out('one'), epoch=1700000000)
        os.utime(self.root / 'conformance/run.py', (1, 1))
        second = build.build_set(self.root, self.out('two'), epoch=1700000000)
        self.assertEqual(first.read_bytes(), second.read_bytes())

    def test_check_gives_the_digests_of_the_two_archives(self):
        stream = io.StringIO()
        self.assertEqual(build.check(self.root, epoch=0, stream=stream), 0)
        report = json.loads(stream.getvalue())
        self.assertEqual(report['archives'], ['mugham.tar', 'mugham-conformance-1.2.3.tar'])
        self.assertEqual(report['conformance_sha256'][0], report['conformance_sha256'][1])
        self.assertNotEqual(report['conformance_sha256'][0], report['sha256'][0])

    def test_a_manifest_that_is_not_current_stops_the_build(self):
        (self.root / 'conformance/v1/catalog/fills.json').write_text('{"cases": [1]}\n')
        with self.assertRaisesRegex(SystemExit, 'the manifest does not agree with the tracked files of its set'):
            build.build_set(self.root, self.out('one'), epoch=0)
        self.write_set_manifest(files={})
        with self.assertRaisesRegex(SystemExit, 'the manifest does not agree with the tracked files of its set'):
            build.build_set(self.root, self.out('two'), epoch=0)

    def test_a_manifest_with_no_kit_release_stops_the_build(self):
        for kit in ('1.2', '01.2.3', '1.2.3-rc.1', '../x', None):
            with self.subTest(kit=kit):
                self.write_set_manifest(kit=kit)
                with self.assertRaisesRegex(SystemExit, 'do not give one kit release'):
                    build.build_set(self.root, self.out('one'), epoch=0)

    def test_a_conformance_set_with_no_manifest_stops_the_build(self):
        git(self.root, 'rm', '-q', '--cached', 'conformance/v1/manifest.json')
        with self.assertRaisesRegex(SystemExit, 'the conformance set has no manifest'):
            build.build_set(self.root, self.out('one'), epoch=0)

    def test_source_date_epoch_from_the_environment(self):
        with mock.patch.dict(os.environ, {'SOURCE_DATE_EPOCH': '1234'}):
            self.assertEqual(build.source_date_epoch(self.root), 1234)

    def test_source_date_epoch_that_is_not_a_number_is_refused(self):
        for value in ['', 'soon', '-1', '1.5']:
            with mock.patch.dict(os.environ, {'SOURCE_DATE_EPOCH': value}), self.assertRaises(SystemExit):
                build.source_date_epoch(self.root)

    def test_source_date_epoch_from_the_last_commit(self):
        git(self.root, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '-m', 'x')
        expected = subprocess.run(['git', '-C', str(self.root), 'log', '-1', '--format=%ct'],
                                  check=True, capture_output=True, text=True).stdout.strip()
        with mock.patch.dict(os.environ):
            os.environ.pop('SOURCE_DATE_EPOCH', None)
            self.assertEqual(build.source_date_epoch(self.root), int(expected))

    def test_a_git_error_stops_the_build(self):
        with mock.patch.dict(os.environ):
            os.environ.pop('SOURCE_DATE_EPOCH', None)
            with self.assertRaises(SystemExit) as caught:
                build.source_date_epoch(Path(self.tmp.name) / 'not-a-repo')
        self.assertIn('git cannot read HEAD', str(caught.exception))

    def test_a_tracked_file_that_is_not_on_the_disk_is_refused(self):
        (self.root / 'src/kit/a.js').unlink()
        with self.assertRaises(SystemExit) as caught:
            build.tracked_files(self.root)
        self.assertIn('not on the disk', str(caught.exception))

    # #244: the build reads only regular files inside the root. A link in a part of the path stops the build.
    def outside(self, files):
        """Make a synthetic folder outside the repository, in the temporary folder of the test."""
        folder = Path(self.tmp.name) / 'outside'
        folder.mkdir()
        for name, text in files.items():
            (folder / name).write_text(text)
        return folder

    def replace_with_link(self, name, target):
        shutil.rmtree(self.root / name)
        os.symlink(target, self.root / name, target_is_directory=True)

    def assert_no_build(self, text):
        for call in (lambda: build.tracked_files(self.root), lambda: build.build(self.root, self.out('one'), epoch=0),
                     lambda: build.build_all(self.root, self.out('two'), epoch=0)):
            with self.assertRaises(SystemExit) as caught:
                call()
            self.assertIn(text, str(caught.exception))
        # No archive holds the text of the other folder, because the build wrote no archive.
        self.assertEqual([path for name in ('one', 'two') for path in self.out(name).glob('*.tar')], [])

    def test_a_parent_folder_that_is_a_link_to_a_folder_outside_the_root_stops_the_build(self):
        target = self.outside({'a.js': 'export const a = "other";\n', 'b.js': 'export const b = "other";\n'})
        self.replace_with_link('src/kit', target)
        # Git still lists the two files, and each is a regular file through the link.
        self.assertTrue((self.root / 'src/kit/a.js').is_file())
        self.assert_no_build('build: a folder of the path is a symbolic link: src/kit/a.js')

    def test_a_first_folder_that_is_a_link_stops_the_build(self):
        target = self.outside({'card.json': '{"name": "other"}\n'})
        self.replace_with_link('catalog', target)
        self.assert_no_build('build: a folder of the path is a symbolic link: catalog/card.json')

    def test_a_parent_folder_that_is_a_link_to_a_folder_inside_the_root_stops_the_build(self):
        shutil.copytree(self.root / 'src/kit', self.root / 'src/other')
        self.replace_with_link('src/kit', 'other')
        self.assert_no_build('build: a folder of the path is a symbolic link: src/kit/a.js')

    def test_a_tracked_file_that_is_a_link_stops_the_build(self):
        target = self.outside({'a.js': 'export const a = "other";\n'})
        (self.root / 'src/kit/a.js').unlink()
        os.symlink(target / 'a.js', self.root / 'src/kit/a.js')
        self.assert_no_build('build: not a regular file: src/kit/a.js')

    def test_a_link_in_the_conformance_set_stops_its_build(self):
        # The other folder holds the same bytes, so the manifest of the set still agrees.
        target = self.outside({'fills.json': '{"cases": []}\n'})
        self.replace_with_link('conformance/v1/catalog', target)
        for call in (lambda: build.conformance_set(self.root), lambda: build.build_set(self.root, self.out('one'), epoch=0)):
            with self.assertRaises(SystemExit) as caught:
                call()
            self.assertIn('build: a folder of the path is a symbolic link: conformance/v1/catalog/fills.json',
                          str(caught.exception))
        self.assertFalse(self.out('one').exists())

    def test_a_file_that_resolves_outside_the_root_stops_the_build(self):
        # A second barrier, for a link that is_symlink does not report, for example a directory junction.
        target = self.outside({'a.js': 'export const a = "other";\n', 'b.js': 'export const b = "other";\n'})
        self.replace_with_link('src/kit', target)
        with mock.patch.object(Path, 'is_symlink', return_value=False):
            self.assert_no_build('build: the file is not at its path in the checkout: src/kit/a.js')

    def test_a_name_that_is_not_a_path_inside_the_root_is_refused(self):
        for name in ('../outside/a.js', '/etc/hosts', 'src/../../outside/a.js', ''):
            with self.subTest(name=name), self.assertRaises(SystemExit) as caught:
                build.checked_path(self.root, name)
            self.assertIn('build: not a path inside the checkout', str(caught.exception))

    def test_a_root_that_is_a_link_gives_the_same_bytes(self):
        link = Path(self.tmp.name) / 'link'
        os.symlink(self.root, link, target_is_directory=True)
        first = build.build_all(self.root, self.out('one'), epoch=0)
        second = build.build_all(link, self.out('two'), epoch=0)
        self.assertEqual([path.read_bytes() for path in first], [path.read_bytes() for path in second])

    def test_check_and_out_together_are_refused(self):
        with mock.patch.object(sys, 'argv', ['build.py', '--check', '--out', str(self.out('one'))]), \
                mock.patch('sys.stderr', io.StringIO()), self.assertRaises(SystemExit) as caught:
            build.main()
        self.assertEqual(caught.exception.code, 2)

    def test_source_date_epoch_is_0_with_no_commit(self):
        saved = os.environ.pop('SOURCE_DATE_EPOCH', None)
        try:
            self.assertEqual(build.source_date_epoch(self.root), 0)
        finally:
            if saved is not None:
                os.environ['SOURCE_DATE_EPOCH'] = saved

    def test_output_that_is_a_file_is_refused(self):
        out = self.out('file')
        out.write_text('x')
        with self.assertRaises(SystemExit):
            build.build(self.root, out, epoch=0)

    def test_output_directory_must_be_empty(self):
        out = self.out('one')
        out.mkdir()
        (out / 'old').write_text('x')
        with self.assertRaises(SystemExit):
            build.build(self.root, out, epoch=0)


# A static import or export at the start of a line, and a dynamic import. The kit has no other form of import.
SPECIFIER = re.compile(r"""^\s*(?:import|export)\s[^'";]*?\bfrom\s*(['"])([^'"]+)\1"""
                       r"""|^\s*import\s*(['"])([^'"]+)\3|\bimport\(\s*(['"])([^'"]+)\5""", re.M)


def specifiers(code):
    return [match[1] or match[3] or match[5] for match in SPECIFIER.findall(code)]


class PackageImportTest(unittest.TestCase):
    """The constitution: the published kit has no third-party runtime dependency. The check reads the built archive."""

    def test_each_import_of_the_package_is_a_file_of_the_package(self):
        with tempfile.TemporaryDirectory() as out:
            archive = build.build(build.ROOT, out, 0)
            with tarfile.open(archive) as tar:
                # Each member name starts with the folder mugham/.
                files = {item.name.removeprefix('mugham/'): tar.extractfile(item).read().decode('utf-8')
                         for item in tar.getmembers() if item.name.endswith('.js')}
        self.assertIn('src/offline/source.js', files)
        names = set(build.tracked_files(build.ROOT))
        for name, code in files.items():
            for specifier in specifiers(code):
                with self.subTest(file=name, specifier=specifier):
                    self.assertTrue(specifier.startswith(('./', '../')), 'a bare or remote import')
                    target = posixpath.normpath(posixpath.join(posixpath.dirname(name), specifier))
                    self.assertIn(target, names)
                    self.assertTrue(target.startswith(('src/', 'catalog/')), 'an import outside the package')

    def test_the_pattern_finds_each_form_of_import(self):
        code = "import { a } from './a.js';\nimport b from '../b.json' with { type: 'json' };\nexport { c } from './c.js';\n" \
            "import './d.js';\nconst e = await import('./e.js');\nconst text = 'a word from \\'x\\'';\n"
        self.assertEqual(specifiers(code), ['./a.js', '../b.json', './c.js', './d.js', './e.js'])

    def test_the_offline_source_imports_nothing(self):
        code = (build.ROOT / 'src/offline/source.js').read_text(encoding='utf-8')
        self.assertEqual(specifiers(code), [])

    def test_the_offline_queue_imports_only_the_shared_value_rules(self):
        queue = (build.ROOT / 'src/offline/queue.js').read_text(encoding='utf-8')
        self.assertEqual(specifiers(queue), ['../render/rich-text-value.js', '../field-refusals.js', './typed-value.js'])

    def test_the_shared_field_refusal_rules_import_nothing(self):
        rules = (build.ROOT / 'src/field-refusals.js').read_text(encoding='utf-8')
        self.assertEqual(specifiers(rules), [])

    def test_the_shared_typed_value_rules_import_nothing(self):
        rules = (build.ROOT / 'src/offline/typed-value.js').read_text(encoding='utf-8')
        self.assertEqual(specifiers(rules), [])

    def test_the_shared_rich_text_rules_import_nothing(self):
        rules = (build.ROOT / 'src/render/rich-text-value.js').read_text(encoding='utf-8')
        self.assertEqual(specifiers(rules), [])

    def test_the_offline_worker_has_no_import_or_export(self):
        # The worker file has no import and no export, so a classic service worker loads it with importScripts
        # (docs/contracts/offline-queue.md).
        worker = (build.ROOT / 'src/offline/worker.js').read_text(encoding='utf-8')
        self.assertEqual(specifiers(worker), [])
        self.assertIsNone(re.search(r'^\s*(import|export)\b', worker, re.M))


if __name__ == '__main__':
    unittest.main()
