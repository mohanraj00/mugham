# 0011: The origin of a release archive

Status: proposed, 2026-11-30. Issue: mohanraj00/mugham#236.

## Context

The release workflow attaches the kit archive `mugham.tar`, the conformance archive and a SHA-256 file for each archive to a GitHub release ([decision 0004](0004-package.md)). The SHA-256 files are in the same release as the archives. Thus they show that a download is complete. They do not show who built an archive, or from which commit. A person who can change the assets of a release can change an archive and its SHA-256 file together. The security review of the release candidate found this (#207).

The build gives the same bytes each time ([decision 0001](0001-build-tools.md)). Thus a consumer can build the archive again from the tag and compare the bytes. No document gave these steps.

Decision 0001 requires a decision record for each tool that only builds or tests the kit, with one exact version and the checksum of its download.

## Options

### Option A: a GitHub artifact attestation

- The release job makes a signed build provenance attestation for each archive. The attestation binds the SHA-256 of the archive to the repository, the workflow file, the commit and the ref of the run. GitHub stores it for the repository, outside the release assets.
- A consumer verifies an archive with the GitHub CLI, `gh attestation verify`.
- Advantages: one command gives the origin of the archive. A changed asset fails the check, because a change of the assets gives no attestation of the release workflow at the commit of the tag. The consumer needs no build.
- Disadvantages: one more action in the release job. The job gets the permissions `id-token: write` and `attestations: write`. The consumer needs the GitHub CLI and trusts GitHub and the public Sigstore service for the signature. An archive of an earlier release has no attestation.

### Option B: a documented rebuild

- The consumer gets the commit of the tag, runs `tools/build.py` and compares the SHA-256 of the result with the SHA-256 of the downloaded archive.
- Advantages: no new tool, no new permission, no outside service. The check works for each release, also an earlier one. It shows the content of the archive directly: the bytes come from the tracked files of the tag.
- Disadvantages: the consumer needs Git and Python 3, and more steps. The check trusts the tag of the repository.

### Option C: a signature with a project key

- The owner signs each archive with a key of the project.
- Disadvantages: the project must keep a secret key, give its public key to each consumer and replace it after a loss. This is more work than the two other options, and the release job would need a secret.

## Decision

Use option A and option B together.

- The release job makes one attestation that names the two archives, before it attaches them to the release. If the attestation step fails, the job attaches nothing.
- The install text of the README gives the steps of the two methods.
- A release before this change, for example release 1.0.0, has no attestation. Its method is the rebuild.

### The tool

| Item | Value |
|---|---|
| Action | `actions/attest` |
| Version | `v4.2.2` |
| Commit, used as the pin and as the checksum of the download | `1e69f48acb82d1966a394da916b4c1698aa569d6` |

The runner gets an action by its commit, so the full commit SHA is the checksum of the download. The action runs only in the release job. Its code does not go into an archive: the build takes only the tracked files of `LICENSE`, `catalog/`, `src/` and `conformance/`.

`actions/attest-build-provenance` is not the pin. From its version 4 it is a wrapper that calls `actions/attest`, and its README tells a new workflow to use `actions/attest`.

To change the version, change the pin in `.github/workflows/release.yml`, the table in this record and the SHA in `tests/test_release_workflow.py` in one PR. Read the commit on GitHub first.

### The permissions

- The workflow keeps `permissions: {}` at the top level.
- Only the release job gets `id-token: write` and `attestations: write`, next to `contents: write`. The first lets the job get a signing certificate for its own identity. The second lets the job store the attestation.
- The job gets no `artifact-metadata` permission. The action needs it only for a storage record of a container image.
- The release still publishes no package. Decision 0004 does not change.

### What the attestation shows

A passed `gh attestation verify` with the options of the README shows these facts about the file:

- a run of `.github/workflows/release.yml` of this repository made the attestation for a file with this SHA-256;
- the run was for the ref of the tag and for the commit that the consumer pinned;
- the run used a runner that GitHub hosts.

It does not show that the source of the tag is correct. The rebuild shows that the archive holds the tracked files of the commit.

## Checks

The pull request CI cannot run the release job. A test of the workflow text runs in the pull request CI (`tests/test_release_workflow.py`). Write these expected results before the workflow changes:

| Rule | Expected result |
|---|---|
| The pin of `actions/attest` | The full commit SHA of the table above |
| The top level permissions | `permissions: {}` |
| `id-token: write` and `attestations: write` | One time each, in the permissions of the release job only |
| The subjects of the attestation | The two files that the job attaches: `mugham.tar` and the conformance archive |
| The order of the steps | The byte check, then the attestation, then the upload |
| A package publication | None: no `packages: write`, no registry command |

The rebuild steps of the README were run against release 1.0.0 on 2026-11-30, with Python 3.14.6 on a second operating system. The two SHA-256 values agreed with the release assets.
