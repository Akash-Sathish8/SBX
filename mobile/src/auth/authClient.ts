import { createAuthClient } from 'better-auth/react'
import { expoClient } from '@better-auth/expo/client'
import { usernameClient } from 'better-auth/client/plugins'
import * as SecureStore from 'expo-secure-store'
import { API_URL } from '@/api/config'

// Talks to the deployed Better Auth instance (web repo src/lib/auth.ts, which
// carries the matching server-side expo() plugin). The expo client persists
// the session cookie in SecureStore; src/api/client.ts attaches it explicitly
// on every request via authClient.getCookie().
export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [
    usernameClient(),
    expoClient({ scheme: 'sbx', storagePrefix: 'sbx', storage: SecureStore }),
  ],
})
