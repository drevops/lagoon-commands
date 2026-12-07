<p align="center">
  <a href="" rel="noopener">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logo-dark.svg">
    <img width=200px height=200px src="logo.svg" alt="lagoon-commands logo">
  </picture></a>
</p>

<h1 align="center">Lagoon Command Generator</h1>

<div align="center">

[![GitHub Issues](https://img.shields.io/github/issues/drevops/lagoon-commands.svg)](https://github.com/drevops/lagoon-commands/issues)
[![GitHub Pull Requests](https://img.shields.io/github/issues-pr/drevops/lagoon-commands.svg)](https://github.com/drevops/lagoon-commands/pulls)
[![Test Node.js](https://github.com/drevops/lagoon-commands/actions/workflows/test-nodejs.yml/badge.svg)](https://github.com/drevops/lagoon-commands/actions/workflows/test-nodejs.yml)
![GitHub release (latest by date)](https://img.shields.io/github/v/release/drevops/lagoon-commands)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/drevops/lagoon-commands/badge)](https://scorecard.dev/viewer/?uri=github.com/drevops/lagoon-commands)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17659/badge)](https://www.bestpractices.dev/projects/17659)

</div>

---

Single-page HTML application that generates ready-to-use Lagoon CLI commands
with project-specific values pre-filled.

Open the app at [lagoon-commands.drevops.com](https://lagoon-commands.drevops.com/), or download `index.html` from a [release](https://github.com/drevops/lagoon-commands/releases). Report a bug or request a feature in [GitHub issues](https://github.com/drevops/lagoon-commands/issues). To change the code, follow [CONTRIBUTING.md](CONTRIBUTING.md).

## What it does

Enter your project name and settings once — get every Lagoon command you need
with all values substituted and ready to copy-paste.

## Features

- **Flat searchable list** — all commands visible, filterable by text search
  or clickable tag pills
- **Visual grouping** — commands grouped by category with group headers
- **Environment selector** — choose Production, Development, Custom branch,
  or PR environment per command
- **Inline controls** — setup commands have checkboxes, number inputs, and text
  fields directly in the card (branch patterns, env limit, PR deploy toggle,
  auto-idle)
- **DB override** — checkbox wraps deploy commands with `VORTEX_PROVISION_OVERRIDE_DB`
  variable set/remove
- **Dual SSH commands** — Lagoon CLI and direct SSH shown together
- **Custom SSH key** — optional per-project SSH key pattern with resolved
  preview and keygen command
- **Project autocomplete** — saved projects stored in localStorage with
  autocomplete dropdown
- **Global settings** — default production/dev branches, PR prefix, and SSH key
  pattern shared across projects
- **Config import/export** — transfer settings between browsers via JSON
- **URL query parameters** — pre-fill settings via URL
- **Share link** — copies a URL with current settings to clipboard
- **Regex validation** — branch pattern regex validated on every change
- **Custom command** — run any Lagoon command with the project pre-filled

## Supported query parameters

| Parameter      | Description                  | Default     |
|----------------|------------------------------|-------------|
| `project`      | Project name                 | _(empty)_   |
| `ssh_pattern`  | SSH key path pattern         | _(global)_  |
| `prod_branch`  | Production branch name       | `main`      |
| `dev_branch`   | Development branch name      | `develop`   |
| `github_repo`  | GitHub repository (org/name) | _(empty)_   |
| `pr_prefix`    | PR environment prefix        | `pr-`       |
| `ssh_port`     | SSH port, 1 to 65535         | `32222`     |
| `tag`          | Pre-filter by tag            | _(none)_    |
| `search`       | Pre-fill search query        | _(none)_    |

The page pastes the settings into shell commands, so it ignores a query parameter that breaks its rule:

- `project`: lowercase letters, digits and hyphens, starting with a letter or a digit
- `prod_branch`, `dev_branch`: letters, digits and `_ . / @ + -`, starting with a letter, a digit or `_ . @ +`
- `github_repo`: `owner/name`, each part made of letters, digits and `_ . -`
- `pr_prefix`: letters, digits, `_` and `-`
- `ssh_port`: a number from 1 to 65535 with no leading zero
- `ssh_pattern`: letters, digits, `_ . / + @ -` and `{PROJECT}`, with an optional leading `$HOME/` or `~/`

The share link leaves out a setting that breaks its rule. Values you type into the settings fields go into the commands as you typed them.

## Command categories

| Tag        | Commands                                                          |
|------------|-------------------------------------------------------------------|
| auth       | Login, whoami, list variables, get project key                    |
| setup      | Branches, PR deploy, env limit, auto-idle, prod env, Shield, package token |
| variables  | Shield user/pass, GitHub token, package token, debug mode         |
| deploy     | Deploy branch, redeploy latest (with optional DB override)        |
| ssh        | SSH to environment (Lagoon CLI + direct SSH)                      |
| data       | Copy DB from/to environment, sync files up/down via rsync         |
| users      | Add/delete user, add user to group/project group                  |
| custom     | Run any custom Lagoon command                                     |

## Tech stack

- Single HTML file, no build step
- Water.css (dark theme) from CDN
- Plain JavaScript, no frameworks
- Playwright tests
- ESLint + Stylelint

## Security

Lagoon Command Generator runs in your browser and keeps your settings in its `localStorage`. Its only network request loads the Water.css stylesheet from jsDelivr. It handles each kind of outside input this way:

- **Shared links:** the page accepts a URL parameter only when the value matches the rules in [Supported query parameters](#supported-query-parameters).
- **Imported configuration:** the page imports only the keys that its export writes. A top-level setting of the wrong type leaves the stored value as it is. A wrong-type field inside an imported group, such as `setup` or `global`, falls back to its default.
- **Rendered values:** branch names and other settings appear on the page as text, so they can't add markup.
- **Content Security Policy:** the policy allows only the page's own script, by its hash. The stylesheet loads with a Subresource Integrity hash.

The commands run in your shell with your Lagoon and SSH credentials. Read each command before you run it, especially when its values came from a link someone sent you.

To report a vulnerability or verify a signed release, follow [SECURITY.md](SECURITY.md).

## Contributing

To run the linters and tests, follow [CONTRIBUTING.md](CONTRIBUTING.md). To release a version, follow [RELEASING.md](RELEASING.md).
