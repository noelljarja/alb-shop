import type { ClaimedShop } from "@/shared/types";
import { customAdapter } from "./custom";
import { genericAdapter } from "./generic";
import { shopifyAdapter } from "./shopify";
import type { Adapter } from "./types";
import { woocommerceAdapter } from "./woocommerce";

export type { Adapter, AdapterContext, PageResult } from "./types";

/** Pick the adapter for a shop. Platforms without a dedicated API use the generic JSON-LD adapter. */
export function adapterFor(shop: Pick<ClaimedShop, "platform" | "adapterConfig">): Adapter {
  if (shop.adapterConfig?.selectors && shop.adapterConfig.listingUrls?.length) return customAdapter;
  switch (shop.platform) {
    case "woocommerce":
      return woocommerceAdapter;
    case "shopify":
      return shopifyAdapter;
    case "custom":
      return customAdapter;
    default:
      return genericAdapter;
  }
}

export { customAdapter, genericAdapter, shopifyAdapter, woocommerceAdapter };
