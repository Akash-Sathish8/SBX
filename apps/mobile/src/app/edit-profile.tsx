import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Haptics from 'expo-haptics';
import { Avatar, AVATAR_PRESETS } from '@/components/Avatar';
import { Button } from '@/components/ui/Button';
import { patchProfile, useProfile, useVenues } from '@/api/queries';
import { ApiError } from '@/api/client';
import { queryClient } from '@/lib/queryClient';
import { useSession } from '@/auth/useSession';
import { cn } from '@/lib/cn';
import { colors } from '@/theme/tokens';

// ↔ web src/components/profile/EditProfileModal.tsx — avatar (upload → 128px
// cover-cropped data URL, or a preset color), display name, bio, and up to 4
// pinned favorite venues. Saves via PATCH /api/profile and invalidates the
// profile query (the PATCH echo omits followers/stadiums, so never adopt it).

const CAP = 50_000; // server rejects avatar data URLs longer than this

// Deep links can land here with no stack underneath (cold start straight
// into the modal) — back() would no-op and strand the user.
function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/you');
}

// Picker asset → 128×128 cover-cropped square → JPEG data URL. WEBP encoding
// is Android-only in expo-image-manipulator, and the server takes any
// data:image/*, so JPEG everywhere keeps one code path.
async function assetToDataUrl(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const ctx = ImageManipulator.manipulate(asset.uri);
  const w = asset.width ?? 0;
  const h = asset.height ?? 0;
  if (w && h && w !== h) {
    const s = Math.min(w, h);
    ctx.crop({ originX: (w - s) / 2, originY: (h - s) / 2, width: s, height: s });
  }
  ctx.resize({ width: 128, height: 128 });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  return `data:image/jpeg;base64,${out.base64}`;
}

const LABEL = 'font-body-x text-[12px] uppercase tracking-[.5px] text-[#111]';
const COUNT = 'font-body-bold text-[11px] text-muted';
const INPUT = 'rounded-[7px] border-2 border-ink bg-white px-3 py-[9px] font-body text-[14px] text-ink';
const FIELD = 'gap-[9px]';
const FIELD_HEAD = 'flex-row justify-between';

// textAlignVertical is a React Native-only style with no Tailwind utility.
const styles = StyleSheet.create({ multiline: { textAlignVertical: 'top' } });

export default function EditProfile() {
  const { signedIn } = useSession();
  const profile = useProfile(signedIn);
  const venues = useVenues();

  const p = profile.data;
  const [displayName, setDisplayName] = useState(p?.displayName ?? '');
  const [bio, setBio] = useState(p?.bio ?? '');
  const [avatar, setAvatar] = useState<string | null>(p?.avatar ?? null);
  const [favorites, setFavorites] = useState<string[]>(p?.favorites ?? []);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = venues.data ?? [];
    const list = q ? all.filter(v => v.name.toLowerCase().includes(q)) : all;
    return [...list].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 24);
  }, [search, venues.data]);

  const venueName = (id: string) => venues.data?.find(v => v.id === id)?.name ?? id;

  const toggleFav = (id: string) =>
    setFavorites(cur => (cur.includes(id) ? cur.filter(x => x !== id) : cur.length >= 4 ? cur : [...cur, id]));

  async function pickImage() {
    setErr(null);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      if (res.canceled || !res.assets[0]) return;
      const dataUrl = await assetToDataUrl(res.assets[0]);
      if (dataUrl.length > CAP) {
        setErr('That image is too detailed. Try a simpler one.');
        return;
      }
      setAvatar(dataUrl);
    } catch {
      setErr('Could not read that image.');
    }
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      await patchProfile({ displayName: displayName.trim(), bio: bio.trim(), avatar, favorites });
      // The echo is partial — refetch the full profile (stats, stadiums).
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      close();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Network error. Try again.');
    }
    setBusy(false);
  }

  return (
    <>
      <Stack.Screen options={{ title: 'EDIT PROFILE' }} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-[18px] p-[18px] pb-10">
          {/* Avatar */}
          <View className={FIELD}>
            <Text className={LABEL}>Avatar</Text>
            <View className="flex-row items-center gap-3.5">
              <Avatar avatar={avatar} name={p?.displayName || p?.username} size={64} />
              <Button title="Upload" variant="punch" size="sm" onPress={pickImage} />
              {avatar ? <Button title="Remove" variant="outline" size="sm" onPress={() => setAvatar(null)} /> : null}
            </View>
            <View className="flex-row flex-wrap gap-2">
              {AVATAR_PRESETS.map((c, i) => {
                const on = avatar === `preset:${i}`;
                return (
                  // The swatch fill is the preset colour itself, so it stays a style.
                  <Pressable
                    key={c}
                    accessibilityLabel={`Preset ${i + 1}`}
                    onPress={() => setAvatar(`preset:${i}`)}
                    className={cn(
                      'h-[30px] w-[30px] rounded-full border-2 border-ink',
                      on && 'shadow-[0_0_0_3px_#b6a900]'
                    )}
                    style={{ backgroundColor: c }}
                  />
                );
              })}
            </View>
          </View>

          {/* Display name */}
          <View className={FIELD}>
            <View className={FIELD_HEAD}>
              <Text className={LABEL}>Display name</Text>
              <Text className={COUNT}>{displayName.length}/40</Text>
            </View>
            <TextInput
              className={INPUT}
              maxLength={40}
              placeholder="The name shown on your profile (e.g. Jack Settleman)"
              placeholderTextColor={colors.mutedDark}
              value={displayName}
              onChangeText={setDisplayName}
            />
          </View>

          {/* Bio */}
          <View className={FIELD}>
            <View className={FIELD_HEAD}>
              <Text className={LABEL}>Bio</Text>
              <Text className={COUNT}>{bio.length}/280</Text>
            </View>
            <TextInput
              className={cn(INPUT, 'min-h-[84px]')}
              style={styles.multiline}
              multiline
              maxLength={280}
              placeholder="Season-ticket holder. Ballpark hunter. Tell people what you're about."
              placeholderTextColor={colors.mutedDark}
              value={bio}
              onChangeText={setBio}
            />
          </View>

          {/* Favorites */}
          <View className={FIELD}>
            <View className={FIELD_HEAD}>
              <Text className={LABEL}>Favorite venues</Text>
              <Text className={COUNT}>{favorites.length}/4</Text>
            </View>
            {favorites.length ? (
              <View className="flex-row flex-wrap gap-2">
                {favorites.map(id => (
                  <Pressable
                    key={id}
                    onPress={() => toggleFav(id)}
                    className="rounded-[20px] border-2 border-ink bg-brand px-[11px] py-1"
                  >
                    <Text className="font-body-x text-[12px] text-ink">{venueName(id)} ×</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <TextInput
              className={INPUT}
              placeholder="Search venues to pin…"
              placeholderTextColor={colors.mutedDark}
              value={search}
              onChangeText={setSearch}
            />
            <View className="max-h-[190px] overflow-hidden rounded-[7px] border-2 border-line">
              <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {matches.map(v => {
                  const on = favorites.includes(v.id);
                  const full = favorites.length >= 4 && !on;
                  return (
                    <Pressable
                      key={v.id}
                      disabled={full}
                      onPress={() => toggleFav(v.id)}
                      className={cn(
                        'flex-row justify-between gap-2.5 border-b border-b-[#f0f0f0] px-3 py-[9px]',
                        on ? 'bg-[#fffbe0]' : 'bg-white',
                        full && 'opacity-40'
                      )}
                    >
                      <Text numberOfLines={1} className="shrink font-body-bold text-[14px] text-[#222]">
                        {v.name}
                      </Text>
                      <Text className="font-body text-[12px] text-muted">{v.city ?? ''}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </View>

          {err ? <Text className="font-body-bold text-[13px] text-danger">{err}</Text> : null}

          <View className="flex-row justify-end gap-2.5">
            <Button title="Cancel" variant="outline" onPress={close} />
            <Button title={busy ? 'Saving…' : 'Save profile'} variant="punch" loading={busy} onPress={save} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  );
}
