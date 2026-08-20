import { useEffect, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { SiteNav } from '../../components/SiteNav';
import { PageCssGuard } from '../../components/PageCssGuard';
import { ProfileView } from '../../components/profile/ProfileView';
import { FollowButton } from '../../components/profile/FollowButton';
import { useVenues } from '../../components/profile/useVenues';
import { container, notchButton, empty } from '../../components/profile/ui';
import type { ProfileData } from '../../components/profile/types';
import { api } from '../../lib/trpcClient';

// Public, shareable fan profile — same diary-feed view as /profile, read-only,
// with a Follow button. Reachable at /u/<username>; the app has no server loaders
// so this renders client-side (generic title set below).
export const Route = createFileRoute('/u/$username')({
  head: ({ params }) => ({
    meta: [{ title: `${params.username} on Snapback` }],
  }),
  component: PublicProfilePage,
});

function PublicProfilePage() {
  const { username } = Route.useParams();
  const venues = useVenues();
  const [state, setState] = useState<'loading' | 'ok' | '404'>('loading');
  const [data, setData] = useState<ProfileData | null>(null);
  const [mine, setMine] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    // oxlint-disable-next-line react/set-state-in-effect -- request lifecycle: marks the in-flight fetch for the new :username, which is not knowable during render
    setState('loading');
    api()
      .profile.byUsername.query({ username })
      .then(p => {
        if (!alive) return;
        setData({
          username: p.username,
          displayName: p.displayName,
          bio: p.bio,
          avatar: p.avatar,
          favorites: p.favorites ?? [],
          createdAt: p.createdAt,
          rankings: p.rankings ?? [],
          reviews: p.reviews ?? [],
          followers: p.followers ?? 0,
          following: p.following ?? 0,
          stadiums: p.stadiums,
        });
        setMine(!!p.mine);
        setIsFollowing(!!p.isFollowing);
        setState('ok');
      })
      .catch(() => {
        if (alive) setState('404');
      });
    return () => {
      alive = false;
    };
  }, [username]);

  const share = () => {
    try {
      navigator.clipboard?.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  };

  const headerAction = data ? (
    <>
      {mine ? (
        <Button asChild variant="brand" className={notchButton()}>
          <Link to="/profile">Edit profile</Link>
        </Button>
      ) : (
        <FollowButton
          username={data.username || username}
          initialFollowing={isFollowing}
          onChange={(f, followers) => {
            setIsFollowing(f);
            setData(d => (d ? { ...d, followers } : d));
          }}
        />
      )}
      <Button variant="brand" className={notchButton({ tone: 'dark' })} onClick={share}>
        {copied ? 'Copied!' : 'Share'}
      </Button>
    </>
  ) : null;

  return (
    <>
      <PageCssGuard id="profile" />
      <SiteNav />
      {state === 'loading' ? (
        <div className="pt-[30px] pb-[70px]">
          <div className={container}>
            <div className={empty}>Loading…</div>
          </div>
        </div>
      ) : state === '404' ? (
        <div className="pt-[30px] pb-[70px]">
          <div className={container}>
            <h1 className="mb-[10px] font-display text-[28px] uppercase tracking-[1px] text-[#222]">
              No fan named “{username}”
            </h1>
            <div className={empty}>
              That profile doesn’t exist.{' '}
              <Link to="/" className="font-extrabold !text-[#b58900] hover:!text-[#111]">
                ← Home
              </Link>
            </div>
          </div>
        </div>
      ) : data ? (
        <ProfileView data={data} mine={false} venues={venues} headerAction={headerAction} />
      ) : null}
      <footer className="bg-black py-[34px] text-[13px] text-[#888]">
        <div className={container}>
          © 2026 Snapback Sports.{' '}
          <Link to="/" className="font-bold !text-brand">
            ← Home
          </Link>
        </div>
      </footer>
    </>
  );
}
