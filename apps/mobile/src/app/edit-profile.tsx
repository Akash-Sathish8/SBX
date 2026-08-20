import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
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
import { colors, font } from '@/theme/tokens';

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

const label = {
  fontFamily: font.sansX,
  fontSize: 12,
  letterSpacing: 0.5,
  textTransform: 'uppercase',
  color: '#111',
} as const;
const count = { fontFamily: font.sansBold, fontSize: 11, color: colors.muted } as const;
const input = {
  backgroundColor: '#fff',
  borderWidth: 2,
  borderColor: colors.ink,
  borderRadius: 7,
  paddingHorizontal: 12,
  paddingVertical: 9,
  fontFamily: font.sans,
  fontSize: 14,
  color: colors.ink,
} as const;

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
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 18, gap: 18, paddingBottom: 40 }}
        >
          {/* Avatar */}
          <View style={{ gap: 9 }}>
            <Text style={label}>Avatar</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Avatar avatar={avatar} name={p?.displayName || p?.username} size={64} />
              <Button title="Upload" variant="punch" size="sm" onPress={pickImage} />
              {avatar ? <Button title="Remove" variant="outline" size="sm" onPress={() => setAvatar(null)} /> : null}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {AVATAR_PRESETS.map((c, i) => {
                const on = avatar === `preset:${i}`;
                return (
                  <Pressable
                    key={c}
                    accessibilityLabel={`Preset ${i + 1}`}
                    onPress={() => setAvatar(`preset:${i}`)}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 15,
                      backgroundColor: c,
                      borderWidth: 2,
                      borderColor: colors.ink,
                      ...(on ? { boxShadow: `0 0 0 3px ${colors.gold}` } : null),
                    }}
                  />
                );
              })}
            </View>
          </View>

          {/* Display name */}
          <View style={{ gap: 9 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={label}>Display name</Text>
              <Text style={count}>{displayName.length}/40</Text>
            </View>
            <TextInput
              style={input}
              maxLength={40}
              placeholder="The name shown on your profile (e.g. Jack Settleman)"
              placeholderTextColor={colors.mutedDark}
              value={displayName}
              onChangeText={setDisplayName}
            />
          </View>

          {/* Bio */}
          <View style={{ gap: 9 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={label}>Bio</Text>
              <Text style={count}>{bio.length}/280</Text>
            </View>
            <TextInput
              style={[input, { minHeight: 84, textAlignVertical: 'top' }]}
              multiline
              maxLength={280}
              placeholder="Season-ticket holder. Ballpark hunter. Tell people what you're about."
              placeholderTextColor={colors.mutedDark}
              value={bio}
              onChangeText={setBio}
            />
          </View>

          {/* Favorites */}
          <View style={{ gap: 9 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={label}>Favorite venues</Text>
              <Text style={count}>{favorites.length}/4</Text>
            </View>
            {favorites.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {favorites.map(id => (
                  <Pressable
                    key={id}
                    onPress={() => toggleFav(id)}
                    style={{
                      backgroundColor: colors.brand,
                      borderWidth: 2,
                      borderColor: colors.ink,
                      borderRadius: 20,
                      paddingHorizontal: 11,
                      paddingVertical: 4,
                    }}
                  >
                    <Text style={{ fontFamily: font.sansX, fontSize: 12, color: colors.ink }}>{venueName(id)} ×</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <TextInput
              style={input}
              placeholder="Search venues to pin…"
              placeholderTextColor={colors.mutedDark}
              value={search}
              onChangeText={setSearch}
            />
            <View
              style={{ maxHeight: 190, borderWidth: 2, borderColor: colors.line, borderRadius: 7, overflow: 'hidden' }}
            >
              <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {matches.map(v => {
                  const on = favorites.includes(v.id);
                  const full = favorites.length >= 4 && !on;
                  return (
                    <Pressable
                      key={v.id}
                      disabled={full}
                      onPress={() => toggleFav(v.id)}
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        gap: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderBottomWidth: 1,
                        borderBottomColor: '#f0f0f0',
                        backgroundColor: on ? '#fffbe0' : '#fff',
                        opacity: full ? 0.4 : 1,
                      }}
                    >
                      <Text
                        numberOfLines={1}
                        style={{ flexShrink: 1, fontFamily: font.sansBold, fontSize: 14, color: '#222' }}
                      >
                        {v.name}
                      </Text>
                      <Text style={{ fontFamily: font.sans, fontSize: 12, color: colors.muted }}>{v.city ?? ''}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </View>

          {err ? <Text style={{ fontFamily: font.sansBold, fontSize: 13, color: colors.danger }}>{err}</Text> : null}

          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <Button title="Cancel" variant="outline" onPress={close} />
            <Button title={busy ? 'Saving…' : 'Save profile'} variant="punch" loading={busy} onPress={save} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  );
}
