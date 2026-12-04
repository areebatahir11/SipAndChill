import { requirePage } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import KitchenSetup from '@/features/kitchen/KitchenSetup';

export default async function KitchenSetupPage() {
  await requirePage(P.KITCHEN_MANAGE);
  return <KitchenSetup />;
}
