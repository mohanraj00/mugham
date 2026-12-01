# Cited answer app

A visitor asks about the opening hours of one branch of a library. The answer service reads only the content of that
branch from a versioned store. Each part of the answer quotes one sentence and cites its source. If no content
matches, the service refuses and gives the reason. All data is synthetic.

## Run it

From the root of a checkout, with Python 3 and no other dependency:

```sh
python3 -B tools/cited_answer_server.py
```

Open the URL that the command gives on its first line, by default
`http://127.0.0.1:8772/examples/apps/cited-answer/`. If port 8772 is in use, the server takes a free port.

Try these questions:

| Branch | Question | Result |
|---|---|---|
| East | When does the east branch open on Saturday? | An answer with two cited parts |
| North | Is the north branch open on Sunday? | An answer with one cited part |
| West | When does the west branch open on Saturday? | A refusal: the store has no content for the west branch |
| East | Is the east branch open on Sunday? | A refusal: no sentence has each key word |

## What the page shows

1. The page sends the question, the branch and the collection to `POST /api/ask`.
2. The thread shows the question, then the answer as one `citation` for each part, or a `card` with the refusal.
3. A press on Open source of a part does not open the source. The page shows the `excerpt` of the part in the thread
   and the host of the locator in the status line. The page cancels the `mu-open` event of the citation for this.
4. A press on Open source of the excerpt opens the source in a new tab.

## The answer rule

The service uses no model. [answer.py](answer.py) has the fixed rule:

1. The key words are the words of the question, with the words of a stop list removed.
2. The service opens one read context on the head of the collection.
3. `list_items` with the filter `{"equals": {"branch": "<branch>"}}` gives the pages of the branch. The store applies
   the filter as an exact match on declared metadata.
4. `search_text` gives the byte locations of each key word. The service keeps only the pages of step 3.
5. `read` gives the text and the descriptor of each page. Each sentence with each key word is one part. The citation
   has the title and the locator of the page, and a short form of the reference of the content version.
6. If no sentence matches, the answer is a refusal with the reason `no_match`. An answer never has a part with no
   citation.

Each answer has a budget, so that one question cannot make a large number of store reads. The rule stops when it has 4
parts, after 8 reads, or after 15 seconds. It gives the parts that it found in the budget.

## The store

The default store is a fixture of the read API `aavanam-read/v1` in memory, from [fixture.json](fixture.json).
[store.py](store.py) makes the same objects as a load into an aavanam backend: one artifact, one overlay with the
branch and one knowledge unit for each page, a snapshot and a synthetic receipt. Each reference is the SHA-256 of the
canonical JSON form.

### Use an aavanam backend (optional)

The service can read the same content from the released aavanam backend 1.0.0, the image
`ghcr.io/mohanraj00/aavanam-server:1.0.0`. CI pins the full digest of its index:
`sha256:bc35531eeb790e7d08e073b3f97509d02d1304f61f166b5183d2d9f84c901edb`. The backend needs PostgreSQL 17 in
`AAVANAM_PG_DSN`.

1. Start aavanam-server with the read listener, a write socket, the collection `hours` in the section `serving`, and
   the policy `example/accept` at the validator of the load script:

   ```sh
   aavanam-server --read-addr 127.0.0.1:8437 --write-socket /path/to/write.sock \
     --section hours=serving --policy example/accept=http://127.0.0.1:8771/accept
   ```

2. Load the fixture. The script starts the validator on port 8771, writes each object, publishes the snapshot, and
   compares the answers of the backend with the answers of the fixture:

   ```sh
   python3 -B examples/apps/cited-answer/load_store.py --write-socket /path/to/write.sock --read-url http://127.0.0.1:8437
   ```

3. Start the service on the backend:

   ```sh
   python3 -B tools/cited_answer_server.py --read-url http://127.0.0.1:8437
   ```

The CI job `store-seam` does these steps with the pinned image and runs
[tests/test_cited_answer_seam.py](../../../tests/test_cited_answer_seam.py). The backend must give the same head,
the same items and the same answers as the fixture.

## Deploy on koodam (optional)

CI does not need a cluster. To run the app on a koodam cluster with the App API (koodam v0.7.0 or later):

1. Build an image with Python 3 and the folders `src/`, `catalog/`, `examples/` and `tools/` of this checkout. Its
   entry point is `python3 -B tools/cited_answer_server.py`, run from the root of the copy.
2. Push the image, and put its digest in [app.yaml](app.yaml).
3. Put the public host name of the route in the `--host` argument of [app.yaml](app.yaml). The server refuses a
   request with a different Host header.
4. Apply the manifest: `kubectl apply -f examples/apps/cited-answer/app.yaml`.

The manifest uses no gateway model, so the version gets no gateway key and no budget. To read an aavanam backend in
the cluster, add `--read-url` with the address of its read listener to the arguments.

## Tests

- `tests/test_cited_answer.py`: the objects, the answer rule, the read API adapter and the server.
- `tests/browser/cited-answer.mjs`: the main flow in the light and the dark themes and at 375 CSS px, with the
  accessibility checks and the hover and focus layout of each control.
- `tests/test_cited_answer_seam.py`: the seam test against an aavanam backend. It skips with no backend.
