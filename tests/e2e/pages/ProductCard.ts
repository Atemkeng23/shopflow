import { Locator, Page } from "@playwright/test";

/** One product tile in the catalog grid. */
export class ProductCard {
  readonly root: Locator;
  readonly nameButton: Locator;
  readonly price: Locator;
  readonly stock: Locator;
  readonly addButton: Locator;

  constructor(
    page: Page,
    readonly name: string,
  ) {
    this.nameButton = page.getByRole("button", { name, exact: true });
    this.root = page.locator(".product").filter({ has: this.nameButton });
    this.price = this.root.locator(".price");
    this.stock = this.root.locator(".stock");
    this.addButton = this.root.getByRole("button", { name: `Add ${name} to cart` });
  }

  /** Clicks "Add to cart" `times` times (each click adds one unit). */
  async addToCart(times = 1): Promise<void> {
    for (let i = 0; i < times; i++) {
      await this.addButton.click();
    }
  }

  async openDetails(): Promise<void> {
    await this.nameButton.click();
  }
}
