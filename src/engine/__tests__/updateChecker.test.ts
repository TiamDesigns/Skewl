import { describe, expect, it } from 'vitest';
import {
  ALLOWED_RELEASE_PREFIX,
  checkGithubReleaseUpdate,
  compareSemver,
  formatLastCheckedRelative,
  GITHUB_LATEST_RELEASE_WEB,
  isNewerVersion,
  parseSemver,
  sanitizeExternalReleaseUrl,
  selectAssetDownloadUrl,
} from '../updateChecker';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Cross-Platform GitHub Release Update Checker', () => {
  it('parses and compares semantic versions accurately and rejects prereleases', () => {
    expect(parseSemver('v1.7.0')).toEqual({
      major: 1,
      minor: 7,
      patch: 0,
      prerelease: null,
    });
    expect(parseSemver('2.0.1-beta.1')).toEqual({
      major: 2,
      minor: 0,
      patch: 1,
      prerelease: 'beta.1',
    });
    expect(parseSemver('not-a-version')).toBeNull();

    expect(compareSemver('1.7.0', '1.6.1')).toBe(1);
    expect(compareSemver('1.6.1', '1.7.0')).toBe(-1);
    expect(compareSemver('v1.7.0', '1.7.0')).toBe(0);
    expect(compareSemver('1.10.0', '1.7.9')).toBe(1);

    expect(isNewerVersion('v1.7.0', '1.6.1')).toBe(true);
    expect(isNewerVersion('1.7.0', '1.7.0')).toBe(false);
    expect(isNewerVersion('1.6.0', '1.7.0')).toBe(false);
    expect(isNewerVersion('1.8.0-rc.1', '1.7.0')).toBe(false);
  });

  it('selects platform-specific installer assets and sanitizes external URLs', () => {
    const assets = [
      {
        name: 'Skewl-1.8.0-Setup.exe',
        browser_download_url: `${ALLOWED_RELEASE_PREFIX}releases/download/v1.8.0/Skewl-1.8.0-Setup.exe`,
      },
      {
        name: 'Skewl-1.8.0-Portable.exe',
        browser_download_url: `${ALLOWED_RELEASE_PREFIX}releases/download/v1.8.0/Skewl-1.8.0-Portable.exe`,
      },
      {
        name: 'Skewl-1.8.0-Android.apk',
        browser_download_url: `${ALLOWED_RELEASE_PREFIX}releases/download/v1.8.0/Skewl-1.8.0-Android.apk`,
      },
      {
        name: 'Skewl-1.8.0-Evil.apk',
        browser_download_url: 'https://evil.example.com/Skewl-1.8.0-Evil.apk',
      },
    ];

    const fallbackUrl = `${ALLOWED_RELEASE_PREFIX}releases/tag/v1.8.0`;

    expect(selectAssetDownloadUrl(assets, 'android', fallbackUrl)).toEqual({
      downloadUrl: `${ALLOWED_RELEASE_PREFIX}releases/download/v1.8.0/Skewl-1.8.0-Android.apk`,
      assetName: 'Skewl-1.8.0-Android.apk',
    });
    expect(selectAssetDownloadUrl(assets, 'windows-portable', fallbackUrl)).toEqual({
      downloadUrl: `${ALLOWED_RELEASE_PREFIX}releases/download/v1.8.0/Skewl-1.8.0-Portable.exe`,
      assetName: 'Skewl-1.8.0-Portable.exe',
    });
    expect(selectAssetDownloadUrl(assets, 'windows-nsis', fallbackUrl)).toEqual({
      downloadUrl: `${ALLOWED_RELEASE_PREFIX}releases/download/v1.8.0/Skewl-1.8.0-Setup.exe`,
      assetName: 'Skewl-1.8.0-Setup.exe',
    });
    expect(selectAssetDownloadUrl(assets, 'web', fallbackUrl)).toEqual({
      downloadUrl: fallbackUrl,
      assetName: null,
    });

    expect(sanitizeExternalReleaseUrl('https://evil.example.com/phish')).toBe(
      GITHUB_LATEST_RELEASE_WEB,
    );
    expect(sanitizeExternalReleaseUrl(`${ALLOWED_RELEASE_PREFIX}releases/tag/v1.8.0`)).toBe(
      `${ALLOWED_RELEASE_PREFIX}releases/tag/v1.8.0`,
    );
  });

  it('formats relative check timestamps cleanly', () => {
    const now = 1_750_000_000_000;
    expect(formatLastCheckedRelative(null, now)).toBe('Never');
    expect(formatLastCheckedRelative(now - 10_000, now)).toBe('Just now');
    expect(formatLastCheckedRelative(now - 5 * 60_000, now)).toBe('5m ago');
    expect(formatLastCheckedRelative(now - 3 * 3_600_000, now)).toBe('3h ago');
  });

  it('detects newer GitHub release for Android and detects up-to-date state', async () => {
    const newerMockFetch = (async () =>
      jsonResponse({
        tag_name: 'v1.8.0',
        html_url: `${ALLOWED_RELEASE_PREFIX}releases/tag/v1.8.0`,
        body: '### Highlights\n- Faster notes sync',
        draft: false,
        prerelease: false,
        assets: [
          {
            name: 'Skewl-1.8.0-Android.apk',
            browser_download_url: `${ALLOWED_RELEASE_PREFIX}releases/download/v1.8.0/Skewl-1.8.0-Android.apk`,
          },
        ],
      })) as unknown as typeof fetch;

    const avail = await checkGithubReleaseUpdate('1.7.0', 'android', {
      silent: true,
      fetchFn: newerMockFetch,
    });
    expect(avail.status).toBe('available');
    expect(avail.availableVersion).toBe('1.8.0');
    expect(avail.platform).toBe('android');
    expect(avail.assetName).toBe('Skewl-1.8.0-Android.apk');
    expect(avail.downloadUrl).toBe(
      `${ALLOWED_RELEASE_PREFIX}releases/download/v1.8.0/Skewl-1.8.0-Android.apk`,
    );
    expect(avail.releaseNotes).toContain('Faster notes sync');
    expect(avail.canAutoInstall).toBe(false);

    const upToDate = await checkGithubReleaseUpdate('1.8.0', 'android', {
      silent: false,
      fetchFn: newerMockFetch,
    });
    expect(upToDate.status).toBe('not-available');
    expect(upToDate.availableVersion).toBeNull();
  });

  it('falls back to github.com/releases/latest JSON when api.github.com is rate-limited (403/429)', async () => {
    let calls = 0;
    const rateLimitedFetch = (async (input: RequestInfo | URL) => {
      calls += 1;
      const url = String(input);
      if (url.includes('api.github.com')) {
        return jsonResponse({ message: 'API rate limit exceeded' }, 403);
      }
      return jsonResponse({ tag_name: 'v1.9.0' }, 200);
    }) as unknown as typeof fetch;

    const res = await checkGithubReleaseUpdate('1.7.0', 'android', {
      fetchFn: rateLimitedFetch,
    });
    expect(calls).toBe(2);
    expect(res.status).toBe('available');
    expect(res.availableVersion).toBe('1.9.0');
    expect(res.downloadUrl).toBe(
      `${ALLOWED_RELEASE_PREFIX}releases/download/v1.9.0/Skewl-1.9.0-Android.apk`,
    );
  });

  it('skips draft/prerelease releases and returns friendly error on network failures', async () => {
    const draftFetch = (async () =>
      jsonResponse({
        tag_name: 'v2.0.0',
        draft: true,
        prerelease: false,
      })) as unknown as typeof fetch;
    const draftRes = await checkGithubReleaseUpdate('1.7.0', 'web', { fetchFn: draftFetch });
    expect(draftRes.status).toBe('not-available');

    const failingFetch = (async () => {
      throw new Error('Failed to fetch');
    }) as unknown as typeof fetch;
    const errRes = await checkGithubReleaseUpdate('1.7.0', 'web', { fetchFn: failingFetch });
    expect(errRes.status).toBe('error');
    expect(errRes.error).toContain('internet connection');
    expect(typeof errRes.lastCheckedAt).toBe('number');
  });
});
