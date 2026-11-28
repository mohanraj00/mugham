#!/usr/bin/env python3
"""Warn about simple CSS rules that hide parts with a guardrail, and about deprecated parts and tokens.

A rule that can hide a guardrail part gives the exit code 1. A deprecated item gives only a warning, because it
keeps its behavior until the next major release (docs/COMPATIBILITY.md).
"""
import argparse
from pathlib import Path
import re
import sys

from catalog import ROOT, load_catalog
import tokens

PART = re.compile(r'(?P<tag>[a-z][\w-]*)?(?:[.#][\w-]+)*::part\(\s*(?P<name>[a-z0-9-]+)\s*\)', re.I)
HIDDEN = re.compile(r'(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)'
                    r'|opacity\s*:\s*(?:0(?:\.0+)?|\.0+)%?)\s*(?:!\s*important\s*)?(?=;|$)', re.I)


def hiding_rules(css, contracts):
    """Yield each selector and guardrail part name that a direct rule can hide."""
    guardrails = {f'mu-{name}': {part['name'] for part in contract.get('parts', []) if part['guardrail']}
                  for name, contract in contracts.items()}
    any_host = set().union(*guardrails.values())
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    for selectors, declarations in re.findall(r'([^{}]+)\{([^{}]*)\}', css):
        if not HIDDEN.search(declarations):
            continue
        for selector in selectors.split(','):
            for match in PART.finditer(selector):
                tag, name = match.group('tag', 'name')
                names = guardrails.get(tag.lower(), ()) if tag else any_host
                if name in names:
                    yield selector.strip(), name


def deprecated_items(css, contracts, renamed):
    """Yield a warning text for each deprecated part and each old token name that a style sheet uses."""
    marks = {f'mu-{name}': {part['name']: part['deprecated'] for part in contract.get('parts', []) if 'deprecated' in part}
             for name, contract in contracts.items()}
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    seen = set()
    for selectors, _ in re.findall(r'([^{}]+)\{([^{}]*)\}', css):
        for selector in selectors.split(','):
            for match in PART.finditer(selector):
                tag, name = match.group('tag', 'name')
                hosts = [tag.lower()] if tag else sorted(marks)
                texts = sorted({marks[host][name] for host in hosts if name in marks.get(host, {})})
                if texts and (selector.strip(), name) not in seen:
                    seen.add((selector.strip(), name))
                    yield f'{selector.strip()} uses the deprecated part {name}. {" ".join(texts)}'
    for old, new in sorted(renamed.items()):
        # The name must end there, so that --mu-space-1 does not match --mu-space-10.
        if re.search(re.escape(tokens.css_name(old)) + r'(?![\w-])', css):
            yield f'the style sheet uses the deprecated token {tokens.css_name(old)}. Use {tokens.css_name(new)}.'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('styles', type=Path, nargs='+', metavar='CSS')
    args = parser.parse_args()
    contracts, errors = load_catalog(ROOT / 'catalog')
    if errors:
        print('\n'.join(errors), file=sys.stderr)
        return 2
    found = False
    renamed = tokens.load().get('renamed', {})
    for path in args.styles:
        css = path.read_text(encoding='utf-8')
        for selector, name in hiding_rules(css, contracts):
            print(f'{path}: {selector} can hide the guardrail part {name}', file=sys.stderr)
            found = True
        for warning in deprecated_items(css, contracts, renamed):
            print(f'{path}: {warning}', file=sys.stderr)
    return int(found)


if __name__ == '__main__':
    sys.exit(main())
