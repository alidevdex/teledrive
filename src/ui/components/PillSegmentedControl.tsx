import { SegmentedControl } from '@onlymoein/liquidglass-native';
import React, { useMemo } from 'react';

import { useAppI18n } from '@/core/i18n';

export interface PillSegmentedControlProps<T extends string> {
  options: { key: T; label: string }[];
  selectedKey: T;
  onSelect: (key: T) => void;
  disabled?: boolean;
}

/**
 * Official @onlymoein/liquidglass-native SegmentedControl wrapper for TeleDrive.
 */
export function PillSegmentedControl<T extends string>({
  options,
  selectedKey,
  onSelect,
  disabled = false,
}: PillSegmentedControlProps<T>) {
  const { rtl } = useAppI18n();

  const items = useMemo(() => {
    const ordered = rtl ? [...options].reverse() : options;
    return ordered.map((opt) => ({
      value: opt.key,
      label: opt.label,
    }));
  }, [options, rtl]);

  return (
    <SegmentedControl
      items={items}
      value={selectedKey}
      disabled={disabled}
      onValueChange={(value) => onSelect(value as T)}
    />
  );
}
