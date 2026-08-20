import '../global.css';
import { useEffect } from 'react';
import { AppState, Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClientProvider, focusManager } from '@tanstack/react-query';
import { TRPCProvider, trpcClient } from '@/api/trpc';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Anton_400Regular } from '@expo-google-fonts/anton';
import {
  Barlow_400Regular,
  Barlow_500Medium,
  Barlow_600SemiBold,
  Barlow_700Bold,
  Barlow_800ExtraBold,
} from '@expo-google-fonts/barlow';
import { queryClient } from '@/lib/queryClient';
import { colors, font } from '@/theme/tokens';

// Everything below the GestureHandlerRootView is navigation CONFIG, not view
// styling: react-navigation takes header/content styling as option objects, so
// these are the app's one legitimate home for style literals.

SplashScreen.preventAutoHideAsync().catch(() => {});

const styles = StyleSheet.create({ root: { flex: 1 } });

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Anton_400Regular,
    Barlow_400Regular,
    Barlow_500Medium,
    Barlow_600SemiBold,
    Barlow_700Bold,
    Barlow_800ExtraBold,
  });

  // react-query's "window focus" on native = app returning to the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (Platform.OS !== 'web') focusManager.setFocused(state === 'active');
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    // GestureHandlerRootView is not a NativeWind interop target.
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={queryClient}>
        <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.cream },
              headerTintColor: colors.ink,
              headerTitleStyle: { fontFamily: font.display, fontSize: 17 },
              headerShadowVisible: false,
              headerBackButtonDisplayMode: 'minimal',
              contentStyle: { backgroundColor: colors.paper },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="sign-in" options={{ presentation: 'modal', headerShown: false }} />
            <Stack.Screen name="edit-profile" options={{ presentation: 'modal' }} />
          </Stack>
        </TRPCProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
