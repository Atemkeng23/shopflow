import { Locator, Page } from "@playwright/test";

import { CartPanel } from "./CartPanel";
import { OrdersPanel } from "./OrdersPanel";
import { ProductCard } from "./ProductCard";
import { ProductDialog } from "./ProductDialog";

/**
 * Entry point of the Page Object Model: the single shop page and its components.
 * Tests talk to this class in business terms; only the page objects know selectors.
 */
export class ShopPage {
  readonly customerInput: Locator;
  readonly cart: CartPanel;
  readonly orders: OrdersPanel;
  readonly productDialog: ProductDialog;

  constructor(readonly page: Page) {
    this.customerInput = page.getByLabel("Your name");
    this.cart = new CartPanel(page);
    this.orders = new OrdersPanel(page);
    this.productDialog = new ProductDialog(page);
  }

  /** Opens the shop and identifies the shopper. */
  async open(customer: string): Promise<void> {
    await this.page.goto("/");
    await this.customerInput.fill(customer);
    await this.customerInput.press("Enter");
  }

  async reload(): Promise<void> {
    await this.page.reload();
  }

  product(name: string): ProductCard {
    return new ProductCard(this.page, name);
  }
}
