import { Locator, Page } from "@playwright/test";

/** The product details dialog opened from a product name. */
export class ProductDialog {
  readonly root: Locator;
  readonly title: Locator;
  readonly description: Locator;
  readonly price: Locator;
  readonly stock: Locator;
  readonly addButton: Locator;
  readonly closeButton: Locator;

  constructor(page: Page) {
    this.root = page.getByRole("dialog");
    this.title = this.root.getByRole("heading");
    this.description = this.root.locator("#dialog-description");
    this.price = this.root.locator("#dialog-price");
    this.stock = this.root.locator("#dialog-stock");
    this.addButton = this.root.getByRole("button", { name: "Add to cart" });
    this.closeButton = this.root.getByRole("button", { name: "Close" });
  }

  async close(): Promise<void> {
    await this.closeButton.click();
  }
}
