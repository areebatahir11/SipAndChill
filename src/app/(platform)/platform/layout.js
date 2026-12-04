import PlatformSidebar from '@/components/layout/PlatformSidebar';
import { requirePlatformPage } from '@/lib/auth/platform-guard';

/** Every page under /platform requires a signed-in PearlSolutions admin. */
export default async function PlatformLayout({ children }) {
  const { user } = await requirePlatformPage();
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[280px_minmax(0,1fr)]">
      <PlatformSidebar user={user} />
      <main className="mx-auto w-full min-w-0 max-w-[1320px] p-3 md:p-5 lg:p-6 lg:pt-3">{children}</main>
    </div>
  );
}
