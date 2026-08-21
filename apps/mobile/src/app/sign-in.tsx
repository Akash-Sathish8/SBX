import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View, Pressable } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { authClient } from '@/auth/authClient';
import { syncMyRankingsAfterSignIn } from '@/lib/myRankings';
import { syncMyVisitsAfterSignIn } from '@/lib/myVisits';
import { trpcClient } from '@/api/trpc';
import { syncChecklistAfterSignIn } from '@/lib/myBucketList';
import { queryClient } from '@/lib/queryClient';
import { absUrl } from '@/api/config';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Type';
import { Image } from '@/theme/styled';
import { colors } from '@/theme/tokens';

const INPUT = 'rounded-[9px] border-2 border-line bg-cream px-3.5 py-3 font-body text-[15px] text-ink';

function Field(props: React.ComponentProps<typeof TextInput>) {
  return <TextInput placeholderTextColor={colors.mutedDark} className={INPUT} {...props} />;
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
    await syncMyRankingsAfterSignIn(() => trpcClient.rankings.list.query());
    await syncMyVisitsAfterSignIn();
    await syncChecklistAfterSignIn();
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
    <KeyboardAvoidingView className="flex-1 bg-ink-soft" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerClassName="gap-3.5 p-6 pt-10" keyboardShouldPersistTaps="handled">
        <View className="mb-2 items-center gap-2.5">
          <Image source={{ uri: absUrl('/img/logo.png') }} className="h-16 w-16 rounded-xl" cachePolicy="disk" />
          <Display className="text-[26px] text-white">{mode === 'in' ? 'Welcome back' : 'Join Snapback'}</Display>
          {mode === 'up' ? (
            <Text className="text-center font-body text-[14px] text-[#cfcfc6]">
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

        {error ? <Text className="font-body-semi text-[13px] text-danger">{error}</Text> : null}

        <Button
          title={mode === 'in' ? 'Sign in' : 'Create account'}
          variant="punch"
          size="lg"
          loading={busy}
          onPress={submit}
        />

        <Pressable onPress={() => setMode(mode === 'in' ? 'up' : 'in')} className="items-center p-2">
          <Text className="font-body-semi text-[13px] text-brand">
            {mode === 'in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
          </Text>
        </Pressable>

        <Pressable onPress={() => router.back()} className="items-center p-1">
          <Text className="font-body text-[13px] text-[#9a9a90]">Not now</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
