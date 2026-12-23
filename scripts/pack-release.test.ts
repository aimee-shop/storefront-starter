import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_REPO_ROOT, isExcluded, packRelease, scanForSecrets } from './pack-release';

describe('isExcluded', () => {
  it('[STLOAD-15] excludes dispatch files and flags embedded runtime store IDs', () => {
    expect(isExcluded('.aimee/handoff.md')).toBe(true);
    const value = '00000000-0000-4000-8000-000000000001';
    expect(scanForSecrets('lib/config.ts', value)).toHaveLength(1);
    expect(scanForSecrets('lib/config.test.ts', value)).toEqual([]);
  });

  it('keeps template source and .env.example', () => {
    expect(isExcluded('app/page.tsx')).toBe(false);
    expect(isExcluded('.env.example')).toBe(false);
    expect(isExcluded('package-lock.json')).toBe(false);
  });

  it('drops private CI, env files, and caches', () => {
    expect(isExcluded('.gitlab-ci.yml')).toBe(true);
    expect(isExcluded('renovate.json')).toBe(true);
    expect(isExcluded('docs/public-release.md')).toBe(true);
    expect(isExcluded('scripts/publish-public-release.sh')).toBe(true);
    expect(isExcluded('.env.local')).toBe(true);
    expect(isExcluded('.env')).toBe(true);
    expect(isExcluded('node_modules/left-pad/index.js')).toBe(true);
    expect(isExcluded('lhci-reports/manifest.json')).toBe(true);
  });
});

describe('scanForSecrets', () => {
  it('allows placeholders and prefix documentation', () => {
    expect(
      scanForSecrets(
        '.env.example',
        'AIMEE_API_KEY=<your-storefront-api-key>\n# pk_test_/pk_live_ prefix\n',
      ),
    ).toEqual([]);
  });

  it('flags live-looking keys', () => {
    const live = ['sk_live_', 'abcdefghijklmnop'].join('');
    const hits = scanForSecrets('oops.txt', `AIMEE_API_KEY=${live}\n`);
    expect(hits.length).toBeGreaterThan(0);
  });

  it('flags sk_ keys that omit live/test', () => {
    const raw = ['sk_', 'abcdefghijklmnop'].join('');
    const hits = scanForSecrets('oops.txt', `AIMEE_API_KEY=${raw}\n`);
    expect(hits.length).toBeGreaterThan(0);
  });
});

describe('packRelease', () => {
  it('[STLOAD-13] keeps the shopper feature and regression inventory in the public file set', () => {
    // A fresh template may have no git metadata or an empty index.
    const inventory = {
      install: ['package.json', 'package-lock.json', '.env.example'],
      cms: ['components/cms/CmsBlocks.tsx', 'lib/block-products.ts', 'lib/block-products.test.ts'],
      theme: ['lib/theme.ts', 'lib/store-config.ts', 'lib/storefront-content.test.ts'],
      responsive: ['components/layout/Header.tsx', 'components/layout/MobileNav.tsx', 'e2e/smoke/storefront.spec.ts'],
      browseAndSearch: ['app/(storefront)/products/page.tsx', 'lib/catalog-view.test.ts'],
      detail: ['app/(storefront)/products/[slug]/page.tsx', 'lib/product-availability.test.ts'],
      account: ['app/(storefront)/account/page.tsx', 'app/(storefront)/account/actions.test.ts'],
      cart: ['stores/cart-store.ts', 'stores/cart-store.test.ts'],
      checkout: ['app/(storefront)/checkout/actions.ts', 'stores/checkout-store.test.ts', 'e2e/smoke/checkout.spec.ts'],
      localization: ['lib/use-shopper-country.ts', 'stores/market-preference-store.test.ts'],
      consent: ['lib/apps/scripts/consent/customer-consent.ts', 'lib/apps/scripts/consent/customer-consent.test.ts'],
      extensions: ['components/apps/AppPackageMounts.tsx', 'components/apps/AppScriptMounts.tsx'],
      preview: ['app/aimee/block-preview/v1/page.tsx', 'app/aimee/block-preview/v1/page.test.tsx'],
      caching: ['lib/cms-content.ts', 'app/api/revalidate/route.ts', 'lib/cache-webhook.spec.ts'],
      errors: ['app/(storefront)/error.tsx', 'app/not-found.tsx'],
    };
    for (const [feature, paths] of Object.entries(inventory)) {
      const missing = paths.filter((file) => isExcluded(file) || !existsSync(join(DEFAULT_REPO_ROOT, file)));
      expect(missing, feature).toEqual([]);
    }
  });


  it('archives tracked template files and refuses gitlab-ci', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-release-test-'));
    try {
      execFileSync('git', ['init'], { cwd: dir });
      execFileSync('git', ['config', 'user.email', 'pack@test.local'], {
        cwd: dir,
      });
      execFileSync('git', ['config', 'user.name', 'Pack Test'], { cwd: dir });
      writeFileSync(
        join(dir, 'package.json'),
        JSON.stringify({ name: 'storefront-starter', version: '0.1.0' }),
      );
      writeFileSync(
        join(dir, '.env.example'),
        'AIMEE_API_KEY=<your-storefront-api-key>\n',
      );
      writeFileSync(join(dir, '.gitlab-ci.yml'), 'image: node:24-alpine\n');
      writeFileSync(join(dir, 'renovate.json'), '{}\n');
      mkdirSync(join(dir, 'docs'), { recursive: true });
      writeFileSync(join(dir, 'docs/public-release.md'), '# internal\n');
      mkdirSync(join(dir, 'scripts'), { recursive: true });
      writeFileSync(join(dir, 'scripts/publish-public-release.sh'), '#!/bin/sh\n');
      mkdirSync(join(dir, 'app'), { recursive: true });
      writeFileSync(join(dir, 'app/page.tsx'), 'export default function Page() { return null; }\n');
      execFileSync('git', ['add', '-A'], { cwd: dir });
      execFileSync('git', ['commit', '-m', 'fixture'], { cwd: dir });

      const result = packRelease({
        repoRoot: dir,
        outDir: join(dir, 'dist'),
        checkOnly: true,
      });
      expect(result.files).toContain('app/page.tsx');
      expect(result.files).toContain('.env.example');
      expect(result.files).not.toContain('.gitlab-ci.yml');
      expect(result.files).not.toContain('renovate.json');
      expect(result.files).not.toContain('docs/public-release.md');
      expect(result.files).not.toContain('scripts/publish-public-release.sh');

      vi.stubEnv('PACK_FORBIDDEN_PATTERN', 'private-example');
      writeFileSync(join(dir, 'app/image.bin'), Buffer.from('\0Private-Example'));
      execFileSync('git', ['add', 'app/image.bin'], { cwd: dir });
      expect(() => packRelease({ repoRoot: dir, outDir: dir, checkOnly: true }))
        .toThrow('app/image.bin: private merchant reference');
    } finally {
      vi.unstubAllEnvs();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
