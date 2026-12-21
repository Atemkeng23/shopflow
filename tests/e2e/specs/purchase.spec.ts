import { expect, test } from "@playwright/test";

import { createProduct, getProduct, openShopAs, orderDirectly, productCard, unique } from "./helpers";

test.describe("purchase journey", () => {
  test("a shopper browses, fills the cart, orders and sees the order", async ({ page, request }) => {
    const mug = await createProduct(request, {
      name: unique("E2E Mug"),
      price: "12.50",
      stock: 3,
      description: "A mug for end-to-end tests",
    });
    const customer = unique("shopper");

    // US-1: the product is listed with its price and stock
    await openShopAs(page, customer);
    const card = productCard(page, mug.name);
    await expect(card).toContainText("€12.50");
    await expect(card).toContainText("3 left");

    // US-2: details open in a dialog
    await card.getByRole("button", { name: mug.name, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("A mug for end-to-end tests");
    await dialog.getByRole("button", { name: "Close" }).click();

    // US-3: adding twice increases the quantity, the total is exact
    const addButton = card.getByRole("button", { name: `Add ${mug.name} to cart` });
    await addButton.click();
    await addButton.click();
    await expect(page.getByLabel(`Quantity of ${mug.name}`)).toHaveValue("2");
    await expect(page.locator("#cart-total")).toHaveText("€25.00");

    // US-4: placing the order confirms it and empties the cart
    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page.locator("#order-message")).toHaveText(/Order #\d+ confirmed\. Total €25\.00\./);
    await expect(page.getByText("Your cart is empty.")).toBeVisible();

    // Stock went down in the catalog, and the page shows it
    expect((await getProduct(request, mug.id)).stock).toBe(1);
    await expect(card).toContainText("1 left");

    // US-5: the order appears in "My orders"
    const orders = page.locator("#orders .order");
    await expect(orders).toHaveCount(1);
    await expect(orders.first()).toContainText("€25.00");
    await expect(orders.first()).toContainText(`2 × ${mug.name} at €12.50`);
  });

  test("the order is refused with a clear message when stock ran out meanwhile", async ({ page, request }) => {
    const tee = await createProduct(request, { name: unique("E2E Tee"), price: "20.00", stock: 1 });
    await openShopAs(page, unique("late-shopper"));
    await productCard(page, tee.name).getByRole("button", { name: `Add ${tee.name} to cart` }).click();

    // Someone else buys the last one before we click "Place order"
    await orderDirectly(request, unique("fast-shopper"), tee.id, 1);

    await page.getByRole("button", { name: "Place order" }).click();
    await expect(page.locator("#order-message")).toContainText("Not enough stock");
    // The cart is kept so the shopper can adjust it
    await expect(page.getByLabel(`Quantity of ${tee.name}`)).toHaveValue("1");
    await expect(productCard(page, tee.name)).toContainText("Out of stock");
  });

  test("an out-of-stock product cannot be added to the cart", async ({ page, request }) => {
    const soldOut = await createProduct(request, { name: unique("E2E Sold out"), price: "5.00", stock: 0 });
    await openShopAs(page, unique("shopper"));

    const card = productCard(page, soldOut.name);
    await expect(card).toContainText("Out of stock");
    await expect(card.getByRole("button", { name: `Add ${soldOut.name} to cart` })).toBeDisabled();
  });

  test("the cart survives a page reload", async ({ page, request }) => {
    const cap = await createProduct(request, { name: unique("E2E Cap"), price: "9.90", stock: 10 });
    await openShopAs(page, unique("shopper"));
    await productCard(page, cap.name).getByRole("button", { name: `Add ${cap.name} to cart` }).click();
    await page.getByLabel(`Quantity of ${cap.name}`).fill("3");
    await page.getByLabel(`Quantity of ${cap.name}`).press("Tab");
    await expect(page.locator("#cart-total")).toHaveText("€29.70");

    await page.reload();

    await expect(page.getByLabel(`Quantity of ${cap.name}`)).toHaveValue("3");
    await expect(page.locator("#cart-total")).toHaveText("€29.70");
  });

  test("a new shopper sees that they have no orders yet", async ({ page }) => {
    await openShopAs(page, unique("newcomer"));
    await expect(page.getByText("No orders yet.")).toBeVisible();
  });

  test("a product name is displayed as text, never executed", async ({ page, request }) => {
    const name = unique('<img src=x onerror="window.__xss=1">');
    await createProduct(request, { name, price: "1.00", stock: 1 });
    await openShopAs(page, unique("shopper"));

    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });
});
