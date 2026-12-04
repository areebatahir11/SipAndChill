'use client';
import { PERMISSIONS as P, ROUTE_ACCESS } from '@/lib/permissions/codes.mjs';
import { Button } from '@/components/ui';
import { useAuth } from './AuthProvider';
import NavLink from './NavLink';
import NavShell from './NavShell';
import TenantLogo from './TenantLogo';
import { signOut } from './sign-out';
import PlanChip from '@/features/billing/PlanChip';

export default function Sidebar() {
  const { user, tenant, role, can, kitchen } = useAuth();
  // A shop without a kitchen station sees no kitchen link, except whoever can set one up and the kitchen staff themselves.
  const wanted = (n) => n.href !== '/kitchen' || kitchen || can([P.KITCHEN_MANAGE, P.KITCHEN_PREPARE]);

  return (
    <NavShell title={tenant.name}>
      <div className="px-1">
        <TenantLogo tenant={tenant} />
        <small className={`mt-1.5 block text-[12.5px] text-taupe ${tenant.logoVersion ? 'text-center' : 'ml-[52px]'}`}>Shop manager</small>
      </div>

      <nav className="slim-scroll -mr-2 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pr-2">
        {ROUTE_ACCESS.filter((n) => n.menu !== false && can(n.any) && wanted(n)).map((n) => (
          <NavLink key={n.href} href={n.href} hint={n.hint} exact={n.href === '/'}>{n.label}</NavLink>
        ))}
        <NavLink href="/account" hint="Change your password">My Account</NavLink>
      </nav>

      <PlanChip />
      <div className="grid gap-2.5 rounded-3xl bg-white/8 p-3">
        <div className="flex items-center gap-3">
          <div className="grid size-10 flex-none place-items-center rounded-full bg-rose font-display text-lg font-bold text-night">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 leading-tight">
            <b className="block truncate text-white">{user.name}</b>
            <small className="text-taupe">{role.name}</small>
          </div>
        </div>
        <Button variant="sidebar" size="sm" onClick={signOut}>Log out</Button>
      </div>
    </NavShell>
  );
}
