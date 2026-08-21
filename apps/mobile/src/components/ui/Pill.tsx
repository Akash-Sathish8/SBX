import { Pressable, Text } from 'react-native';
import { cn } from '@/lib/cn';

export function Pill({
  label,
  active,
  onPress,
  className,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  className?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={cn(
        'rounded-full border-2 px-3.5 py-[7px]',
        active ? 'border-ink bg-brand' : 'border-line bg-cream',
        className
      )}
    >
      <Text className={cn('font-body-bold text-[12px] uppercase tracking-[.5px]', active ? 'text-ink' : 'text-muted')}>
        {label}
      </Text>
    </Pressable>
  );
}
