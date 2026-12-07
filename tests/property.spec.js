const fc = require('fast-check');
const { test, expect } = require('@playwright/test');

const PAGE = 'index.html';

// Characters a shell treats specially, written here rather than read from the
// page so the tests do not share a mistake with the code.
const SHELL_METACHARACTERS = [';', '&', '|', '$', '`', '(', ')', '<', '>', '"', "'", '\\', ' ', '\t', '\n', '*', '?', '!', '{', '}', '[', ']', '#', '~', '='];
const URL_KEYS = ['project', 'ssh_pattern', 'prod_branch', 'dev_branch', 'github_repo', 'pr_prefix', 'ssh_port'];

const lower = 'abcdefghijklmnopqrstuvwxyz0123456789'.split('');
const mixed = lower.concat('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''));
const word = (chars, minLength, maxLength) => fc.array(fc.constantFrom(...chars), { minLength, maxLength }).map((a) => a.join(''));

const branchStart = mixed.concat(['.', '_', '@', '+']);
const branch = fc.tuple(word(branchStart, 1, 1), word(branchStart.concat(['/', '-']), 0, 40)).map(([a, b]) => a + b);

const validValues = {
  project: fc.tuple(word(lower, 1, 1), word(lower.concat(['-']), 0, 30)).map(([a, b]) => a + b),
  prod_branch: branch,
  dev_branch: branch,
  github_repo: fc.tuple(word(mixed.concat(['-', '_', '.']), 1, 20), word(mixed.concat(['-', '_', '.']), 1, 20)).map(([a, b]) => a + '/' + b),
  pr_prefix: word(mixed.concat(['-', '_']), 1, 10),
  ssh_port: fc.integer({ min: 1, max: 65535 }).map(String),
  ssh_pattern: fc.tuple(fc.constantFrom('', '$HOME', '~'), word(mixed.concat(['/', '.', '_', '-', '@', '+']), 1, 20), fc.boolean()).map(([prefix, body, withProject]) => prefix + '/' + body + (withProject ? '{PROJECT}' : '')),
};

// Inserts 1 shell metacharacter into a valid value. '$' and braces are left
// out for the SSH key pattern, whose '$HOME' and '{PROJECT}' are allowed.
const invalidValue = (key) => {
  const chars = key === 'ssh_pattern' ? SHELL_METACHARACTERS.filter((c) => !['$', '{', '}', '~'].includes(c)) : SHELL_METACHARACTERS;
  return fc.tuple(validValues[key], fc.constantFrom(...chars), fc.nat()).map(([value, c, n]) => {
    const at = n % (value.length + 1);
    return value.slice(0, at) + c + value.slice(at);
  });
};

test.beforeEach(async ({ page }) => {
  await page.goto(PAGE);
});

test.describe('environment names', () => {
  test('safeEnvName keeps only lowercase letters, digits and hyphens', async ({ page }) => {
    await fc.assert(fc.asyncProperty(fc.string({ unit: 'binary-ascii', maxLength: 80 }), async (branch) => {
      const env = await page.evaluate((b) => safeEnvName(b), branch);
      expect(env).toMatch(/^[a-z0-9-]*$/);
      expect(env).toHaveLength(branch.length);
      const again = await page.evaluate((e) => safeEnvName(e), env);
      expect(again).toBe(env);
    }));
  });

  test('sshEnvName fits the 58 character budget and stays sanitised', async ({ page }) => {
    const project = fc.tuple(word(lower, 1, 1), word(lower.concat(['-']), 0, 52)).map(([a, b]) => a + b);
    await fc.assert(fc.asyncProperty(project, fc.string({ unit: 'binary-ascii', maxLength: 120 }), async (p, branch) => {
      const [env, safe] = await page.evaluate(([pp, b]) => [sshEnvName(pp, b), safeEnvName(b)], [p, branch]);
      expect(env).toMatch(/^[a-z0-9-]*$/);
      expect(p.length + env.length).toBeLessThanOrEqual(58);
      if (p.length + safe.length <= 58) {
        expect(env).toBe(safe);
      }
      else {
        expect(env).toMatch(/-[0-9a-f]{4}$/);
        expect(safe.startsWith(env.slice(0, -5))).toBe(true);
      }
    }));
  });
});

test.describe('URL parameter validation', () => {
  for (const key of URL_KEYS) {
    test(`accepts every valid ${key}`, async ({ page }) => {
      await fc.assert(fc.asyncProperty(validValues[key], async (value) => {
        const valid = await page.evaluate(([k, v]) => isValidUrlParam(k, v), [key, value]);
        expect(valid).toBe(true);
      }));
    });

    test(`rejects a ${key} with a shell metacharacter`, async ({ page }) => {
      await fc.assert(fc.asyncProperty(invalidValue(key), async (value) => {
        const valid = await page.evaluate(([k, v]) => isValidUrlParam(k, v), [key, value]);
        expect(valid).toBe(false);
      }));
    });
  }

  test('rejects a shell expansion in the SSH key pattern', async ({ page }) => {
    const expansion = fc.tuple(validValues.ssh_pattern, fc.constantFrom('$(id)', '`id`', '${IFS}', '$PATH', '{a,b}', '$HOME'), fc.nat()).map(([value, e, n]) => {
      const at = 1 + (n % value.length);
      return value.slice(0, at) + e + value.slice(at);
    });
    await fc.assert(fc.asyncProperty(expansion, async (value) => {
      const valid = await page.evaluate((v) => isValidUrlParam('ssh_pattern', v), value);
      expect(valid).toBe(false);
    }));
  });

  test('rejects a branch starting with a hyphen or a slash', async ({ page }) => {
    const leading = fc.tuple(fc.constantFrom('-', '/'), branch, fc.constantFrom('prod_branch', 'dev_branch'));
    await fc.assert(fc.asyncProperty(leading, async ([first, rest, key]) => {
      const valid = await page.evaluate(([k, v]) => isValidUrlParam(k, v), [key, first + rest]);
      expect(valid).toBe(false);
    }));
  });

  test('rejects unknown keys', async ({ page }) => {
    await fc.assert(fc.asyncProperty(fc.string().filter((k) => !URL_KEYS.includes(k)), async (key) => {
      const valid = await page.evaluate((k) => isValidUrlParam(k, 'main'), key);
      expect(valid).toBe(false);
    }));
  });
});

test.describe('environment labels', () => {
  test('appendEnvLabel renders any branch name as text', async ({ page }) => {
    await fc.assert(fc.asyncProperty(fc.string({ unit: 'grapheme', maxLength: 60 }), async (branch) => {
      const result = await page.evaluate((b) => {
        const button = document.createElement('button');
        appendEnvLabel(button, 'Production', b);
        return { text: button.textContent, elements: button.querySelectorAll('*').length, code: button.querySelector('code').textContent };
      }, branch);
      expect(result).toEqual({ text: 'Production ' + branch, elements: 1, code: branch });
    }));
  });
});
