# Include mugham in a page

<!-- one-file:start -->
Release 1.2.1 has no one-file kit. Until release 1.3.0, use the separate modules from the origin of your page. The preparation of release 1.3.0 replaces these steps with the checked one-file include.

1. Clone the repository. In its root, run `python3 tools/serve.py`.
2. Open the index of the examples at `http://localhost:8000/examples/`. If the server prints a different port, use that port.
3. Save this page as `examples/loan.html`. Open `http://localhost:8000/examples/loan.html`.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Library loan</title>
<link rel="stylesheet" href="/src/tokens/tokens.css">
<link rel="stylesheet" href="/src/styles/page.css">
<main></main>
<script type="module">
import { define } from '/src/components/index.js';
import { mount, onAction } from '/src/kit.js';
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

Remove `examples/loan.html` before you run `make check`, because the check lists each example page.

<!-- one-file:end -->

Press `Renew`. The button shows the receipt of the synthetic service. In an application, send the action to your API and return its receipt.

## Use the one-file kit

The one-file kit comes with release 1.3.0. Its files are `dist/mugham.js` and `dist/mugham.css`. The module contains the kit and its catalog. The stylesheet contains the tokens and page styles. The [entry module](../../src/mugham.js) lists the exports. Use `defineComponents()` for the kit elements and `defineThread()` for the thread.

For the CDN include, put the import map before the first module script. The map gives the pinned URL of `mugham` and the integrity value for that URL. Import from `mugham` in the application module. The integrity value applies also to an import of the full URL and to a later import after a failure. When you change the release, use the URLs and both integrity values from that release.

The compatibility data lists support for the import map's `integrity` key from Chrome 127, Firefox 138 and Safari 18. The project tests this check only in Chromium. Chrome 123 through 126 and Safari 17.2 through 17.x can load the kit without the module integrity check. If your page needs checked files in every browser, verify your copy with the release attestation and serve it from the origin of the page.

## CDN limits

- A third-party CDN gets a request from each visitor's browser when it loads the kit from that CDN.
- If your page has a Content Security Policy, permit the CDN origin in the script and style directives. Permit the inline import map and application script with nonces or hashes.
- Serve the offline service worker from the origin of the page. The [offline queue guide](operations/queue-an-action-offline.md) gives the queue and worker steps.
- For a page with private data, serve your own copy of the files from the origin of the page.

## Put the kit inline

From release 1.3.0, copy the content of `mugham.css` into a `<style>` element. Copy the content of `mugham.js` into a `<script type="module">` element after the page content. In the same script element, add your application code after the copied module, inside a block. Start the block with `const { defineComponents, mount, onAction } = mughamKit;`. Then call `defineComponents();` and use the card code above, from the line that starts with `const card`. The browser needs no request for a kit file. If your page has a Content Security Policy, permit the inline script and style with nonces or hashes.

## Prepare a release

From the root of the release checkout, run `python3 -B tools/bundle.py --prepare-release`. The command uses the release in `conformance/v1/manifest.json`. It writes the files and their manifest to `dist/` and updates the marked include in this guide and the README. Add these files to the commit that the owner will tag. Run `python3 -B tools/bundle.py --require-release` when the files are tracked. The release job runs the same check before it attaches the files.

The tag gives the source and the bytes that the CDN serves. The release assets include each kit file and its SHA-256 file. To check the origin of a kit file, use the attestation command in the [README](../../README.md#verify-a-release-archive) with that file name in place of `mugham.tar`.
