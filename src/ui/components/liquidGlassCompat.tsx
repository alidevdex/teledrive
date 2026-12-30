import { Clock, HardDrive, Home, User } from 'lucide-react-native';
import React from 'react';
import {
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Switch as RNSwitch,
  Text,
  View,
  ViewStyle,
} from 'react-native';

import { useTeleDriveTheme } from '../tokens';

export interface TabBarItem {
  value: string;
  label: string;
  icon: string;
  selectedIcon?: string;
  testID?: string;
  accessibilityLabel?: string;
}

export interface SegmentedControlItem {
  value: string;
  label: string;
}

type LiquidGlassNativeModule = {
  Backdrop?: React.ComponentType<{ style?: StyleProp<ViewStyle>; children?: React.ReactNode }>;
  Glass?: React.ComponentType<Record<string, unknown> & { children?: React.ReactNode }>;
  GlassGroup?: React.ComponentType<{ children?: React.ReactNode }>;
  TabBar?: React.ComponentType<{
    items: TabBarItem[];
    value: string;
    onValueChange: (value: string) => void;
    tint?: string;
  }>;
  SegmentedControl?: React.ComponentType<{
    items: SegmentedControlItem[];
    value: string;
    disabled?: boolean;
    onValueChange: (value: string) => void;
  }>;
  Switch?: React.ComponentType<{
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
    disabled?: boolean;
    tint?: string;
    accessibilityLabel?: string;
  }>;
  Slider?: React.ComponentType<{
    value: number;
    onValueChange: (value: number) => void;
    min: number;
    max: number;
    step?: number;
    tint?: string;
    accessibilityLabel?: string;
  }>;
  Button?: React.ComponentType<{
    label: string;
    variant?: 'filled' | 'glass';
    size?: 'small' | 'medium' | 'large';
    tint?: string;
    disabled?: boolean;
    onPress: () => void;
  }>;
  isLiquidGlassAvailable?: () => boolean;
};

let liquidGlass: LiquidGlassNativeModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  liquidGlass = require('@onlymoein/liquidglass-native') as LiquidGlassNativeModule;
} catch {
  liquidGlass = null;
}

export function getLiquidGlassModule(): LiquidGlassNativeModule | null {
  return liquidGlass;
}

export function isLiquidGlassAvailable(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    return Boolean(liquidGlass?.isLiquidGlassAvailable?.());
  } catch {
    return false;
  }
}

export function SafeBackdrop({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  if (!isLiquidGlassAvailable() || !liquidGlass?.Backdrop) {
    return <View style={style}>{children}</View>;
  }
  const Backdrop = liquidGlass.Backdrop;
  return <Backdrop style={style}>{children}</Backdrop>;
}

function renderFallbackTabIcon(key: string, color: string, focused: boolean) {
  const strokeWidth = focused ? 2.2 : 1.75;
  switch (key) {
    case 'home':
      return <Home size={20} color={color} strokeWidth={strokeWidth} />;
    case 'files':
      return <HardDrive size={20} color={color} strokeWidth={strokeWidth} />;
    case 'recent':
      return <Clock size={20} color={color} strokeWidth={strokeWidth} />;
    case 'profile':
    default:
      return <User size={20} color={color} strokeWidth={strokeWidth} />;
  }
}

export function SafeTabBar({
  items,
  value,
  onValueChange,
  tint,
}: {
  items: TabBarItem[];
  value: string;
  onValueChange: (value: string) => void;
  tint?: string;
}) {
  const theme = useTeleDriveTheme();

  if (Platform.OS !== 'web' && liquidGlass?.TabBar && isLiquidGlassAvailable()) {
    const TabBar = liquidGlass.TabBar;
    return <TabBar items={items} value={value} onValueChange={onValueChange} tint={tint} />;
  }
  return (
    <View
      style={[
        styles.fallbackTabBar,
        {
          backgroundColor: theme.isDark
            ? 'rgba(28, 28, 26, 0.94)'
            : 'rgba(247, 241, 229, 0.96)',
          borderColor: theme.borderStrong,
        },
      ]}
    >
      {items.map((item) => {
        const active = item.value === value;
        const iconColor = active ? tint ?? theme.accent : theme.textMuted;
        return (
          <Pressable
            key={item.value}
            testID={item.testID}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={item.accessibilityLabel ?? item.label}
            onPress={() => onValueChange(item.value)}
            style={styles.fallbackTabItem}
          >
            <View
              style={[
                styles.fallbackTabPill,
                active && { backgroundColor: theme.accentTint },
              ]}
            >
              {renderFallbackTabIcon(item.value, iconColor, active)}
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.fallbackTabLabel,
                {
                  color: active ? theme.textPrimary : theme.textMuted,
                  fontWeight: active ? '700' : '500',
                },
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SafeSegmentedControl({
  items,
  value,
  disabled = false,
  onValueChange,
}: {
  items: SegmentedControlItem[];
  value: string;
  disabled?: boolean;
  onValueChange: (value: string) => void;
}) {
  if (Platform.OS !== 'web' && liquidGlass?.SegmentedControl && isLiquidGlassAvailable()) {
    const SegmentedControl = liquidGlass.SegmentedControl;
    return (
      <SegmentedControl
        items={items}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
      />
    );
  }
  return (
    <View style={[styles.fallbackSegmented, disabled && { opacity: 0.5 }]}>
      {items.map((item) => {
        const active = item.value === value;
        return (
          <Pressable
            key={item.value}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityState={{ selected: active, disabled }}
            onPress={() => onValueChange(item.value)}
            style={[styles.fallbackSegmentItem, active && styles.fallbackSegmentItemActive]}
          >
            <Text style={[styles.fallbackSegmentLabel, active && styles.fallbackSegmentLabelActive]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SafeSwitch({
  checked,
  onCheckedChange,
  disabled = false,
  tint,
  accessibilityLabel,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  tint?: string;
  accessibilityLabel?: string;
}) {
  if (Platform.OS !== 'web' && liquidGlass?.Switch && isLiquidGlassAvailable()) {
    const Switch = liquidGlass.Switch;
    return (
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        tint={tint}
        accessibilityLabel={accessibilityLabel}
      />
    );
  }
  return (
    <RNSwitch
      value={checked}
      onValueChange={onCheckedChange}
      disabled={disabled}
      trackColor={{ false: '#3A3832', true: tint ?? '#E6D5B8' }}
      thumbColor="#F7F5F0"
      accessibilityLabel={accessibilityLabel}
    />
  );
}

export function SafeSlider({
  value,
  onValueChange,
  min,
  max,
  step = 1,
  tint,
  accessibilityLabel,
}: {
  value: number;
  onValueChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  tint?: string;
  accessibilityLabel?: string;
}) {
  if (Platform.OS !== 'web' && liquidGlass?.Slider && isLiquidGlassAvailable()) {
    const Slider = liquidGlass.Slider;
    return (
      <Slider
        value={value}
        onValueChange={onValueChange}
        min={min}
        max={max}
        step={step}
        tint={tint}
        accessibilityLabel={accessibilityLabel}
      />
    );
  }
  const canDec = value - step >= min;
  const canInc = value + step <= max;
  return (
    <View style={styles.fallbackSlider} accessibilityLabel={accessibilityLabel}>
      <Pressable
        disabled={!canDec}
        onPress={() => onValueChange(Math.max(min, value - step))}
        style={[styles.fallbackSliderBtn, !canDec && { opacity: 0.4 }]}
      >
        <Text style={styles.fallbackSliderBtnText}>−</Text>
      </Pressable>
      <View style={styles.fallbackSliderTrack}>
        <View
          style={[
            styles.fallbackSliderFill,
            {
              width: `${max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0}%`,
              backgroundColor: tint ?? '#E6D5B8',
            },
          ]}
        />
      </View>
      <Pressable
        disabled={!canInc}
        onPress={() => onValueChange(Math.min(max, value + step))}
        style={[styles.fallbackSliderBtn, !canInc && { opacity: 0.4 }]}
      >
        <Text style={styles.fallbackSliderBtnText}>+</Text>
      </Pressable>
    </View>
  );
}

export function SafeButton({
  label,
  variant = 'filled',
  size = 'large',
  tint,
  disabled = false,
  onPress,
}: {
  label: string;
  variant?: 'filled' | 'glass';
  size?: 'small' | 'medium' | 'large';
  tint?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  if (Platform.OS !== 'web' && liquidGlass?.Button && isLiquidGlassAvailable()) {
    const Button = liquidGlass.Button;
    return (
      <Button
        label={label}
        variant={variant}
        size={size}
        tint={tint}
        disabled={disabled}
        onPress={onPress}
      />
    );
  }
  const isFilled = variant === 'filled';
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.fallbackButton,
        {
          backgroundColor: isFilled ? tint ?? '#E6D5B8' : 'rgba(242,232,213,0.12)',
          borderColor: isFilled ? 'transparent' : 'rgba(242,232,213,0.22)',
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
          minHeight: size === 'large' ? 48 : size === 'small' ? 34 : 42,
        },
      ]}
    >
      <Text style={[styles.fallbackButtonLabel, { color: isFilled ? '#111110' : '#F2E8D5' }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fallbackTabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginHorizontal: 16,
    marginBottom: 14,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(28, 27, 24, 0.94)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(242, 232, 213, 0.16)',
  },
  fallbackTabItem: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderRadius: 999,
  },
  fallbackTabPill: {
    width: 56,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackTabLabel: {
    fontSize: 11.5,
    lineHeight: 14,
  },
  fallbackSegmented: {
    flexDirection: 'row',
    borderRadius: 999,
    padding: 3,
    backgroundColor: 'rgba(242, 232, 213, 0.08)',
  },
  fallbackSegmentItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  fallbackSegmentItemActive: {
    backgroundColor: '#E6D5B8',
  },
  fallbackSegmentLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: '#C7C1B5',
  },
  fallbackSegmentLabelActive: {
    color: '#111110',
    fontWeight: '600',
  },
  fallbackSlider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fallbackSliderBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(242, 232, 213, 0.12)',
  },
  fallbackSliderBtnText: {
    color: '#F2E8D5',
    fontSize: 18,
    fontWeight: '600',
  },
  fallbackSliderTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(242, 232, 213, 0.16)',
    overflow: 'hidden',
  },
  fallbackSliderFill: {
    height: '100%',
    borderRadius: 2,
  },
  fallbackButton: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  fallbackButtonLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
});
