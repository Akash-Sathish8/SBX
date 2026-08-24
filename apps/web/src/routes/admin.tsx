import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { SiteNav } from '../components/SiteNav';
import { PageCssGuard } from '../components/PageCssGuard';
import { useAuth } from '../components/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminTipsTab } from '../components/admin/AdminTipsTab';
import { AdminReviewsTab } from '../components/admin/AdminReviewsTab';
import { AdminUsersTab } from '../components/admin/AdminUsersTab';
import { AdminCuratedTab } from '../components/admin/AdminCuratedTab';
import { AdminFeedbackTab } from '../components/admin/AdminFeedbackTab';
import { AdminActivityTab } from '../components/admin/AdminActivityTab';
import { api } from '../lib/trpcClient';

// The staff data manager. This page's role check is UX only — every admin
// procedure re-checks users.role server-side (adminProcedure), so the worst a
// non-admin can do here is look at an empty shell.
export const Route = createFileRoute('/admin')({
  head: () => ({
    meta: [{ title: 'Snapback · Admin' }],
  }),
  component: AdminPage,
});

const tabTrigger =
  'cursor-pointer rounded-[7px] border-2 border-transparent px-4 py-2 text-[13px] font-extrabold uppercase tracking-[.4px] data-[state=active]:border-[#111] data-[state=active]:bg-brand data-[state=active]:shadow-[3px_3px_0_#111]';

function AdminPage() {
  const { user, loading, openAuth } = useAuth();
  const [admin, setAdmin] = useState<boolean | null>(null); // null = checking

  useEffect(() => {
    if (!user) {
      // oxlint-disable-next-line react/set-state-in-effect -- syncing to the external session: signing out must drop the admin flag, which cannot happen during render
      setAdmin(null);
      return;
    }
    let alive = true;
    api()
      .admin.me.query()
      .then(r => {
        if (alive) setAdmin(r.admin);
      })
      .catch(() => {
        if (alive) setAdmin(false);
      });
    return () => {
      alive = false;
    };
  }, [user]);

  return (
    <div className="min-h-dvh bg-paper">
      <PageCssGuard id="admin" />
      <SiteNav />
      <main className="mx-auto w-full max-w-[1100px] px-4 py-6">
        <h1 className="font-display pb-1 text-[28px] uppercase tracking-[1px]">Admin</h1>
        <p className="pb-5 text-[13px] font-bold text-[#6b6b6b] uppercase">
          Move tips, moderate reviews, manage the data.
        </p>

        {!user && !loading ? (
          <Empty className="border-2 border-dashed border-[#111]">
            <EmptyHeader>
              <EmptyTitle>Sign in required</EmptyTitle>
              <EmptyDescription>The admin data manager needs a staff account.</EmptyDescription>
            </EmptyHeader>
            <Button variant="brand" className="font-extrabold uppercase" onClick={() => openAuth('signin')}>
              Sign in
            </Button>
          </Empty>
        ) : user && admin === false ? (
          <Empty className="border-2 border-dashed border-[#111]">
            <EmptyHeader>
              <EmptyTitle>Not authorized</EmptyTitle>
              <EmptyDescription>This account doesn't have admin access.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : user && admin ? (
          <Tabs defaultValue="overview">
            <TabsList className="mb-4 flex h-auto flex-wrap gap-1 bg-transparent p-0">
              <TabsTrigger value="overview" className={tabTrigger}>
                Overview
              </TabsTrigger>
              <TabsTrigger value="tips" className={tabTrigger}>
                Tips
              </TabsTrigger>
              <TabsTrigger value="reviews" className={tabTrigger}>
                Reviews
              </TabsTrigger>
              <TabsTrigger value="feedback" className={tabTrigger}>
                Feedback
              </TabsTrigger>
              <TabsTrigger value="users" className={tabTrigger}>
                Users
              </TabsTrigger>
              <TabsTrigger value="curated" className={tabTrigger}>
                Curated
              </TabsTrigger>
              <TabsTrigger value="activity" className={tabTrigger}>
                Activity
              </TabsTrigger>
            </TabsList>
            <TabsContent value="overview">
              <AdminOverviewTab />
            </TabsContent>
            <TabsContent value="tips">
              <AdminTipsTab />
            </TabsContent>
            <TabsContent value="reviews">
              <AdminReviewsTab />
            </TabsContent>
            <TabsContent value="feedback">
              <AdminFeedbackTab />
            </TabsContent>
            <TabsContent value="users">
              <AdminUsersTab />
            </TabsContent>
            <TabsContent value="curated">
              <AdminCuratedTab />
            </TabsContent>
            <TabsContent value="activity">
              <AdminActivityTab />
            </TabsContent>
          </Tabs>
        ) : (
          // Auth still resolving, or admin.me in flight — no blank flash.
          <div className="flex justify-center py-16">
            <Spinner className="size-6" />
          </div>
        )}
      </main>
    </div>
  );
}
