"""Tests of .github/workflows/release.yml. The expected results come from mohanraj00/mugham#36,
docs/decisions/0004-package.md and docs/decisions/0011-release-provenance.md. The pull request CI cannot run the
release job, so these tests read the text of the workflow."""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
TEXT = (ROOT / '.github/workflows/release.yml').read_text(encoding='utf-8')
# The workflow with no comment line. A comment cannot meet a rule or break one.
CODE = '\n'.join(line for line in TEXT.splitlines() if not line.lstrip().startswith('#')) + '\n'
# Decision 0011 names this commit of actions/attest, version v4.2.2.
ATTEST = 'actions/attest@1e69f48acb82d1966a394da916b4c1698aa569d6'


def block(text, key, indent):
    """Return the lines below the line `key:` at this indent, up to the next line that is not deeper."""
    lines = text.splitlines()
    head = ' ' * indent + key + ':'
    starts = [at for at, line in enumerate(lines) if line in (head, head + ' |')]
    if len(starts) != 1:
        raise AssertionError('the workflow must have one line %r, found %d' % (head, len(starts)))
    found = []
    for line in lines[starts[0] + 1:]:
        if line.strip() and len(line) - len(line.lstrip(' ')) <= indent:
            break
        found.append(line)
    return '\n'.join(found)


class ReleaseWorkflowTest(unittest.TestCase):
    def test_each_action_is_pinned_to_a_full_sha(self):
        uses = re.findall(r'^\s*-?\s*uses:\s*(\S+)', TEXT, re.M)
        self.assertTrue(uses)
        for item in uses:
            self.assertRegex(item, r'^[\w.-]+/[\w./-]+@[0-9a-f]{40}$')

    def test_no_package_is_published(self):
        for word in ('npm publish', 'npm ', 'packages: write', 'pypi', 'docker push', 'push-to-registry'):
            self.assertNotIn(word, TEXT)

    def test_the_attest_action_has_the_pin_of_decision_0011(self):
        uses = re.findall(r'^\s*-?\s*uses:\s*(\S+)', TEXT, re.M)
        self.assertEqual([item for item in uses if item.startswith('actions/attest')], [ATTEST])
        record = (ROOT / 'docs/decisions/0011-release-provenance.md').read_text(encoding='utf-8')
        self.assertIn('`%s`' % ATTEST.split('@')[1], record)

    def test_only_the_release_job_has_the_attestation_permissions(self):
        # The top level gives no permission. Each permission is in the block of the one job.
        self.assertIn('\npermissions: {}\n', CODE)
        self.assertEqual(re.findall(r'^  (\S+):$', block(CODE, 'jobs', 0), re.M), ['archive'])
        permissions = block(CODE, 'permissions', 4)
        self.assertEqual(sorted(line.strip() for line in permissions.splitlines() if line.strip()),
                         ['attestations: write', 'contents: write', 'id-token: write'])
        self.assertEqual(len(re.findall(r'^\s*permissions:', CODE, re.M)), 2)
        for word in ('id-token', 'attestations:'):
            self.assertEqual(CODE.count(word), 1, word)
        self.assertNotIn('write-all', CODE)

    def test_each_uploaded_build_file_is_a_subject_of_the_attestation(self):
        step = CODE[CODE.index('uses: ' + ATTEST):]
        step = step[:step.index('\n      - ')]
        subjects = [line.strip() for line in block(step, 'subject-path', 10).splitlines() if line.strip()]
        self.assertEqual(subjects, ['${{ runner.temp }}/archive/mugham.tar',
                                    '${{ runner.temp }}/archive/${{ steps.archives.outputs.set }}',
                                    '${{ runner.temp }}/archive/mugham.js',
                                    '${{ runner.temp }}/archive/mugham.js.sha256',
                                    '${{ runner.temp }}/archive/mugham.css',
                                    '${{ runner.temp }}/archive/mugham.css.sha256'])
        # The second subject is the conformance archive that the build step found and that the upload step names.
        self.assertIn('        id: archives\n', CODE)
        self.assertEqual(CODE.count('echo "set=$SET" >> "$GITHUB_OUTPUT"'), 1)
        self.assertLess(CODE.index('if [ ! -f "$SET" ]; then'), CODE.index('echo "set=$SET" >> "$GITHUB_OUTPUT"'))
        # The step has no other input, so it makes a build provenance attestation and writes to no registry.
        self.assertEqual(re.findall(r'^          (\S+):', step, re.M), ['subject-path'])

    def test_the_attestation_comes_after_the_byte_check_and_before_the_upload(self):
        order = [CODE.index('tools/build.py --check'), CODE.index('tools/bundle.py --require-release'),
                 CODE.index('tools/build.py --out'),
                 CODE.index('uses: ' + ATTEST), CODE.index('gh release upload')]
        self.assertEqual(order, sorted(order))
        # A step that fails stops the job. No step of the job continues after an error.
        self.assertNotIn('continue-on-error', CODE)
        self.assertEqual(re.findall(r'^\s*-?\s*if:', CODE, re.M), [])

    def test_the_byte_check_runs_before_the_upload(self):
        self.assertLess(TEXT.index('tools/build.py --check'), TEXT.index('gh release upload'))

    def test_the_conformance_set_is_a_second_asset_with_its_sha256_file(self):
        # Decision 0008, section 3: the release has the asset mugham-conformance-<version>.tar and its SHA-256 file.
        self.assertIn('SET="mugham-conformance-${TAG#v}.tar"', TEXT)
        self.assertIn('sha256sum "$SET" | tee "$SET.sha256"', TEXT)
        self.assertIn('gh release upload "$TAG" mugham.tar mugham.tar.sha256 "$SET" "$SET.sha256"', TEXT)
        # The job stops before the upload if the manifest of the set does not name the release of the tag.
        self.assertLess(TEXT.index('if [ ! -f "$SET" ]; then'), TEXT.index('gh release upload'))

    def test_the_release_has_the_checked_kit_files_and_their_checksums(self):
        self.assertIn('cp dist/mugham.js dist/mugham.css "$RUNNER_TEMP/archive/"', CODE)
        for name in ('mugham.js', 'mugham.css'):
            self.assertIn(f'sha256sum {name} | tee {name}.sha256', CODE)
        self.assertIn('mugham.js mugham.js.sha256 mugham.css mugham.css.sha256', CODE[CODE.index('gh release upload'):])

    def test_the_release_tag_goes_in_through_env(self):
        self.assertNotIn('run: gh release upload "${{', TEXT)
        run_lines = [x for x in TEXT.splitlines() if 'github.event' in x and 'run:' in x]
        self.assertEqual(run_lines, [])


if __name__ == '__main__':
    unittest.main()
