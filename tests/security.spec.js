const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { test, expect } = require('@playwright/test');

const PAGE = 'index.html';
const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test.beforeEach(async ({ page }) => {
  await page.goto(PAGE);
  await page.evaluate(() => localStorage.clear());
  await page.goto(PAGE);
});

// ---------------------------------------------------------------------------
// Branch names in the environment selector.
// ---------------------------------------------------------------------------

test.describe('environment selector markup', () => {
  const fields = { prodBranch: 'Production', devBranch: 'Development' };

  for (const [key, label] of Object.entries(fields)) {
    test(`renders a saved ${key} as text`, async ({ page }) => {
      const payload = '<img src=x id=xss-probe>';
      await page.evaluate(([k, v]) => {
        localStorage.setItem('project', JSON.stringify('proj'));
        localStorage.setItem(k, JSON.stringify(v));
      }, [key, payload]);
      await page.goto(PAGE + '?tag=deploy');

      await expect(page.locator('#xss-probe')).toHaveCount(0);
      const button = page.locator('.cmd-group[data-group="deploy"] .cmd-card').first().locator('.env-btn', { hasText: label });
      await expect(button.locator('code')).toHaveText(payload);
    });
  }
});

// ---------------------------------------------------------------------------
// URL query parameters.
// ---------------------------------------------------------------------------

test.describe('URL query parameter validation', () => {
  const cases = [
    { name: 'project with a command separator', query: 'project=' + encodeURIComponent('proj; rm -rf ~'), field: '#s-project', expected: '' },
    { name: 'project with uppercase letters', query: 'project=Proj', field: '#s-project', expected: '' },
    { name: 'production branch with command substitution', query: 'prod_branch=' + encodeURIComponent('main$(id)'), field: '#s-prod-branch', expected: 'main' },
    { name: 'production branch starting with a hyphen', query: 'prod_branch=' + encodeURIComponent('-x'), field: '#s-prod-branch', expected: 'main' },
    { name: 'development branch with backticks', query: 'dev_branch=' + encodeURIComponent('dev`id`'), field: '#s-dev-branch', expected: 'develop' },
    { name: 'development branch with markup', query: 'dev_branch=' + encodeURIComponent('<b>x</b>'), field: '#s-dev-branch', expected: 'develop' },
    { name: 'GitHub repository with a pipe', query: 'github_repo=' + encodeURIComponent('org/repo|sh'), field: '#s-github-repo', expected: '' },
    { name: 'GitHub repository without an owner', query: 'github_repo=repo', field: '#s-github-repo', expected: '' },
    { name: 'PR prefix with a space', query: 'pr_prefix=' + encodeURIComponent('pr -'), field: '#s-pr-prefix', expected: 'pr-' },
    { name: 'SSH port above 65535', query: 'ssh_port=70000', field: '#s-ssh-port', expected: '32222' },
    { name: 'SSH port with a letter', query: 'ssh_port=22a', field: '#s-ssh-port', expected: '32222' },
  ];

  for (const c of cases) {
    test(`ignores a ${c.name}`, async ({ page }) => {
      await page.goto(PAGE + '?' + c.query);
      await expect(page.locator(c.field)).toHaveValue(c.expected);
    });
  }

  for (const value of ['$(curl evil)/key', '$HOMEfoo/.ssh/id', '~user/.ssh/id']) {
    test(`ignores the SSH key pattern ${value}`, async ({ page }) => {
      await page.goto(PAGE + '?project=proj&ssh_pattern=' + encodeURIComponent(value));
      const pattern = await page.evaluate(() => state.sshKeyPattern);
      expect(pattern).toBe('');
    });
  }

  test('accepts valid values for every parameter', async ({ page }) => {
    const params = new URLSearchParams({
      project: 'my-proj2',
      prod_branch: 'release/1.2.3',
      dev_branch: 'feature/ABC-12_x',
      github_repo: 'my-org/my.repo',
      pr_prefix: 'pr_',
      ssh_port: '65535',
      ssh_pattern: '$HOME/.ssh/{PROJECT}_key',
    });
    await page.goto(PAGE + '?' + params.toString());

    await expect(page.locator('#s-project')).toHaveValue('my-proj2');
    await expect(page.locator('#s-prod-branch')).toHaveValue('release/1.2.3');
    await expect(page.locator('#s-dev-branch')).toHaveValue('feature/ABC-12_x');
    await expect(page.locator('#s-github-repo')).toHaveValue('my-org/my.repo');
    await expect(page.locator('#s-pr-prefix')).toHaveValue('pr_');
    await expect(page.locator('#s-ssh-port')).toHaveValue('65535');
    const pattern = await page.evaluate(() => state.sshKeyPattern);
    expect(pattern).toBe('$HOME/.ssh/{PROJECT}_key');
  });
});

test.describe('share link validation', () => {
  test('leaves out a value that the URL parameter rules reject', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.locator('#s-project').fill('MyProj');
    await page.locator('#s-github-repo').fill('acme/site');
    await page.locator('#s-prod-branch').fill('live; id');
    await page.locator('#share-link-btn').click();

    const link = new URL(await page.evaluate(() => navigator.clipboard.readText()));
    expect(link.searchParams.get('project')).toBeNull();
    expect(link.searchParams.get('prod_branch')).toBeNull();
    expect(link.searchParams.get('github_repo')).toBe('acme/site');
  });
});

// ---------------------------------------------------------------------------
// Config import.
// ---------------------------------------------------------------------------

test.describe('config import validation', () => {
  async function importConfig(page, config) {
    await page.locator('#global-settings-btn').click();
    await page.locator('.collapsible-toggle', { hasText: 'Import / Export' }).click();
    await page.locator('#config-import').fill(config);
    await page.locator('#config-import-btn').click();
  }

  test('imports only the keys that the export writes', async ({ page }) => {
    page.on('dialog', (dialog) => dialog.accept());
    await importConfig(page, JSON.stringify({ prodBranch: 'live', unknownKey: 'x' }));
    await page.waitForLoadState('load');

    await expect(page.locator('#s-prod-branch')).toHaveValue('live');
    const unknown = await page.evaluate(() => localStorage.getItem('unknownKey'));
    expect(unknown).toBeNull();
  });

  test('falls back to the default for a wrong-type field inside an imported group', async ({ page }) => {
    page.on('dialog', (dialog) => dialog.accept());
    await importConfig(page, JSON.stringify({ setup: { envLimit: 'bad', prodEnv: 'live-env', autoIdle: 'no' } }));
    await page.waitForLoadState('load');

    const setup = await page.evaluate(() => state.setup);
    expect(setup).toMatchObject({ envLimit: 4, prodEnv: 'live-env', autoIdle: true });
  });

  test('keeps the stored setting when the imported value has the wrong type', async ({ page }) => {
    await page.evaluate(() => {
      localStorage.setItem('prodBranch', JSON.stringify('live'));
      localStorage.setItem('useCustomSsh', 'true');
      localStorage.setItem('setup', JSON.stringify({ envLimit: 7 }));
    });
    await page.reload();
    page.on('dialog', (dialog) => dialog.accept());
    await importConfig(page, JSON.stringify({ project: 'typed', prodBranch: 5, useCustomSsh: 'yes', setup: [1] }));
    await page.waitForLoadState('load');

    await expect(page.locator('#s-project')).toHaveValue('typed');
    await expect(page.locator('#s-prod-branch')).toHaveValue('live');
    const stored = await page.evaluate(() => [state.useCustomSsh, state.setup.envLimit, localStorage.getItem('prodBranch')]);
    expect(stored).toEqual([true, 7, '"live"']);
  });

  const nested = {
    'global settings': { global: { prodBranch: 5, sshPattern: ['x'] } },
    'setup settings': { setup: { branchesCustom: 5, envLimit: 'x', prodEnv: {}, branches: { main: 'yes' } } },
    'inline parameters': { inlineParams: { 17: 'x', 18: { _envType: 'custom', _customBranch: 5 } } },
    'inline booleans in text settings': { inlineParams: { 18: { _envType: 'custom', _customBranch: true } } },
    'saved projects': { project: 'x', projects: { x: { prodBranch: 5, sshKeyPattern: null } } },
  };

  for (const [name, config] of Object.entries(nested)) {
    test(`renders every command after importing ${name} of the wrong type`, async ({ page }) => {
      const total = await page.locator('.cmd-card').count();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('dialog', (dialog) => dialog.accept());
      await importConfig(page, JSON.stringify(config));
      await page.waitForLoadState('load');
      await expect(page.locator('#count-bar')).toContainText('Showing all');

      // Picking the saved project reads its settings.
      await page.locator('#s-project').fill('');
      await page.locator('#s-project').focus();
      const saved = page.locator('#project-dropdown .project-item');
      if (config.projects) {
        await expect(saved).toHaveCount(1);
        await saved.first().dispatchEvent('mousedown');
        await expect(page.locator('#s-project')).toHaveValue('x');
      }

      await expect(page.locator('.cmd-card')).toHaveCount(total);
      expect(errors).toEqual([]);
    });
  }

  test('keeps every value that the page itself saves across a reload', async ({ page }) => {
    await page.locator('#s-project').fill('proj');
    await page.locator('#s-prod-branch').fill('live');

    const deployCard = page.locator('.cmd-group[data-group="deploy"] .cmd-card').first();
    await deployCard.locator('.env-btn', { hasText: 'Custom' }).click();
    await deployCard.locator('.env-custom-input').fill('feature/x');
    await deployCard.getByLabel('Override database').check();

    await page.locator('.cmd-card .inline-number').fill('8');
    await page.locator('.cmd-card input[placeholder="(prod branch)"]').fill('prod-env');
    await page.locator('.cmd-card input[id^="br-master-"]').check();
    await page.locator('#save-settings-btn').click();
    const before = await page.evaluate(() => JSON.stringify({ setup: state.setup, inline: state.inlineParams, prod: state.prodBranch }));

    await page.reload();
    const after = await page.evaluate(() => JSON.stringify({ setup: state.setup, inline: state.inlineParams, prod: state.prodBranch }));
    expect(JSON.parse(after)).toEqual(JSON.parse(before));
    expect(JSON.parse(after).setup).toMatchObject({ envLimit: 8, prodEnv: 'prod-env', branches: { master: true } });
    expect(Object.values(JSON.parse(after).inline)).toContainEqual(expect.objectContaining({ _envType: 'custom', _customBranch: 'feature/x', _dbOverride: true }));
  });

  for (const raw of ['[1, 2]', 'null', '"text"']) {
    test(`rejects ${raw} without writing it`, async ({ page }) => {
      const messages = [];
      page.on('dialog', (dialog) => {
        messages.push(dialog.message());
        dialog.accept();
      });
      await importConfig(page, raw);

      await expect.poll(() => messages.length).toBe(1);
      expect(messages[0]).toContain('Invalid configuration');
      const keys = await page.evaluate(() => Object.keys(localStorage));
      expect(keys).not.toContain('0');
    });
  }
});

// ---------------------------------------------------------------------------
// Content Security Policy.
// ---------------------------------------------------------------------------

test.describe('content security policy', () => {
  // The page writes its only script tag as '<script>', so slicing on the exact
  // markup returns the bytes the browser hashes.
  const scripts = SOURCE.split('<script>').slice(1).map((part) => part.slice(0, part.indexOf('</script>')));
  const policy = (SOURCE.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/) || [])[1] || '';

  test('allows exactly the inline scripts in the page by hash', () => {
    expect(scripts.length).toBeGreaterThan(0);
    expect(SOURCE.toLowerCase().split('<script').length - 1, 'Write every script tag as a plain <script>.').toBe(scripts.length);
    const allowed = [...policy.matchAll(/'(sha256-[^']+)'/g)].map((m) => m[1]).sort();
    const actual = scripts.map((s) => 'sha256-' + crypto.createHash('sha256').update(s).digest('base64')).sort();
    expect(allowed, 'Update the sha256 hash in the Content-Security-Policy meta tag.').toEqual(actual);
  });

  test('blocks everything the page does not load', () => {
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("base-uri 'self'");
    expect(policy).toContain("form-action 'none'");
    expect(policy).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
  });

  test('has no inline event handlers or javascript: URLs', () => {
    expect(SOURCE).not.toMatch(/\son[a-z]+\s*=\s*["']/i);
    expect(SOURCE).not.toMatch(/javascript:/i);
  });

  test('has no dynamic code evaluation or network requests in scripts', () => {
    for (const script of scripts) {
      expect(script).not.toMatch(/\beval\s*\(/);
      expect(script).not.toMatch(/new\s+Function\s*\(/);
      expect(script).not.toMatch(/set(Timeout|Interval)\s*\(\s*['"`]/);
      expect(script).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
    }
  });

  test('loads the stylesheet from the CDN with an integrity hash', () => {
    const links = [...SOURCE.matchAll(/<link [^>]*href="https:\/\/[^"]+"[^>]*>/g)].map((m) => m[0]);
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toMatch(/integrity="sha384-[A-Za-z0-9+/=]+"/);
      expect(link).toContain('crossorigin="anonymous"');
      expect(link).not.toMatch(/@\d+\//);
    }
  });

  test('raises no violation across the main flows', async ({ page }) => {
    await page.addInitScript(() => {
      window.cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        window.cspViolations.push(e.violatedDirective + ' ' + e.blockedURI);
      });
    });
    page.on('dialog', (dialog) => dialog.accept());
    await page.goto(PAGE + '?project=proj&prod_branch=main&tag=deploy');

    const deployCard = page.locator('.cmd-group[data-group="deploy"] .cmd-card').first();
    await deployCard.locator('.env-btn', { hasText: 'Development' }).click();
    await page.locator('.tag-filter-btn[data-tag="deploy"]').click();
    await page.locator('#search').fill('ssh');
    await page.locator('#search-clear').click();
    await page.locator('#global-settings-btn').click();
    await page.locator('.collapsible-toggle', { hasText: 'Import / Export' }).click();
    await page.locator('#config-import').fill(JSON.stringify({ project: 'other' }));
    // The import reloads the page, which clears the list.
    expect(await page.evaluate(() => window.cspViolations)).toEqual([]);
    await page.locator('#config-import-btn').click();
    await page.waitForLoadState('load');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('project'))).toBe('"other"');

    const violations = await page.evaluate(() => window.cspViolations);
    expect(violations).toEqual([]);
  });
});
