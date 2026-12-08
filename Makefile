# Run the checks that AGENTS.md names.
PYTHON ?= python3
NODE ?= node

.PHONY: check screenshots screens
check:
	$(PYTHON) -B tools/check_project.py
	$(PYTHON) -B -m unittest discover -s tests
	$(PYTHON) -B tools/build.py --check
	$(PYTHON) -B tools/bundle.py --check
	$(PYTHON) -B tools/catalog.py
	$(PYTHON) -B tools/tokens.py
	$(NODE) --test 'tests/**/*.test.mjs'
	$(NODE) tests/browser/book.mjs
	$(NODE) tests/browser/cookbook.mjs
	$(NODE) tools/browser_check.mjs
	$(NODE) tests/browser/approval.mjs
	$(NODE) tests/browser/apps.mjs
	$(NODE) tests/browser/cited-answer.mjs
	$(NODE) tests/browser/quickstart.mjs
	$(NODE) tests/browser/one-file.mjs
	$(NODE) tests/browser/tutorial.mjs
	$(NODE) tests/browser/token-alias.mjs
	$(NODE) tests/browser/phone-queue.mjs
	$(NODE) tests/browser/media-modes.mjs
	$(NODE) tests/browser/follow-up.mjs
	$(NODE) tests/browser/compose.mjs
	$(NODE) tests/browser/session.mjs
	$(NODE) tests/browser/replay.mjs

# Write the README screenshots to docs/screenshots/ again.
screenshots:
	$(NODE) tools/screenshots.mjs

# Render the gallery screens in each theme and mode to mugham-screens/ in the temporary folder, outside the checkout.
# docs/guides/theme.md tells how CI compares them.
screens:
	$(NODE) tools/screens.mjs --out "$${TMPDIR:-/tmp}/mugham-screens"
