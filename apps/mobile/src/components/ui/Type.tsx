import { Text, type TextProps } from 'react-native';
import { cn } from '@/lib/cn';

// Anton all-caps display text — headlines, section titles, tab labels.
// Size and colour are call-site classes: <Display className="text-[20px] text-muted-dark">.
export function Display({ className, ...rest }: TextProps) {
  return (
    <Text
      // Brand display type renders at fixed size: Dynamic Type scaling makes
      // Anton overflow its line box and iOS clips the cap tops. Body text
      // (Barlow) still scales for accessibility.
      allowFontScaling={false}
      className={cn('font-display text-[22px] uppercase tracking-[.4px] text-ink', className)}
      {...rest}
    />
  );
}

// Small tracked-out uppercase label — the web's eyebrow style.
export function Eyebrow({ className, ...rest }: TextProps) {
  return (
    <Text
      className={cn('font-body-semi text-[11px] uppercase tracking-[1.4px] text-muted-dark', className)}
      {...rest}
    />
  );
}
