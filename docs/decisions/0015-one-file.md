# 0015: The one-file kit

Status: accepted. Issue: mohanraj00/mugham#326.

## Context

A page can load the separate modules from a CDN that serves a GitHub tag. The browser then asks for each module and catalog file. An integrity value on the entry module covers only that file. A release archive is a download for the developer. The browser needs a script URL or code it can run inline.

## Build tool

- A project script can read the known ES module forms and the JSON catalog with the Python standard library. The project owns the module reader and its tests.
- A pinned bundler can read more ES module forms. It adds a build dependency that needs its own version, checksum and approval under [decision 0001](0001-build-tools.md).

Use the project script, `tools/bundle.py`. It follows the imports from `src/mugham.js`, reads only tracked files and uses one scope for each module. It builds the JavaScript with no minify step. It joins the token and page styles in that order. Two builds must give the same bytes.

The script accepts named imports, named export lists and re-exports, named constants, functions and classes, and default JSON imports with a type attribute. The modules use relative paths and import bindings that keep their values. The build stops for cycles and forms it cannot preserve. For example, a tagged template that contains an HTML script end marker has a raw value that an escape would change. Use a string expression for that value.

## Release location

- Files in a GitHub tag give the CDN a pinned path. The checked files must be in the commit that the owner tags.
- A package adds a registry and needs separate owner approval under [decision 0004](0004-package.md).
- A static site adds a second publication step and a second place that must keep each version.

Use `dist/` in the GitHub tag from release 1.3.0. A normal change commits no generated distribution files. The constitution's rule against generated binaries applies. The two distribution files are text. Only the release preparation writes them to `dist/`, with a manifest and the matching CDN includes in the README and guide. See the [release preparation steps](../guides/one-file.md#prepare-a-release).

The release workflow checks the files and the includes against a fresh build. It attaches the two kit files with their SHA-256 files. The existing build provenance attestation covers those files. The separate modules and the release archives stay available.
