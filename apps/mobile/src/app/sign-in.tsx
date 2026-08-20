import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { authClient } from '@/auth/authClient';
import { syncMyRankingsAfterSignIn } from '@/lib/myRankings';
import { syncMyVisitsAfterSignIn } from '@/lib/myVisits';
import { queryClient } from '@/lib/queryClient';
import { apiData } from '@/api/client';
import { absUrl } from '@/api/config';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Type';
import { colors, font } from '@/theme/tokens';
import type { UserRanking } from '@/api/types';

const inputStyle = {
  backgroundColor: colors.cream,
  borderWidth: 2,
  borderColor: colors.line,
  borderRadius: 9,
  paddingVertical: 12,
  paddingHorizontal: 14,
  fontFamily: font.sans,
  fontSize: 15,
  color: colors.ink,
} as const;

function Field(props: React.ComponentProps<typeof TextInput>) {
  return <TextInput placeholderTextColor={colors.mutedDark} style={inputStyle} {...props} />;
}

export default function SignIn() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [identity, setIdentity] = useState(''); // email or username (sign in)
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function afterAuth() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    // Push the local ballot/checklist up, then let every auth-scoped query refetch.
    await syncMyRankingsAfterSignIn(() => apiData<UserRanking[]>('/api/rankings'));
    await syncMyVisitsAfterSignIn();
    queryClient.invalidateQueries();
    router.back();
  }

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      if (mode === 'in') {
        const id = identity.trim();
        const res = id.includes('@')
          ? await authClient.signIn.email({ email: id, password })
          : await authClient.signIn.username({ username: id, password });
        if (res.error) throw new Error(res.error.message || 'Sign-in failed');
      } else {
        const res = await authClient.signUp.email({
          email: email.trim(),
          password,
          name: username.trim(),
          username: username.trim(),
        });
        if (res.error) throw new Error(res.error.message || 'Sign-up failed');
      }
      await afterAuth();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.inkSoft }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <Image
            source={{ uri: absUrl('/img/logo.png') }}
            style={{ width: 64, height: 64, borderRadius: 12 }}
            cachePolicy="disk"
          />
          <Display size={26} color="#fff">
            {mode === 'in' ? 'Welcome back' : 'Join Snapback'}
          </Display>
          {mode === 'up' ? (
            <Text style={{ fontFamily: font.sans, fontSize: 14, color: '#cfcfc6', textAlign: 'center' }}>
              Create a free account to save your gameday rankings.
            </Text>
          ) : null}
        </View>

        {mode === 'in' ? (
          <Field
            placeholder="Email or username"
            autoCapitalize="none"
            autoCorrect={false}
            value={identity}
            onChangeText={setIdentity}
          />
        ) : (
          <>
            <Field
              placeholder="Email"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <Field
              placeholder="Username (letters, numbers, _)"
              autoCapitalize="none"
              autoCorrect={false}
              value={username}
              onChangeText={setUsername}
            />
          </>
        )}
        <Field placeholder="Password" secureTextEntry value={password} onChangeText={setPassword} />

        {error ? <Text style={{ fontFamily: font.sansSemi, fontSize: 13, color: colors.danger }}>{error}</Text> : null}

        <Button
          title={mode === 'in' ? 'Sign in' : 'Create account'}
          variant="punch"
          size="lg"
          loading={busy}
          onPress={submit}
        />

        <Pressable onPress={() => setMode(mode === 'in' ? 'up' : 'in')} style={{ alignItems: 'center', padding: 8 }}>
          <Text style={{ fontFamily: font.sansSemi, fontSize: 13, color: colors.brand }}>
            {mode === 'in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
          </Text>
        </Pressable>

        <Pressable onPress={() => router.back()} style={{ alignItems: 'center', padding: 4 }}>
          <Text style={{ fontFamily: font.sans, fontSize: 13, color: '#9a9a90' }}>Not now</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
