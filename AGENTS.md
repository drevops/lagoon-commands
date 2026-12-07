# AGENTS.md

This file provides guidance to AI agents when working with
code in this repository.

## Project Overview

Single-page HTML application that generates ready-to-use Lagoon CLI commands with project-specific values pre-filled. No build step, no framework: 1 `index.html` file using Water.css (dark theme) from a CDN and plain JavaScript.

## Architecture

Everything lives in `index.html`:

- **CSS** - custom properties for tag colors, settings panel, search bar, command cards, copy buttons and inline controls
- **HTML** - settings panel, search and filter bar, tag filter pills, export variables block and command cards container
- **JavaScript** - command definitions array, rendering, filtering (text search and tag pills), localStorage persistence, URL query parameter pre-fill, share link generation, regex validation for branch patterns and copy-to-clipboard

Commands are defined as data objects with `title`, `tpl` (with variants such as `tplBranch` and `tplPr`), `tags` and optional inline controls (checkboxes, inputs). The render loop builds cards, substitutes `{{PROJECT}}` and the other `{{...}}` template variables, and wires up copy buttons.

## Development

Open `index.html` in a browser. No server, build or install is needed to run the page.

### Commands

```bash
# Install dependencies and the Playwright browser
npm ci
npx playwright install chromium

# Run all linters (ESLint, Stylelint)
npm run lint

# Auto-fix code style issues
npm run lint-fix

# Run the Playwright tests
npm run test
```

## Query Parameters

`?project=X&ssh_pattern=X&prod_branch=X&dev_branch=X&github_repo=X&ssh_port=X&tag=X&search=X`

## CI/CD

- `.github/workflows/test-nodejs.yml` - Lints `index.html` and runs the Playwright tests
- `.github/workflows/release-nodejs.yml` - Runs on the tag that `npm version` creates: checks it matches `package.json`, writes the tag into the footer of `index.html`, signs its checksum with GPG, attaches it with its provenance attestation to the release, publishes the release and deploys the latest release to GitHub Pages

## Releasing

`RELEASING.md` describes how to release the project: where a release starts,
what each release workflow publishes and the setup it needs. When asked to
release a version, follow it. Update it in the same change as any release
workflow.

## Security audit

`.github/workflows/audit.yml` runs OpenSSF Scorecard and CodeQL. The results
appear under **Security > Code scanning** in the GitHub repository.

## Updating from the template

This project was generated from a template and can pull the template's latest
infrastructure (CI workflows, linting and test configuration, Docker, and docs)
at any time. When you are asked to "update scaffold", fetch the updater skill
from the template repository into the local `.claude/skills/` directory, then
invoke it:

1. Create the target directory if it does not exist:

   ```bash
   mkdir -p .claude/skills/update-consumer-scaffold
   ```

2. Download the skill:

   ```bash
   curl -sSL https://raw.githubusercontent.com/AlexSkrypnyk/scaffold/main/.scaffold/skills/update-consumer-scaffold/SKILL.md -o .claude/skills/update-consumer-scaffold/SKILL.md
   ```

3. Invoke the `update-consumer-scaffold` skill and follow its steps.

The skill directory is fetched on demand and is git-ignored - it is not
committed to the project.

## Configure the GitHub repository

When you are asked to configure the project's GitHub repository (settings,
labels or branch protection), run the following command in the project root:

```bash
curl -fsSL https://getscaffold.dev/install.sh | bash -s -- github
```

It needs GitHub CLI (`gh`) and a token in `SCAFFOLD_GITHUB_TOKEN`; it never
uses the logged-in `gh` account. It leaves the project files untouched. Add
`--dry-run` to print the changes without making them, and run with `--help`
for the section options.
