import { authClient } from './authClient';

// Reactive session state — re-renders on sign-in/out.
export function useSession() {
  const { data, isPending } = authClient.useSession();
  return {
    session: data ?? null,
    user: data?.user ?? null,
    signedIn: Boolean(data?.user),
    loading: isPending,
  };
}
