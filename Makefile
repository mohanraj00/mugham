# Run the checks that AGENTS.md names.
PYTHON ?= python3
NODE ?= node

.PHONY: check screenshots
check:
	$(PYTHON) -B tools/check_project.py
	$(PYTHON) -B -m unittest discover -s tests
	$(PYTHON) -B tools/build.py --check
	$(PYTHON) -B tools/catalog.py
	$(PYTHON) -B tools/tokens.py
	$(NODE) --test 'tests/**/*.test.mjs'
	$(NODE) tools/browser_check.mjs
	$(NODE) tests/browser/approval.mjs
	$(NODE) tests/browser/apps.mjs
	$(NODE) tests/browser/cited-answer.mjs
	$(NODE) tests/browser/quickstart.mjs
	$(NODE) tests/browser/token-alias.mjs
	$(NODE) tests/browser/phone-queue.mjs
	$(NODE) tests/browser/media-modes.mjs

# Write the README screenshots to docs/screenshots/ again.
screenshots:
	$(NODE) tools/screenshots.mjs
