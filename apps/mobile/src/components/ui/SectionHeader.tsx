import { View } from 'react-native';
import { colors } from '@/theme/tokens';
import { Display, Eyebrow } from './Type';

export function SectionHeader({ eyebrow, title }: { eyebrow?: string; title: string }) {
  return (
    <View style={{ paddingHorizontal: 16, marginTop: 26, marginBottom: 12, gap: 2 }}>
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Display size={20}>{title}</Display>
        <View style={{ flex: 1, height: 3, backgroundColor: colors.brand }} />
      </View>
    </View>
  );
}
