# Include mugham in a page

<!-- one-file:start -->
Save this page as `loan.html`. Open it in a browser.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Library loan</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.2.1/src/tokens/tokens.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.2.1/src/styles/page.css">
<main></main>
<script type="module">
import { define } from 'https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.2.1/src/components/index.js';
import { mount, onAction } from 'https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.2.1/src/kit.js';
define();
const card = mount('card', { title: 'Field guide to moss' }, {
  actor: { type: 'agent', id: 'loan-helper' }, parent: document.querySelector('main')
});
onAction(card, (tool) => ({ ok: tool === 'loan.renew', message: 'The service processed the request.' }));
mount('action-button', { label: 'Renew' }, {
  parent: card, slot: 'actions', action: { tool: 'loan.renew', label: 'Renew' }
});
</script>
</html>
```

<!-- one-file:end -->

Press `Renew`. The button shows the receipt of the synthetic service. In an application, send the action to your API and return its receipt.

## Use the one-file kit

The one-file kit comes with release 1.3.0. Its files are `dist/mugham.js` and `dist/mugham.css`. The module contains the kit and its catalog. The stylesheet contains the tokens and page styles. The [entry module](../../src/mugham.js) lists the exports. Use `defineComponents()` for the kit elements and `defineThread()` for the thread.

For the CDN include, put the module tag with `integrity` and `crossorigin="anonymous"` before the application module. In the application module, use `await import(...)` with the exact URL of the checked tag. Keep this import in the module body and keep the scripts in this order. The browser uses the same module for both scripts. When you change the release, use the URL and both integrity values from that release.

## CDN limits

- A third-party CDN gets a request from each visitor's browser when it loads the kit from that CDN.
- If your page has a Content Security Policy, permit the CDN origin in the script and style directives. Permit the inline application script with a nonce or hash if the policy requires it.
- Serve the offline service worker from the origin of the page. The [offline queue guide](operations/queue-an-action-offline.md) gives the queue and worker steps.
- For a page with private data, serve your own copy of the files from the origin of the page.

## Put the kit inline

From release 1.3.0, copy the content of `mugham.css` into a `<style>` element. Copy the content of `mugham.js` into a `<script type="module">` element after the page content. In the same script element, add your application code after the copied module, inside a block. Start the block with `const { defineComponents, mount, onAction } = mughamKit;`. Then use the card code above, starting at the call to define the components. The browser needs no request for a kit file. If your page has a Content Security Policy, permit the inline script and style with nonces or hashes.

## Prepare a release

From the root of the release checkout, run `python3 -B tools/bundle.py --prepare-release`. The command uses the release in `conformance/v1/manifest.json`. It writes the files and their manifest to `dist/` and updates the marked include in this guide and the README. Add these files to the commit that the owner will tag. Run `python3 -B tools/bundle.py --require-release` when the files are tracked. The release job runs the same check before it attaches the files.

The tag gives the source and the bytes that the CDN serves. The release assets include each kit file and its SHA-256 file. To check the origin of a kit file, use the attestation command in the [README](../../README.md#verify-a-release-archive) with that file name in place of `mugham.tar`.
