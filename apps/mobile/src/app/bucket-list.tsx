import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { Check, Plus, X } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useSession } from '@/auth/useSession';
import {
  addCustomItem,
  removeCustomItem,
  toggleBucketItem,
  toggleCustomItem,
  useMyChecklist,
} from '@/lib/myBucketList';
import { useBucketListEvents } from '@/api/queries';
import { cn } from '@/lib/cn';
import { colors } from '@/theme/tokens';

// The bucket list — the events, next to the stadium checklist's buildings —
// followed by the fan's own entries. Same punch language as /checklist (ticked
// = ink border + punch shadow, untouched = faint line border) so they read as
// one family.

function Row({
  label,
  sport,
  done,
  onToggle,
  onRemove,
}: {
  label: string;
  sport?: string | null;
  done: boolean;
  onToggle: () => void;
  onRemove?: () => void;
}) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={sport ? `${label}, ${sport}` : label}
      className="mb-2.5"
    >
      <View
        className={cn(
          'flex-row items-center gap-3 rounded-[10px] border-2 bg-cream px-4 py-3.5',
          done ? 'border-ink shadow-punch' : 'border-line opacity-[.72]'
        )}
      >
        {/* The punch box: filled brand-yellow once ticked. */}
        <View
          className={cn(
            'h-7 w-7 items-center justify-center rounded-[6px] border-2',
            done ? 'border-ink bg-brand' : 'border-line bg-paper'
          )}
        >
          {done ? <Check size={16} color={colors.ink} strokeWidth={3.5} /> : null}
        </View>
        <View className="flex-1">
          <Text className="font-body-x text-[15px] text-ink">{label}</Text>
          {sport ? (
            <Text className="font-body-semi text-[11px] uppercase tracking-[0.5px] text-muted">{sport}</Text>
          ) : null}
        </View>
        {/* Only a fan's own entries can be removed; curated events always show. */}
        {onRemove ? (
          <Pressable onPress={onRemove} hitSlop={10} accessibilityLabel={`Remove ${label}`}>
            <X size={17} color={colors.muted} strokeWidth={2.5} />
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

export default function BucketList() {
  const { signedIn } = useSession();
  // Catalog from D1 — curating the list no longer needs a build. Ticks and
  // custom entries are the fan's own state, synced when signed in.
  const events = useBucketListEvents();
  const entries = useMyChecklist();
  const [draft, setDraft] = useState('');
  const draftRef = useRef<TextInput>(null);

  const list = events.data ?? [];
  const byId = useMemo(() => new Map((entries.data ?? []).map(e => [e.id, e])), [entries.data]);
  const custom = useMemo(
    () => (entries.data ?? []).filter(e => e.kind === 'custom').sort((a, b) => a.ts - b.ts),
    [entries.data]
  );

  // One number across both lists — the curated events plus anything added.
  const total = list.length + custom.length;
  const done = list.filter(i => byId.get(i.id)?.done).length + custom.filter(e => e.done).length;

  async function add() {
    const label = draft.trim();
    if (!label) return;
    setDraft('');
    Haptics.selectionAsync().catch(() => {});
    await addCustomItem(label, null, { sync: signedIn });
  }

  return (
    <>
      <Stack.Screen options={{ title: 'BUCKET LIST' }} />
      <ScrollView className="flex-1 bg-paper" contentContainerClassName="pb-7" keyboardShouldPersistTaps="handled">
        <SectionHeader eyebrow="Once in a lifetime" title="The bucket list" />

        <View className="gap-1.5 px-4 pb-3">
          <View className="flex-row justify-between">
            <Text className="font-body-x text-[13px] uppercase text-ink">
              {done} of {total} punched
            </Text>
            <Text className="font-body text-[12px] text-muted">
              {signedIn ? 'Synced to your profile' : 'Saved on this phone'}
            </Text>
          </View>
          <View className="h-2.5 overflow-hidden rounded-[6px] bg-ink">
            <View className="h-full bg-brand" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
          </View>
        </View>

        <View className="px-4">
          {!list.length ? (
            <EmptyState
              title={events.isLoading ? 'Loading…' : "Couldn't load the list"}
              caption={events.isLoading ? 'Fetching the bucket list.' : 'Pull down or try again in a moment.'}
            />
          ) : null}
          {list.map(item => (
            <Row
              key={item.id}
              label={item.label}
              sport={item.sport}
              done={Boolean(byId.get(item.id)?.done)}
              onToggle={() => {
                Haptics.selectionAsync().catch(() => {});
                toggleBucketItem(item.id, { sync: signedIn });
              }}
            />
          ))}
        </View>

        <SectionHeader eyebrow="Your own" title="Build your list" />
        <View className="px-4">
          {custom.map(e => (
            <Row
              key={e.id}
              label={e.label ?? ''}
              sport={e.sport}
              done={e.done}
              onToggle={() => {
                Haptics.selectionAsync().catch(() => {});
                toggleCustomItem(e.id, { sync: signedIn });
              }}
              onRemove={() => {
                Haptics.selectionAsync().catch(() => {});
                removeCustomItem(e.id, { sync: signedIn });
              }}
            />
          ))}

          <View className="mt-1 flex-row items-center gap-2 rounded-[10px] border-2 border-line bg-cream px-3">
            <Plus size={17} color={colors.muted} strokeWidth={2.5} />
            <TextInput
              ref={draftRef}
              placeholder="Add your own — a game, a trip, anything"
              placeholderTextColor={colors.mutedDark}
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={add}
              returnKeyType="done"
              className="flex-1 py-[11px] font-body text-[14px] text-ink"
            />
          </View>
          {draft.trim().length > 0 && (
            <Button title="Add to my list" variant="punch" size="sm" onPress={add} className="mt-2.5" />
          )}
        </View>
      </ScrollView>
    </>
  );
}
