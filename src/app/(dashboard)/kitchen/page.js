import { requirePage } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import KitchenBoard from '@/features/kitchen/KitchenBoard';

export default async function KitchenPage() {
  await requirePage(P.KITCHEN_VIEW);
  return <KitchenBoard />;
}
