'use client';
import { useState } from 'react';

/**
 * The business's own logo, shown whole on a soft light card (most logos are dark/coloured and vanish on the dark sidebar, and
 * the little taglines under a logo must stay readable). With no logo, or if the picture fails to load, the name is shown as text.
 */
export default function TenantLogo({ tenant }) {
  const [failed, setFailed] = useState(false);
  if (!tenant.logoVersion || failed) {
    return (
      <div className="flex items-center gap-3 font-display text-[21px] font-extrabold leading-tight tracking-tight text-white">
        <span className="grid size-10 flex-none place-items-center rounded-2xl bg-sand"><span className="size-[17px] rotate-45 rounded-[50%_0_50%_50%] bg-night" /></span>
        {tenant.name}
      </div>
    );
  }
  return (
    <div className="grid place-items-center rounded-3xl bg-white px-4 py-3">
      <img src={`/api/settings/logo?v=${tenant.logoVersion}`} alt={`${tenant.name} logo`} onError={() => setFailed(true)} className="h-auto max-h-20 w-full object-contain" />
    </div>
  );
}
