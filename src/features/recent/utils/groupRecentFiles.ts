import { RecentFileItem, RecentSection, RecentTimeGroupKey } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;

const GROUP_TITLES: Record<RecentTimeGroupKey, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  previous7Days: 'Previous 7 days',
  earlier: 'Earlier',
};

/**
 * Groups files chronologically using actual stored timestamps:
 * Today, Yesterday, Previous 7 days, Earlier.
 */
export function groupRecentFilesByDate(
  files: RecentFileItem[],
  nowMs: number = Date.now(),
): RecentSection[] {
  const nowDate = new Date(nowMs);
  const startOfToday = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
  ).getTime();
  const startOfYesterday = startOfToday - DAY_MS;
  const startOfPrev7Days = startOfToday - 7 * DAY_MS;

  const buckets: Record<RecentTimeGroupKey, RecentFileItem[]> = {
    today: [],
    yesterday: [],
    previous7Days: [],
    earlier: [],
  };

  for (const file of files) {
    if (file.timestampMs >= startOfToday) {
      buckets.today.push(file);
    } else if (file.timestampMs >= startOfYesterday) {
      buckets.yesterday.push(file);
    } else if (file.timestampMs >= startOfPrev7Days) {
      buckets.previous7Days.push(file);
    } else {
      buckets.earlier.push(file);
    }
  }

  const order: RecentTimeGroupKey[] = ['today', 'yesterday', 'previous7Days', 'earlier'];
  return order
    .filter((key) => buckets[key].length > 0)
    .map((key) => ({
      key,
      title: GROUP_TITLES[key],
      items: buckets[key],
    }));
}
