import { Locator, Page } from "@playwright/test";

/** The cart side panel: lines, total, "Place order" and the result message. */
export class CartPanel {
  readonly total: Locator;
  readonly emptyMessage: Locator;
  readonly placeOrderButton: Locator;
  /** Confirmation or error shown after "Place order". */
  readonly orderMessage: Locator;

  constructor(private readonly page: Page) {
    this.total = page.locator("#cart-total");
    this.emptyMessage = page.getByText("Your cart is empty.");
    this.placeOrderButton = page.getByRole("button", { name: "Place order" });
    this.orderMessage = page.locator("#order-message");
  }

  quantityOf(productName: string): Locator {
    return this.page.getByLabel(`Quantity of ${productName}`);
  }

  async setQuantity(productName: string, quantity: number): Promise<void> {
    const input = this.quantityOf(productName);
    await input.fill(String(quantity));
    await input.press("Tab"); // the app reacts on "change"
  }

  async remove(productName: string): Promise<void> {
    await this.page.getByRole("button", { name: `Remove ${productName}` }).click();
  }

  async placeOrder(): Promise<void> {
    await this.placeOrderButton.click();
  }
}
