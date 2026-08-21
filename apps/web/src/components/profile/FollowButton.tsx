import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from '../auth/AuthProvider';
import { notchButton } from './ui';
import { api } from '../../lib/trpcClient';

// Follow / unfollow a fan. Optimistic toggle; reverts on failure. Signed-out taps
// open the sign-in modal (same pattern as Reviews.tsx).
export function FollowButton({
  username,
  initialFollowing,
  onChange,
}: {
  username: string;
  initialFollowing: boolean;
  onChange?: (following: boolean, followers: number) => void;
}) {
  const { user, openAuth } = useAuth();
  const [following, setFollowing] = useState(initialFollowing);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (!user) {
      openAuth('signin');
      return;
    }
    if (busy) return;
    const next = !following;
    setFollowing(next);
    setBusy(true); // optimistic
    try {
      const r = next
        ? await api().profile.follow.mutate({ username })
        : await api().profile.unfollow.mutate({ username });
      setFollowing(r.isFollowing);
      onChange?.(r.isFollowing, r.followers);
    } catch {
      setFollowing(!next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      variant="brand"
      className={cn(notchButton({ tone: following ? 'dark' : 'default' }), 'px-[20px]')}
      onClick={toggle}
      disabled={busy}
    >
      {following ? 'Following' : 'Follow'}
    </Button>
  );
}
