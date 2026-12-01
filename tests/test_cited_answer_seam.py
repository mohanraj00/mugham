"""The seam test of the cited answer example against a released aavanam backend.

The test runs only if MUGHAM_SEAM_READ_URL and MUGHAM_SEAM_WRITE_SOCKET name a running aavanam-server. The CI job
`store-seam` starts the published image of aavanam-server 1.0.0, pinned by its digest, with PostgreSQL. The test
loads examples/apps/cited-answer/fixture.json through the write socket, then reads the same synthetic content
through the read API `aavanam-read/v1`. The backend must give the same head, the same items and the same answers as
the fixture API of the example."""
import os
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'examples' / 'apps' / 'cited-answer'))
import answer as rule  # noqa: E402
import load_store  # noqa: E402
import store as stores  # noqa: E402

READ_URL = os.environ.get('MUGHAM_SEAM_READ_URL')
WRITE_SOCKET = os.environ.get('MUGHAM_SEAM_WRITE_SOCKET')
VALIDATOR_PORT = int(os.environ.get('MUGHAM_SEAM_VALIDATOR_PORT', load_store.VALIDATOR_PORT))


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


if __name__ == '__main__':
    unittest.main()
