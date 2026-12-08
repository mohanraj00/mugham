# Build a loan desk

Use this tutorial if you know HTML and JavaScript and are new to Mugham. You will build a library loan desk with sample data. It starts with a return date on a card and grows into a conversation with sources, a loan register and a renewal that can wait while the device is offline.

## Start the tutorial

<!-- one-file:start -->
Save this page as `loan-desk.html`. Open it in Chrome or Edge 127, Firefox 138, Safari 18 or a later version. An earlier version can run the online module without its integrity check.

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Loan desk</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.3.0/dist/mugham.css"
    integrity="sha256-MkP/IeU/09eK+5/HzxBHYPue+qV7VyVBqpcOft4xI2c=" crossorigin="anonymous">
  <script type="importmap">
{
  "imports": {
    "mugham": "https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.3.0/dist/mugham.js",
    "tutorial-checkpoint": "https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.3.0/examples/tutorial/checkpoint.js"
  },
  "integrity": {
    "https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.3.0/dist/mugham.js": "sha256-G+qTU6MlcjY9wXfosav5fkryQRffEjmc2HTA/CDmwGk=",
    "https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.3.0/examples/tutorial/checkpoint.js": "sha256-eXAiDQ4Qf8BoLn9Pipi6MommyoU+R2uesMGKU8SeI0M="
  }
}
  </script>
</head>
<body>
  <main>
    <h1>Loan desk</h1>
    <section aria-labelledby="loan-heading">
      <h2 id="loan-heading">When must I return Tide tables?</h2>
    </section>
    <section aria-labelledby="checkpoint-heading">
      <h2 id="checkpoint-heading">Checkpoint</h2>
      <button type="button" data-checkpoint="1">Check step 1</button>
      <div id="checkpoint-result" role="status"></div>
    </section>
  </main>
<!-- Write your JavaScript in the script below. -->
<script type="module">
import 'tutorial-checkpoint';
</script>
</body>
</html>
```

<!-- one-file:end -->

When you use the online starter, the browser sends a request to a third-party CDN for the kit and checkpoint. See the [CDN limits](../../docs/guides/one-file.md#cdn-limits).

## Check your work

Work through the steps in order on the same file. Save your changes and reload your copy. Select the **Check step** button with the current step number. The page shows Pass or Fail for each check. Read the sentence beside a failure, change your copy and run the check again. Use the full solution at the end of the step to compare your code. If you use the online page, keep its asset links in the head.

If the **Check step** button shows no result, open the console of the browser. The message `Failed to parse import map` tells you that code is inside the import map in the head. Move that code to the module script near the bottom of the file.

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
