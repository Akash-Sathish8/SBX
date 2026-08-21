import { StyleSheet, Text, View } from 'react-native';
import { Display } from './Type';

// lineHeight has no Tailwind equivalent here: NativeWind's `leading-*` compiles
// to a UNITLESS multiple of the element's font size, so a fixed pixel leading
// cannot be expressed as a class. It stays in a StyleSheet.
const styles = StyleSheet.create({ caption: { lineHeight: 20 } });

export function EmptyState({
  title,
  caption,
  icon,
  children,
}: {
  title: string;
  caption?: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <View className="items-center gap-2 px-8 py-12">
      {icon}
      <Display className="text-[18px] text-ink-soft">{title}</Display>
      {caption ? (
        <Text className="text-center font-body text-[14px] text-muted" style={styles.caption}>
          {caption}
        </Text>
      ) : null}
      {children}
    </View>
  );
}
