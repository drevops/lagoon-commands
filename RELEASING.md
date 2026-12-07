# Releasing

Follow this guide to release a new version of this project. It's for maintainers with write access to the repository. It covers what a release publishes, the setup each release workflow needs and the steps to publish a version. To change the code, follow [`CONTRIBUTING.md`](CONTRIBUTING.md).

To change how this project releases, follow [Change the release process](#change-the-release-process).

## What a release publishes

A version tag is 3 numbers with an optional suffix, such as `1.2.3` or `1.2.3-rc.1`, with no `v`. A version tag starts the release workflows. Each workflow that publishes to the release or to a registry checks the tag before it builds anything. It stops when the tag doesn't match the version format or the tagged commit isn't on `main`.

The `Draft release notes` workflow keeps a draft release, with notes for every pull request merged into `main`.

In asset names, `TAG` is the version tag. A `.sha256` file holds the checksum of an asset, and an `.intoto.jsonl` file holds its build attestation: a signed record of the workflow run that built it. A release of a private repository carries no `.intoto.jsonl` file, because GitHub offers attestations for private repositories only on GitHub Enterprise Cloud. [`SECURITY.md`](SECURITY.md) shows how to verify an asset with both files.

### Release signing

The release workflows sign every release asset, so anyone can confirm that a download comes from this project's maintainers. Each workflow writes the asset's SHA-256 checksum to a `.sha256` file, then signs that file with the project's GPG key as a `.sha256.asc` file. The public half of the key lives on [keys.openpgp.org](https://keys.openpgp.org) under the project's signing address, and verifiers fetch it from there:

```mermaid
sequenceDiagram
    participant M as Maintainer
    participant K as keys.openpgp.org
    participant W as Release workflow
    participant V as Verifier
    M->>M: Create a key for the signing address
    M->>K: Upload the public key
    K-->>M: Email a confirmation link to the address
    M->>K: Confirm the address
    M->>W: Store the private key and the address as secrets
    W->>W: Write the asset's .sha256 file
    W->>K: Fetch the key confirmed for the address
    W->>W: Stop unless it is the stored private key
    W->>W: Sign the .sha256 file as .sha256.asc
    W->>V: Publish the asset, .sha256 and .sha256.asc
    V->>K: Fetch the key confirmed for the address
    V->>V: Check the signature, then the checksum
```

keys.openpgp.org publishes an address on a key only after the address owner confirms it from that mailbox. A verifier who fetches the key by the address gets the key the maintainers confirmed. Someone who changes the repository's secrets can't replace that key without access to the mailbox.

The release workflows stop until signing is set up. keys.openpgp.org links each address to 1 key, so each project has its own signing address. This project signs with `alex+lagoon-commands@drevops.com`, and the verify steps in [`SECURITY.md`](SECURITY.md) fetch the key by that address.

To set up signing:

1. Create a signing key for the address. `gpg` asks for a passphrase and prints the key's fingerprint:

   ```bash
   gpg --quick-generate-key "lagoon-commands releases <alex+lagoon-commands@drevops.com>" ed25519 sign 2y
   ```

2. Upload the public key to keys.openpgp.org:

   ```bash
   gpg --export KEY_FINGERPRINT | curl -T - https://keys.openpgp.org
   ```

3. Open the link that the upload prints, and request verification of the address. Confirm it from the email that keys.openpgp.org sends.
4. Create the `release` environment:

   ```bash
   gh api -X PUT repos/drevops/lagoon-commands/environments/release
   ```

5. Store the private key, the signing address and the passphrase. The last 2 commands prompt for their values:

   ```bash
   gpg --armor --export-secret-keys KEY_FINGERPRINT | gh secret set GPG_PRIVATE_KEY --env release --repo drevops/lagoon-commands
   gh secret set RELEASE_GPG_KEY_EMAIL --env release --repo drevops/lagoon-commands
   gh secret set GPG_PASSPHRASE --env release --repo drevops/lagoon-commands
   ```

Replace `KEY_FINGERPRINT` with the fingerprint from step 1, and enter `alex+lagoon-commands@drevops.com` when `RELEASE_GPG_KEY_EMAIL` prompts. Export only that key into `GPG_PRIVATE_KEY`, because the workflows stop on a secret that holds more than 1 key.

The key expires after 2 years. Before then, extend it with `gpg --quick-set-expire KEY_FINGERPRINT 2y`, upload it again as in step 2 and store it again as in step 5.

To have a reviewer approve each release before a workflow reads the key, add **Required reviewers** to the `release` environment under **Settings > Environments**. If you limit the environment's deployment branches, allow the version tags.

### GitHub Pages site

`Release Node.js` writes the tag into the footer of `index.html` and attaches that `index.html` to the release. Its checksum and attestation go in `lagoon-commands-nodejs-TAG.sha256` and `lagoon-commands-nodejs-TAG.intoto.jsonl`. The workflow checks that the release holds every file it built, then publishes the release.

After the release is published, the workflow deploys the same `index.html` to GitHub Pages when the release is the latest. A pre-release, or an older version published after a newer one, leaves the site on the latest release. `package.json` sets `"private": true`, so nothing goes to npm.

## Release a version

A release of this project starts on your machine, with `npm version`. Follow 2 rules for every release:

- Release only by pushing the tag. `Release Node.js` stops on a published release, so clicking **Publish release** on the draft leaves the release without its assets.
- Push 1 version tag at a time. `Release Node.js` publishes 1 tag at a time, and each newly waiting run cancels the run that waited before it.

Before the first release, set up [release signing](#release-signing). To release a version:

1. Optional: On the repository's **Releases** page, open the draft release and edit its notes.
2. On an up-to-date `main` with no uncommitted changes, set the version:

   ```bash
   npm version 1.2.3
   ```

   `npm version` sets the version in `package.json`, commits the change and tags the commit `1.2.3`. The project's `.npmrc` sets the commit message to `Released 1.2.3.` and drops the `v` from the tag.

3. Push the commit and the tag. The `main` ruleset requires status checks, so this push needs the ruleset bypass that the maintain role has:

   ```bash
   git push origin main --follow-tags
   ```

4. On the **Actions** tab, open each release workflow's run for the tag. Confirm that every run passes and that everything in [What a release publishes](#what-a-release-publishes) is published. To recover a canceled or failed run, click **Re-run failed jobs**. After the release is published, **Re-run all jobs** stops at **Publish Node.js release** and skips the GitHub Pages deploy.

To release a pre-release, set a version with a suffix, such as `npm version 1.2.3-rc.1`. `Release Node.js` marks its GitHub release as a pre-release and leaves GitHub Pages on the latest release. The pre-release gets its own notes, so the draft stays for the final release.

## Change the release process

The maintainers decide how this project releases. To change where a release starts or where its assets get built, change the release workflows in `.github/workflows`.

When the process changes, update this guide in the same pull request as the workflow change. Keep these parts of the guide current:

- Where a release starts, and the commands or buttons that start it
- What each workflow publishes, and where
- The secrets and settings each workflow needs
- The checks that confirm a release worked

The [Scaffold release documentation](https://getscaffold.dev/ci/release) explains each release workflow in depth.
