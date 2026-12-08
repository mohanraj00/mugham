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

Use the host and port that the server prints. Open `/examples/tutorial/starter/loan-desk.html` on that address. When you finish the tutorial, run `rm examples/tutorial/starter/loan-desk.html` to remove the copy from your checkout.

<!-- one-file:end -->

When you use the online starter, the browser sends a request to a third-party CDN for the kit and checkpoint. See the [CDN limits](../../docs/guides/one-file.md#cdn-limits).

## Check your work

Work through the steps in order on the same file. Save your changes and reload your copy. Select the **Check step** button with the current step number. The page shows Pass or Fail for each check. Read the sentence beside a failure, change your copy and run the check again. Use the full solution at the end of the step to compare your code. If you use the online page, keep its asset links in the head.

## Steps

1. [A card and its fill](01-card/README.md). Show a return date.
2. [A thread with an agent message](02-thread/README.md). Show who wrote each message.
3. [A citation and the producer record](03-source/README.md). Show where the answer came from.
4. [An action with a receipt](04-receipt/README.md). Renew a loan and show its receipt.
5. [A bound source with view operations](05-register/README.md). Sort and page the register.
6. [A follow-up from a row](06-follow-up/README.md). Ask about one loan.
7. [An arranged region](07-arrange/README.md). Show a list of permitted suggestions.
8. [A theme](08-theme/README.md). Set colors and share a spacing token.
9. [The offline queue](09-offline/README.md). Hold a renewal until the connection returns.
