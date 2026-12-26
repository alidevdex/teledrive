import { ApkArchitectureResolver } from './ApkArchitectureResolver';
import { GitHubRelease, ReleaseAsset } from './types';
import { VersionComparator } from './VersionComparator';

export const APP_GITHUB_REPO =
  (process.env.EXPO_PUBLIC_GITHUB_REPO ?? '').trim() || 'alidevdex/teledrive';
export const REFERENCE_TELEDRIVE_REPO = 'Mahmud0808/TeleDrive';

export function isValidGitHubRepoSlug(slug: string): boolean {
  return /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(slug.trim());
}

function extractBodySha256Map(body: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!body) return map;
  const lines = body.split(/\r?\n/);
  for (const line of lines) {
    const hashMatch = line.match(/\b([a-fA-F0-9]{64})\b/);
    const fileMatch = line.match(/([a-zA-Z0-9._-]+\.apk)/i);
    if (hashMatch && fileMatch) {
      map.set(fileMatch[1].toLowerCase(), hashMatch[1].toLowerCase());
    }
  }
  return map;
}

function parseReleaseNotes(body: string): { summary: string; changelog: string[] } {
  const clean = body.replace(/\r\n/g, '\n').trim();
  if (!clean) {
    return { summary: '', changelog: [] };
  }

  const lines = clean.split('\n');
  const changelog: string[] = [];
  const summaryCandidates: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^\*\*full changelog:?\*\*/i.test(line)) continue;
    if (/^#{1,6}\s+download/i.test(line)) break;

    if (/^[-*•]\s+/.test(line)) {
      const cleanedItem = line
        .replace(/^[-*•]\s+/, '')
        .replace(/\*\*/g, '')
        .replace(/`/g, '')
        .trim();
      if (cleanedItem) changelog.push(cleanedItem);
    } else if (/^\*\*[^*]+\*\*$/.test(line)) {
      const heading = line.replace(/\*\*/g, '').trim();
      if (heading) changelog.push(heading);
    } else if (!/^#{1,6}\s+/.test(line)) {
      const plain = line.replace(/\*\*/g, '').replace(/`/g, '').trim();
      if (plain) summaryCandidates.push(plain);
    }
  }

  const summary = summaryCandidates[0] ?? changelog[0] ?? '';
  if (changelog.length === 0 && summaryCandidates.length > 0) {
    return { summary, changelog: summaryCandidates.slice(0, 8) };
  }
  return { summary, changelog };
}

function parseAsset(
  raw: any,
  bodyHashes: Map<string, string>,
): ReleaseAsset | null {
  const name = typeof raw?.name === 'string' ? raw.name.trim() : '';
  const url =
    typeof raw?.browser_download_url === 'string'
      ? raw.browser_download_url.trim()
      : '';
  if (!name || !url) return null;

  let sha256: string | null = null;
  if (typeof raw?.digest === 'string') {
    const candidate = raw.digest.replace(/^sha256:/i, '').trim().toLowerCase();
    if (/^[a-f0-9]{64}$/.test(candidate)) {
      sha256 = candidate;
    }
  }
  if (!sha256) {
    sha256 = bodyHashes.get(name.toLowerCase()) ?? null;
  }

  return {
    id: Number(raw?.id ?? 0),
    name,
    sizeBytes: Number(raw?.size ?? 0),
    downloadUrl: url,
    sha256,
    architecture: ApkArchitectureResolver.detectArchitecture(name),
    state: typeof raw?.state === 'string' ? raw.state : 'uploaded',
  };
}

export function normalizeGitHubRelease(raw: any): GitHubRelease | null {
  if (!raw || typeof raw !== 'object') return null;
  const tagName = typeof raw.tag_name === 'string' ? raw.tag_name.trim() : '';
  if (!tagName) return null;
  const body = typeof raw.body === 'string' ? raw.body : '';
  const bodyHashes = extractBodySha256Map(body);
  const rawAssets = Array.isArray(raw.assets) ? raw.assets : [];
  const assets = rawAssets
    .map((a: any) => parseAsset(a, bodyHashes))
    .filter((a: ReleaseAsset | null): a is ReleaseAsset => a !== null);

  const { summary, changelog } = parseReleaseNotes(body);
  const mandatory =
    /\[mandatory\]|\[required\]|critical security update/i.test(body) ||
    /\[mandatory\]/i.test(String(raw.name ?? ''));

  return {
    id: Number(raw.id ?? 0),
    tagName,
    version: VersionComparator.normalize(tagName),
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : tagName,
    publishedAt:
      typeof raw.published_at === 'string'
        ? raw.published_at
        : new Date().toISOString(),
    htmlUrl: typeof raw.html_url === 'string' ? raw.html_url : '',
    body,
    summary,
    changelog,
    prerelease: Boolean(raw.prerelease),
    draft: Boolean(raw.draft),
    mandatory,
    assets,
  };
}

export interface GitHubFetchResult {
  latest: GitHubRelease | null;
  releases: GitHubRelease[];
  repoNotFound: boolean;
}

/**
 * Direct client for GitHub Releases REST API (`/repos/{owner}/{repo}/releases/latest` & `/releases`).
 * Never uses static mock release payloads and never embeds private tokens.
 */
export const GitHubReleaseService = {
  buildLatestUrl(repo: string): string {
    return `https://api.github.com/repos/${repo.trim()}/releases/latest`;
  },

  buildReleasesUrl(repo: string, perPage = 15): string {
    return `https://api.github.com/repos/${repo.trim()}/releases?per_page=${perPage}`;
  },

  async fetchJson(url: string, timeoutMs = 12000): Promise<{ status: number; data: any }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/vnd.github+json',
        },
        signal: controller.signal,
      });
      if (response.status === 404) {
        return { status: 404, data: null };
      }
      if (!response.ok) {
        const msg =
          response.status === 403
            ? 'GitHub API rate limit reached. Try again later.'
            : `GitHub API returned HTTP ${response.status}.`;
        throw new Error(msg);
      }
      const data = await response.json();
      return { status: response.status, data };
    } finally {
      clearTimeout(timer);
    }
  },

  async fetchReleases(repo: string): Promise<GitHubFetchResult> {
    if (!isValidGitHubRepoSlug(repo)) {
      throw new Error('Invalid GitHub repository format (expected owner/repo).');
    }

    const [latestRes, listRes] = await Promise.all([
      this.fetchJson(this.buildLatestUrl(repo)),
      this.fetchJson(this.buildReleasesUrl(repo, 15)),
    ]);

    if (latestRes.status === 404 && listRes.status === 404) {
      return { latest: null, releases: [], repoNotFound: true };
    }

    const list = Array.isArray(listRes.data)
      ? listRes.data
          .map(normalizeGitHubRelease)
          .filter(
            (r: GitHubRelease | null): r is GitHubRelease =>
              r !== null && !r.draft,
          )
      : [];

    const latestNormalized =
      latestRes.data !== null ? normalizeGitHubRelease(latestRes.data) : null;
    const latest =
      latestNormalized ?? list.find((r) => !r.prerelease) ?? list[0] ?? null;

    return {
      latest,
      releases: list,
      repoNotFound: false,
    };
  },
};
