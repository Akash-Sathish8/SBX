import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { TicketCard } from '@/components/ui/TicketCard';
import { Display } from '@/components/ui/Type';
import { score1 } from '@/lib/format';

// Ranked-experience ticket: brand "ADMIT ONE" rail on the left, venue + score
// on the stock — the app version of the web homepage's ranked cards.
export function AdmitOneCard({
  rank,
  name,
  city,
  score,
  count,
  venueId,
}: {
  rank: number;
  name: string;
  city?: string;
  score: number;
  count: number;
  venueId: string;
}) {
  return (
    <Pressable onPress={() => router.push({ pathname: '/venue/[id]', params: { id: venueId } })}>
      <TicketCard className="mx-4 mb-2.5 flex-row overflow-hidden">
        <View className="w-[30px] items-center justify-center border-r-2 border-r-ink bg-brand">
          {/* Rotated rail label: the 80px width is the pre-rotation line length. */}
          <Text className="w-20 -rotate-90 text-center font-body-x text-[9px] tracking-[2px] text-ink">ADMIT ONE</Text>
        </View>
        <View className="flex-1 flex-row items-center gap-3 p-3">
          <Display className="text-muted-dark">{String(rank).padStart(2, '0')}</Display>
          <View className="flex-1">
            <Display className="text-[15px]" numberOfLines={1}>
              {name}
            </Display>
            <Text className="font-body text-[12px] text-muted">
              {city || ''}
              {count ? `  ·  ${count} rating${count === 1 ? '' : 's'}` : ''}
            </Text>
          </View>
          <View className="rounded-lg bg-ink px-2 py-1">
            <Text className="font-display text-[16px] text-brand">{score1(score)}</Text>
          </View>
        </View>
      </TicketCard>
    </Pressable>
  );
}
