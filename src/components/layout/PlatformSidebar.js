'use client';
import { Button } from '@/components/ui';
import NavLink from './NavLink';
import NavShell from './NavShell';
import { signOut } from './sign-out';

/** Navigation shell for the PearlSolutions area. Same look as the business sidebar. */
export default function PlatformSidebar({ user }) {
  return (
    <NavShell title="PearlSolutions">
      <div className="px-1.5 text-center">
        {/* Dark-background version of the PearlSolutions logo (transparent PNG). */}
        <img src="/brand/pearl-logo-dark.png" alt="PearlSolutions" width={720} height={484} className="mx-auto block h-auto w-[140px]" />
        <small className="text-[12.5px] text-taupe">Platform admin</small>
      </div>

      <nav className="slim-scroll flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        <NavLink href="/platform" hint="Earnings and who needs to pay">Overview</NavLink>
        <NavLink href="/platform/clients" exact={false} hint="Shops using your software">My Clients</NavLink>
        <NavLink href="/platform/usage" hint="Logins and features used">Usage Analytics</NavLink>
        <NavLink href="/platform/account" hint="Change your password">My Account</NavLink>
      </nav>

      <div className="grid gap-2.5 rounded-3xl bg-white/8 p-3">
        <div className="flex items-center gap-3">
          <div className="grid size-10 flex-none place-items-center rounded-full bg-rose font-display text-lg font-bold text-night">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 leading-tight">
            <b className="block truncate text-white">{user.name}</b>
            <small className="text-taupe">Super admin</small>
          </div>
        </div>
        <Button variant="sidebar" size="sm" onClick={signOut}>Log out</Button>
      </div>
    </NavShell>
  );
}
