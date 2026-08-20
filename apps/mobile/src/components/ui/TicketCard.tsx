import { View } from 'react-native';
import { cn } from '@/lib/cn';

// Cream ticket stock with a 2px ink border and hard punch shadow — the base
// surface of the Snapback ticket language.
export function TicketCard({
  children,
  className,
  shadow = true,
}: {
  children: React.ReactNode;
  className?: string;
  shadow?: boolean;
}) {
  return (
    <View className={cn('rounded-[10px] border-2 border-ink bg-cream', shadow && 'shadow-punch', className)}>
      {children}
    </View>
  );
}
