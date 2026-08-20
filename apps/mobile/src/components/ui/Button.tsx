import { useState } from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import { cn } from '@/lib/cn';
import { colors } from '@/theme/tokens';

type Variant = 'brand' | 'punch' | 'outline' | 'ghost' | 'dark';
type Size = 'sm' | 'md' | 'lg';

const BASE = 'flex-row items-center justify-center gap-1.5 rounded-[9px]';

const sizes: Record<Size, string> = {
  sm: 'px-3 py-[7px]',
  md: 'px-[18px] py-[11px]',
  lg: 'px-[22px] py-3.5',
};

const textSizes: Record<Size, string> = { sm: 'text-[12px]', md: 'text-[14px]', lg: 'text-[16px]' };

const variants: Record<Variant, { view: string; text: string }> = {
  brand: { view: 'bg-brand', text: 'text-ink' },
  // The web's ticket-language CTA: yellow, 2px ink border, hard punch shadow
  // that flattens on press (the whole button translates into its shadow).
  punch: { view: 'bg-brand border-2 border-ink shadow-punch', text: 'text-ink' },
  outline: { view: 'bg-cream border-2 border-ink', text: 'text-ink' },
  ghost: { view: 'bg-transparent', text: 'text-ink' },
  dark: { view: 'bg-ink', text: 'text-brand' },
};

// The ActivityIndicator's tint is a prop, not a style, so it cannot come from
// a class — this mirrors each variant's text colour.
const spinner: Record<Variant, string> = {
  brand: colors.ink,
  punch: colors.ink,
  outline: colors.ink,
  ghost: colors.ink,
  dark: colors.brand,
};

export function Button({
  title,
  onPress,
  variant = 'brand',
  size = 'md',
  disabled,
  loading,
  icon,
  className,
  textClassName,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  className?: string;
  textClassName?: string;
}) {
  const [pressed, setPressed] = useState(false);
  const v = variants[variant];
  const pressedClass =
    variant === 'punch' && pressed ? 'translate-x-[3px] translate-y-[3px] shadow-none' : pressed ? 'opacity-[.82]' : '';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={() => {
        setPressed(true);
        Haptics.selectionAsync().catch(() => {});
      }}
      onPressOut={() => setPressed(false)}
      className={cn(BASE, sizes[size], v.view, pressedClass, (disabled || loading) && 'opacity-45', className)}
    >
      {loading ? <ActivityIndicator size="small" color={spinner[variant]} /> : icon}
      <Text className={cn('font-body-x uppercase tracking-[.6px]', textSizes[size], v.text, textClassName)}>
        {title}
      </Text>
    </Pressable>
  );
}
