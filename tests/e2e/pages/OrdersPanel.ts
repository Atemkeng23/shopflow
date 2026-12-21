import { Locator, Page } from "@playwright/test";

/** The "My orders" section. */
export class OrdersPanel {
  readonly items: Locator;
  readonly message: Locator;

  constructor(page: Page) {
    this.items = page.locator("#orders .order");
    this.message = page.locator("#orders-message");
  }

  /** Orders are listed newest first, so index 0 is the latest. */
  order(index: number): Locator {
    return this.items.nth(index);
  }
}
