import { unique } from "../api/ShopApi";
import { expect, test } from "../fixtures";

test.describe("purchase journey", () => {
  test("a shopper browses, fills the cart, orders and sees the order", async ({ shop, api }) => {
    const mug = await api.createProduct({
      name: unique("E2E Mug"),
      price: "12.50",
      stock: 3,
      description: "A mug for end-to-end tests",
    });
    const mugCard = shop.product(mug.name);

    // US-1: the product is listed with its price and stock
    await shop.open(unique("shopper"));
    await expect(mugCard.price).toHaveText("€12.50");
    await expect(mugCard.stock).toHaveText("3 left");

    // US-2: details open in a dialog
    await mugCard.openDetails();
    await expect(shop.productDialog.title).toHaveText(mug.name);
    await expect(shop.productDialog.description).toHaveText("A mug for end-to-end tests");
    await shop.productDialog.close();

    // US-3: adding twice increases the quantity, the total is exact
    await mugCard.addToCart(2);
    await expect(shop.cart.quantityOf(mug.name)).toHaveValue("2");
    await expect(shop.cart.total).toHaveText("€25.00");

    // US-4: placing the order confirms it and empties the cart
    await shop.cart.placeOrder();
    await expect(shop.cart.orderMessage).toHaveText(/Order #\d+ confirmed\. Total €25\.00\./);
    await expect(shop.cart.emptyMessage).toBeVisible();

    // Stock went down in the catalog, and the page shows it
    expect((await api.getProduct(mug.id)).stock).toBe(1);
    await expect(mugCard.stock).toHaveText("1 left");

    // US-5: the order appears in "My orders"
    await expect(shop.orders.items).toHaveCount(1);
    await expect(shop.orders.order(0)).toContainText("€25.00");
    await expect(shop.orders.order(0)).toContainText(`2 × ${mug.name} at €12.50`);
  });

  test("the order is refused with a clear message when stock ran out meanwhile", async ({ shop, api }) => {
    const tee = await api.createProduct({ name: unique("E2E Tee"), price: "20.00", stock: 1 });
    await shop.open(unique("late-shopper"));
    await shop.product(tee.name).addToCart();

    // Someone else buys the last one before we click "Place order"
    await api.placeOrder(unique("fast-shopper"), tee.id, 1);

    await shop.cart.placeOrder();
    await expect(shop.cart.orderMessage).toContainText("Not enough stock");
    // The cart is kept so the shopper can adjust it
    await expect(shop.cart.quantityOf(tee.name)).toHaveValue("1");
    await expect(shop.product(tee.name).stock).toHaveText("Out of stock");
  });

  test("an out-of-stock product cannot be added to the cart", async ({ shop, api }) => {
    const soldOut = await api.createProduct({ name: unique("E2E Sold out"), price: "5.00", stock: 0 });
    await shop.open(unique("shopper"));

    const card = shop.product(soldOut.name);
    await expect(card.stock).toHaveText("Out of stock");
    await expect(card.addButton).toBeDisabled();
  });

  test("the cart survives a page reload", async ({ shop, api }) => {
    const cap = await api.createProduct({ name: unique("E2E Cap"), price: "9.90", stock: 10 });
    await shop.open(unique("shopper"));
    await shop.product(cap.name).addToCart();
    await shop.cart.setQuantity(cap.name, 3);
    await expect(shop.cart.total).toHaveText("€29.70");

    await shop.reload();

    await expect(shop.cart.quantityOf(cap.name)).toHaveValue("3");
    await expect(shop.cart.total).toHaveText("€29.70");
  });

  test("removing the last line empties the cart", async ({ shop, api }) => {
    const pen = await api.createProduct({ name: unique("E2E Pen"), price: "2.00", stock: 5 });
    await shop.open(unique("shopper"));
    await shop.product(pen.name).addToCart();

    await shop.cart.remove(pen.name);

    await expect(shop.cart.emptyMessage).toBeVisible();
    await expect(shop.cart.total).toHaveText("€0.00");
    await expect(shop.cart.placeOrderButton).toBeDisabled();
  });

  test("a new shopper sees that they have no orders yet", async ({ shop }) => {
    await shop.open(unique("newcomer"));
    await expect(shop.orders.message).toHaveText("No orders yet.");
  });

  test("a product name is displayed as text, never executed", async ({ shop, api }) => {
    const name = unique('<img src=x onerror="window.__xss=1">');
    await api.createProduct({ name, price: "1.00", stock: 1 });
    await shop.open(unique("shopper"));

    await expect(shop.product(name).nameButton).toBeVisible();
    expect(await shop.page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });
});
