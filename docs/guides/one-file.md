# Include mugham in a page

<!-- one-file:start -->
Save this page as `loan.html`. Open it in Chrome or Edge 127, Firefox 138, Safari 18 or a later version. An earlier version can run the online module without its integrity check.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Library loan</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.3.0/dist/mugham.css"
  integrity="sha256-MkP/IeU/09eK+5/HzxBHYPue+qV7VyVBqpcOft4xI2c=" crossorigin="anonymous">
<main></main>
<script type="importmap">
{
  "imports": {
    "mugham": "https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.3.0/dist/mugham.js"
  },
  "integrity": {
    "https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.3.0/dist/mugham.js": "sha256-G+qTU6MlcjY9wXfosav5fkryQRffEjmc2HTA/CDmwGk="
  }
}
</script>
<script type="module">
import { defineComponents, mount, onAction } from 'mugham';
defineComponents();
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

For the CDN include, put the import map before the first module script. The map gives the pinned URL of `mugham` and the integrity value for that URL. Import from `mugham` in the application module. The integrity value applies also to an import of the full URL and to a later import after a failure. When you change the release, use the URLs and both integrity values from that release.

Use the CDN include only if each browser of your application enforces the `integrity` key of the import map. The compatibility data lists this support from Chrome and Edge 127, Firefox 138 and Safari 18. The project tests this check only in Chromium.

Chrome and Edge 123 through 126 and Safari 17.2 through 17.x ignore the key. If the CDN or the tag gives a changed module, these versions run it with the access of your page. If your application supports these versions, do not use the CDN include. Verify your copy with the release attestation and serve it from the origin of the page, or [put the kit inline](#put-the-kit-inline).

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
