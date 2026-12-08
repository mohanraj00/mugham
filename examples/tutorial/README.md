# Build a loan desk

Use this tutorial if you know HTML and JavaScript and are new to Mugham. You will build a library loan desk with sample data. It starts with a return date on a card and grows into a conversation with sources, a loan register and a renewal that can wait while the device is offline.

## Start the tutorial

<!-- one-file:start -->
The online starter comes with release 1.3.0. Until then, use a repository checkout. From its root, start the example server.

```sh
python3 tools/serve.py
```

In a second terminal, copy the [starter](starter/index.html). The copy command leaves an existing copy in place.

```sh
cp -n examples/tutorial/starter/index.html examples/tutorial/starter/loan-desk.html
```

Use the host and port that the server prints. Open `/examples/tutorial/starter/loan-desk.html` on that address. Before you run the repository checks, remove your copy with `rm examples/tutorial/starter/loan-desk.html`. The checks list each example page.

<!-- one-file:end -->

When you use the online starter, the browser sends a request to a third-party CDN for the kit and checkpoint. See the [CDN limits](../../docs/guides/one-file.md#cdn-limits).

## Check your work

Work through the steps in order. Save your changes and reload your copy. Select the **Check step** button with the current step number. The page shows Pass or Fail for each check. Read the sentence beside a failure, change your copy and run the check again. Use the full solution at the end of the step to compare your files.

## Steps

1. [A card and its fill](01-card/README.md)
2. [A thread with an agent message](02-thread/README.md)
3. A citation and the producer record (not written yet)
4. An action with a receipt (not written yet)
5. A bound source with view operations (not written yet)
6. A follow-up from a row (not written yet)
7. An arranged region (not written yet)
8. A theme (not written yet)
9. The offline queue (not written yet)
