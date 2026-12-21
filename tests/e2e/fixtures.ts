import { test as base } from "@playwright/test";

import { ShopApi } from "./api/ShopApi";
import { ShopPage } from "./pages/ShopPage";

type ShopFixtures = {
  /** The shop UI as page objects. */
  shop: ShopPage;
  /** Direct API access for test data and checks. */
  api: ShopApi;
};

/** Every test receives ready-made `shop` and `api` objects: no `new ShopPage(page)` in tests. */
export const test = base.extend<ShopFixtures>({
  shop: async ({ page }, use) => {
    await use(new ShopPage(page));
  },
  api: async ({ request }, use) => {
    await use(new ShopApi(request));
  },
});

export { expect } from "@playwright/test";
