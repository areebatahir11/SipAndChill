import { requirePage } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { loadDiscountsPage } from '@/modules/menu/discounts';
import DiscountsManager from '@/features/discounts/DiscountsManager';

// Loaded on the server in one parallel round trip, so the page opens with its data (no loading spinner, no second request).
export default async function DiscountsPage() {
  const auth = await requirePage(P.PRODUCTS_MANAGE);
  return <DiscountsManager initial={await loadDiscountsPage(auth.tenantId)} />;
}
