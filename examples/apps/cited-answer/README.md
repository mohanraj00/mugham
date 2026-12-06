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
2. The service opens one read context on the head of the collection. With `--snapshot`, the context opens on that
   snapshot. With a configured label, the context also has the layer of the label (see "Host options").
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

## Host options

An application can use this example as the host of its own answers (#310). Each option is off by default, and with no
option the service is the same as before. [host.py](host.py) checks the values. The server stops at the start if a
value is bad, or if the store cannot open the snapshot or a layer.

| Option | What it does |
|---|---|
| `--snapshot ID` | Each read context opens on this snapshot, with `{"roots": [ID]}`. The service does not read the head. |
| `--answer MODULE:FUNCTION` | The answer function of the host. The default is the fixed rule. |
| `--route PATH` | A second POST route with the line adapter. The page keeps `POST /api/ask`. |
| `--layer LABEL=LAYER` | A request with the label reads the layered context of the layer. The option can occur more than one time. |
| `--layer-header NAME` | The label comes only from this request header. It needs `--layer`. |

### A snapshot

`--snapshot` takes a reference of the form `sha256:` and 64 hex digits. The snapshot of `fixture.json` is
`sha256:543b78d0a466741e52ff1287014ea6940072b4306d353075f6257f3f237bdff9`. The response field `head` gives the snapshot
that the answer read.

### An answer function

The service imports MODULE one time, at the start, and only from the command line value. A request never names a
module. Put the folder of the module in `PYTHONPATH`. The function gets two arguments:

1. `read`: the read context of the answer. `read.call(operation, request)` calls one read operation of
   `aavanam-read/v1` in the context, for example `list_items`, `search_text` or `read`. The context opens at the first
   call. The service opens and closes it, so `read.call` refuses `open_context` and `close_context`.
2. `request`: a dict with `question`, `collection`, `branch` and `label`. `branch` and `label` can be `None`.

The function gives an answer or a refusal, in the form of the fixed rule:

```python
ROW = 'north, 2026-03-02, open from 10:00 to 18:00.'


def answer(read, request):
    if '2026-03-02' not in request['question']:
        return {'status': 'refused', 'reason': 'no_row', 'text': 'Give a date.'}
    return {'status': 'answered', 'parts': [{
        'text': ROW, 'passage': ROW, 'span_start': 0, 'span_end': len(ROW),
        'ref': 'sha256:' + '0' * 64, 'logical_id': 'rows/north', 'title': 'Opening rows',
        'locator': 'https://library.example/rows/north'}]}
```

```sh
PYTHONPATH=/path/to/host python3 -B tools/cited_answer_server.py --answer hours_host:answer
```

An answer has 1 to 4 parts. The `text` of each part must be `passage[span_start:span_end]`. A refusal has a `reason`
of 1 to 64 characters and a `text`. The page shows each part in a citation and an excerpt, so each part must also pass
the contracts of these components in `catalog/`. For example, the quote has at most 500 characters, the passage has
at most 2000 characters, and the locator is an https URL. If the function raises an error or gives a result of a
different form, the answer is a refusal with the reason `answer_error`. The server log has the details, and the
response does not show them.

An answer or a refusal can also have `reply_fields`, a JSON object that the line adapter copies into its reply. The
object has at most 16384 bytes as JSON and at most 32 levels of objects and lists. It cannot use the keys of the line
reply: `v`, `id`, `reply`, `snapshot`, `citations` and `error`. A key of the reply or a value that is not JSON gives
`answer_error`. The page does not show these fields. For example:

```python
def answer_with_fields(read, request):
    result = answer(read, request)
    result['reply_fields'] = {'citation': {'title': 'Opening rows', 'row': 'north/2026-03-02'}, 'verdict': 'open'}
    return result
```

### A route with the line adapter

`--route /v1/answer` adds the route `POST /v1/answer`. The route has the checks of `POST /api/ask`: the Host header,
the origin, the content type `application/json` and the size limit of 2048 bytes. A route must not be a path of the
page or of the files. One request is one JSON object:

```json
{"v": 1, "id": "q1", "message": "Is the north branch open on Sunday?"}
```

The optional fields `branch` and `label` select a branch and a layer. With no branch, the service reads each branch.
With `--layer-header`, the line cannot have a `label`. The adapter ignores the other fields, for example `session`
and `history`. The reply has the same `id`:

```json
{"v": 1, "id": "q1", "reply": "On Sunday the north branch is open from 12:00 to 16:00. [1]\n\nSources:\n[1] North branch opening hours, https://library.example/hours/north, version sha256:...",
 "snapshot": "sha256:543b78d0a466741e52ff1287014ea6940072b4306d353075f6257f3f237bdff9",
 "citations": [{"source": "North branch opening hours", "locator": "https://library.example/hours/north"}]}
```

| Field | Value |
|---|---|
| `reply` | The text of the answer, with a number for each part, then the source of each number. |
| `snapshot` | The snapshot that the read context of the request opened. With `--snapshot`, it is always that snapshot. With the head, it is `null` if the request made no read, for example a question with no key word. |
| `citations` | One `{"source", "locator"}` for each number of the reply, in the order of the numbers. |
| The reply fields | The `reply_fields` of the answer function, if it gives them. |

A refusal is a reply that starts with `No answer:`, with `snapshot` and an empty `citations`. A store error or an
error of the answer function is `{"v": 1, "id": "q1", "error": "..."}` with the HTTP status 200. A request that the
adapter cannot use gets the HTTP status 400 and an `error`, with the `id` if the request has a valid one.

### A layer for a label

`--layer members=<layer reference>` gives the layer for the label `members`. A request with `"label": "members"` reads
the layered context of the layer, with the label as the scope (the layer profile `aavanam/layer/v1` of aavanam). A
request with no label reads no layer. A label that is not configured gives the HTTP status 400 and an error, and the
service reads no other layer.

By default, the label comes from the JSON body of the request. Use the body label only for a trusted caller, because
a caller can then give the label of a different scope. If a host is behind an auth proxy that sets the scope of the
user in a header, use `--layer-header`:

```sh
python3 -B tools/cited_answer_server.py --route /v1/answer --layer members=<layer reference> --layer-header X-Scope
```

With `--layer-header X-Scope`, the label comes only from the header `X-Scope`, on each route:

- A `label` in the JSON body gets the HTTP status 400. The service never uses it.
- A request with no `X-Scope` header, with more than one, or with a label that is not configured gets the HTTP status
  403 and the reason `unknown_scope`, for example `{"error": "...", "reason": "unknown_scope"}`. The line route also
  gives `v` and `id`. Thus each request reads one configured layer, and a request never reads the base alone.
- The name is a header token of 1 to 64 characters. It cannot be `Host`, `Origin`, `Content-Type` or
  `Content-Length`. The option needs `--layer`.

The proxy must remove an `X-Scope` header that the client sends, and then set its own.

`fixture.json` has the layer `members`. It replaces the east week page and adds a page for the west branch. Its
reference is `sha256:8414d4a7263cfe0c272096585f36f0828331dd62d55c261ee7d443be7067cd1b`. On an aavanam backend, start
aavanam-server with `--profile aavanam/layer/v1`, and give `--layers` to the load script. The script writes the layer
and prints its reference.

## The paths of the example

To pin the example, pin one commit of this repository. The example needs these paths of that commit:

- `examples/apps/cited-answer/`: the page, the answer rule, the host options, the stores and the fixture.
- `tools/cited_answer_server.py` and `tools/thread_server.py`: the service and its file server.
- `tools/catalog.py`, `tools/source_shape.py` and `catalog/`: the component contracts. The service checks each part
  of a host answer against the citation and excerpt contracts.
- `src/`: the kit that the page loads.
- `examples/apps/app.js`, `examples/apps/app.css`, `examples/frame.js`, `examples/docs.js`, `examples/docs.json` and
  `examples/examples.json`: the shared files of the example pages.

The server stays in `tools/`, so each documented command stays the same.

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
- `tests/test_cited_answer_host.py`: each host option and each refusal of a bad value.
- `tests/browser/cited-answer.mjs`: the main flow in the light and the dark themes and at 375 CSS px, with the
  accessibility checks and the hover and focus layout of each control.
- `tests/test_cited_answer_seam.py`: the seam test against an aavanam backend, with a snapshot case. It skips with no
  backend. The layer cases, with a case of `--layer-header`, run only with `MUGHAM_SEAM_LAYER=1` and a backend with `--profile aavanam/layer/v1`. The CI
  job `store-seam` sets both, so a backend with no layer profile fails the job.
