import { HomeCategory } from '@/features/home';

export type RecentSortOption = 'newest' | 'oldest' | 'name' | 'type';

export type RecentTimeGroupKey = 'today' | 'yesterday' | 'previous7Days' | 'earlier';

export interface RecentFileItem {
  id: string;
  name: string;
  extension: string;
  category: Exclude<HomeCategory, 'all'>;
  sizeLabel: string;
  timestampMs: number;
  displayTimeLabel: string;
}

export interface RecentSection {
  key: RecentTimeGroupKey;
  title: string;
  items: RecentFileItem[];
}
