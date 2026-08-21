import { View } from 'react-native';
import { Display, Eyebrow } from './Type';

export function SectionHeader({ eyebrow, title }: { eyebrow?: string; title: string }) {
  return (
    <View className="mt-6.5 mb-3 gap-0.5 px-4">
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <View className="flex-row items-center gap-2.5">
        <Display className="text-[20px]">{title}</Display>
        <View className="h-[3px] flex-1 bg-brand" />
      </View>
    </View>
  );
}
