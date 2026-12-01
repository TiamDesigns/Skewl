export const GITHUB_REPO_OWNER = 'TiamDesigns';
export const GITHUB_REPO_NAME = 'Skewl';
export const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const GITHUB_LATEST_RELEASE_WEB = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const GITHUB_RELEASES_LATEST_URL = GITHUB_LATEST_RELEASE_WEB;
export const ALLOWED_RELEASE_PREFIX = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/`;

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
}

export interface GithubReleaseAssetLike {
  name?: string;
  browser_download_url?: string;
}

interface GithubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string | null;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GithubReleaseAssetLike[];
}

export function parseSemver(raw: string | null | undefined): ParsedSemver | null {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/^v/i, '');
  if (!cleaned) return null;
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null,
  };
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  if (pa.prerelease === pb.prerelease) return 0;
  if (pa.prerelease === null) return 1;
  if (pb.prerelease === null) return -1;
  return pa.prerelease.localeCompare(pb.prerelease);
}

export function isNewerVersion(candidate: string, current: string): boolean {
  const pc = parseSemver(candidate);
  const pcur = parseSemver(current);
  if (!pc || !pcur) return false;
  if (pc.prerelease !== null) return false;
  return compareSemver(candidate, current) > 0;
}

export function sanitizeExternalReleaseUrl(url: string | null | undefined): string {
  if (typeof url === 'string' && url.startsWith(ALLOWED_RELEASE_PREFIX)) {
    return url;
  }
  return GITHUB_LATEST_RELEASE_WEB;
}

export function detectClientPlatform(): 'android' | 'web' {
  if (typeof window !== 'undefined') {
    const cap = (window as unknown as { Capacitor?: { getPlatform?: () => string } }).Capacitor;
    if (cap?.getPlatform?.() === 'android') {
      return 'android';
    }
  }
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) {
    return 'android';
  }
  return 'web';
}

export function selectAssetDownloadUrl(
  assets: GithubReleaseAssetLike[] | undefined,
  platform: 'android' | 'windows-portable' | 'windows-nsis' | 'web',
  fallbackReleaseUrl: string,
): { downloadUrl: string; assetName: string | null } {
  const safeFallback = sanitizeExternalReleaseUrl(fallbackReleaseUrl);
  const list = Array.isArray(assets) ? assets : [];

  const pickByPredicate = (fn: (nameLower: string) => boolean) => {
    for (const item of list) {
      const name = typeof item?.name === 'string' ? item.name : '';
      const url = typeof item?.browser_download_url === 'string' ? item.browser_download_url : '';
      if (!name || !url.startsWith(ALLOWED_RELEASE_PREFIX)) continue;
      if (fn(name.toLowerCase())) {
        return { downloadUrl: url, assetName: name };
      }
    }
    return null;
  };

  if (platform === 'android') {
    return (
      pickByPredicate((n) => n.endsWith('-android.apk')) ??
      pickByPredicate((n) => n.endsWith('.apk')) ?? {
        downloadUrl: safeFallback,
        assetName: null,
      }
    );
  }
  if (platform === 'windows-portable') {
    return (
      pickByPredicate((n) => n.endsWith('-portable.exe')) ?? {
        downloadUrl: safeFallback,
        assetName: null,
      }
    );
  }
  if (platform === 'windows-nsis') {
    return (
      pickByPredicate((n) => n.endsWith('-setup.exe')) ?? {
        downloadUrl: safeFallback,
        assetName: null,
      }
    );
  }
  return { downloadUrl: safeFallback, assetName: null };
}

export function formatLastCheckedRelative(ts: number | null | undefined, now = Date.now()): string {
  if (!ts || !Number.isFinite(ts)) return 'Never';
  const diffSec = Math.max(0, Math.round((now - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatGithubUpdateError(err: unknown): string {
  const raw = String(err instanceof Error ? err.message : err || 'Unknown update error');
  if (/AbortError|aborted|timeout/i.test(raw)) {
    return 'GitHub request timed out. Please try again.';
  }
  if (/Failed to fetch|NetworkError|ERR_INTERNET_DISCONNECTED|ENOTFOUND|EAI_AGAIN/i.test(raw)) {
    return 'Could not reach GitHub. Check your internet connection and try again.';
  }
  const firstLine = raw.split(/\r?\n/)[0].trim();
  return firstLine.length > 200 ? `${firstLine.slice(0, 197)}...` : firstLine;
}

export async function checkGithubReleaseUpdate(
  currentVersion: string,
  platform: 'android' | 'web',
  opts?: { silent?: boolean; fetchFn?: typeof fetch; timeoutMs?: number },
): Promise<DesktopUpdateState> {
  const silent = Boolean(opts?.silent);
  const fetchFn = opts?.fetchFn ?? globalThis.fetch;
  const timeoutMs = opts?.timeoutMs ?? 12000;

  const baseErrorState = (msg: string): DesktopUpdateState => ({
    status: 'error',
    currentVersion,
    availableVersion: null,
    releaseNotes: null,
    releaseUrl: GITHUB_LATEST_RELEASE_WEB,
    percent: 0,
    transferredBytes: 0,
    totalBytes: 0,
    bytesPerSecond: 0,
    error: msg,
    isPortable: false,
    lastCheckedAt: Date.now(),
    silent,
    platform,
    canAutoInstall: false,
    downloadUrl: null,
    assetName: null,
    source: 'github-api',
  });

  if (typeof fetchFn !== 'function') {
    return baseErrorState('Network fetch is unavailable in this environment.');
  }

  const fetchWithTimeout = async (url: string, accept: string) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer =
      controller && timeoutMs > 0
        ? globalThis.setTimeout(() => controller.abort(), timeoutMs)
        : null;
    try {
      return await fetchFn(url, {
        headers: { Accept: accept },
        cache: 'no-store',
        signal: controller?.signal,
      });
    } finally {
      if (timer !== null) globalThis.clearTimeout(timer);
    }
  };

  try {
    const apiRes = await fetchWithTimeout(GITHUB_LATEST_RELEASE_API, 'application/vnd.github+json');

    // Shared networks/campus NATs frequently hit api.github.com anonymous 60 req/hr limit (403/429);
    // fall back to github.com/releases/latest JSON endpoint which has no strict REST API quota.
    if (apiRes.status === 403 || apiRes.status === 429) {
      const webRes = await fetchWithTimeout(GITHUB_LATEST_RELEASE_WEB, 'application/json');
      if (!webRes.ok) {
        return baseErrorState(`GitHub release check failed (HTTP ${webRes.status}).`);
      }
      const webData = (await webRes.json()) as { tag_name?: string };
      const tag = String(webData?.tag_name ?? '').trim();
      const parsed = parseSemver(tag);
      if (!tag || !parsed) {
        return {
          status: 'not-available',
          currentVersion,
          availableVersion: null,
          releaseNotes: null,
          releaseUrl: GITHUB_LATEST_RELEASE_WEB,
          percent: 0,
          transferredBytes: 0,
          totalBytes: 0,
          bytesPerSecond: 0,
          error: null,
          isPortable: false,
          lastCheckedAt: Date.now(),
          silent,
          platform,
          canAutoInstall: false,
          downloadUrl: null,
          assetName: null,
          source: 'github-api',
        };
      }
      const cleanVer = `${parsed.major}.${parsed.minor}.${parsed.patch}`;
      const tagUrl = sanitizeExternalReleaseUrl(
        `${ALLOWED_RELEASE_PREFIX}releases/tag/${tag}`,
      );
      if (!isNewerVersion(cleanVer, currentVersion)) {
        return {
          status: 'not-available',
          currentVersion,
          availableVersion: null,
          releaseNotes: null,
          releaseUrl: tagUrl,
          percent: 0,
          transferredBytes: 0,
          totalBytes: 0,
          bytesPerSecond: 0,
          error: null,
          isPortable: false,
          lastCheckedAt: Date.now(),
          silent,
          platform,
          canAutoInstall: false,
          downloadUrl: null,
          assetName: null,
          source: 'github-api',
        };
      }
      const androidAssetName = `Skewl-${cleanVer}-Android.apk`;
      const downloadUrl =
        platform === 'android'
          ? sanitizeExternalReleaseUrl(
              `${ALLOWED_RELEASE_PREFIX}releases/download/${tag}/${androidAssetName}`,
            )
          : tagUrl;
      return {
        status: 'available',
        currentVersion,
        availableVersion: cleanVer,
        releaseNotes: null,
        releaseUrl: tagUrl,
        percent: 0,
        transferredBytes: 0,
        totalBytes: 0,
        bytesPerSecond: 0,
        error: null,
        isPortable: false,
        lastCheckedAt: Date.now(),
        silent,
        platform,
        canAutoInstall: false,
        downloadUrl,
        assetName: platform === 'android' ? androidAssetName : null,
        source: 'github-api',
      };
    }

    if (!apiRes.ok) {
      return baseErrorState(`GitHub returned HTTP ${apiRes.status}.`);
    }

    const data = (await apiRes.json()) as GithubReleasePayload;
    if (data.draft || data.prerelease) {
      return {
        status: 'not-available',
        currentVersion,
        availableVersion: null,
        releaseNotes: null,
        releaseUrl: GITHUB_LATEST_RELEASE_WEB,
        percent: 0,
        transferredBytes: 0,
        totalBytes: 0,
        bytesPerSecond: 0,
        error: null,
        isPortable: false,
        lastCheckedAt: Date.now(),
        silent,
        platform,
        canAutoInstall: false,
        downloadUrl: null,
        assetName: null,
        source: 'github-api',
      };
    }

    const tag = String(data.tag_name ?? '').trim();
    const parsed = parseSemver(tag);
    const releaseUrl = sanitizeExternalReleaseUrl(
      data.html_url || (tag ? `${ALLOWED_RELEASE_PREFIX}releases/tag/${tag}` : GITHUB_LATEST_RELEASE_WEB),
    );
    if (!parsed) {
      return baseErrorState('Published release tag is missing a valid version number.');
    }

    const cleanVer = `${parsed.major}.${parsed.minor}.${parsed.patch}`;
    if (!isNewerVersion(cleanVer, currentVersion)) {
      return {
        status: 'not-available',
        currentVersion,
        availableVersion: null,
        releaseNotes: null,
        releaseUrl,
        percent: 0,
        transferredBytes: 0,
        totalBytes: 0,
        bytesPerSecond: 0,
        error: null,
        isPortable: false,
        lastCheckedAt: Date.now(),
        silent,
        platform,
        canAutoInstall: false,
        downloadUrl: null,
        assetName: null,
        source: 'github-api',
      };
    }

    const picked = selectAssetDownloadUrl(data.assets, platform, releaseUrl);
    return {
      status: 'available',
      currentVersion,
      availableVersion: cleanVer,
      releaseNotes: data.body ? String(data.body).trim() : null,
      releaseUrl,
      percent: 0,
      transferredBytes: 0,
      totalBytes: 0,
      bytesPerSecond: 0,
      error: null,
      isPortable: false,
      lastCheckedAt: Date.now(),
      silent,
      platform,
      canAutoInstall: false,
      downloadUrl: picked.downloadUrl,
      assetName: picked.assetName,
      source: 'github-api',
    };
  } catch (err) {
    return baseErrorState(formatGithubUpdateError(err));
  }
}
