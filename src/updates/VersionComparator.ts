/**
 * Semantic version parser & comparator for GitHub Release tags (e.g. "v1.8.1" vs "1.0.0").
 */
export const VersionComparator = {
  normalize(raw: string): string {
    return raw.trim().replace(/^v/i, '').split('+')[0];
  },

  parseParts(raw: string): number[] {
    const core = this.normalize(raw).split('-')[0];
    if (!core) return [0, 0, 0];
    const parts = core.split('.').map((segment) => {
      const parsed = Number.parseInt(segment.replace(/\D/g, ''), 10);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    });
    while (parts.length < 3) parts.push(0);
    return parts.slice(0, 4);
  },

  compare(a: string, b: string): number {
    const pa = this.parseParts(a);
    const pb = this.parseParts(b);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i += 1) {
      const va = pa[i] ?? 0;
      const vb = pb[i] ?? 0;
      if (va > vb) return 1;
      if (va < vb) return -1;
    }
    const preA = this.normalize(a).includes('-');
    const preB = this.normalize(b).includes('-');
    if (preA !== preB) {
      return preA ? -1 : 1;
    }
    return 0;
  },

  isNewer(candidateVersion: string, installedVersion: string): boolean {
    return this.compare(candidateVersion, installedVersion) > 0;
  },
};
