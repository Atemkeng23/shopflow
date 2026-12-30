import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { Cart } from "../public/js/cart.js";

// Node has no localStorage: a minimal in-memory one lets us test persistence.
class MemoryStorage {
  #items = new Map();
  getItem(key) {
    return this.#items.has(key) ? this.#items.get(key) : null;
  }
  setItem(key, value) {
    this.#items.set(key, String(value));
  }
}

const mug = { id: 1, name: "Mug", price: "12.50", stock: 3 };
const tee = { id: 2, name: "Tee", price: "20.00", stock: 0 };
const productsById = new Map([
  [mug.id, mug],
  [tee.id, tee],
]);

beforeEach(() => {
  globalThis.localStorage = new MemoryStorage();
});

describe("Cart", () => {
  it("starts empty", () => {
    const cart = Cart.load();
    assert.equal(cart.isEmpty, true);
    assert.equal(cart.totalCents(productsById), 0);
  });

  it("adds one unit per call and never goes over the stock", () => {
    const cart = Cart.load();
    for (let i = 0; i < 5; i++) cart.addOne(mug);
    assert.deepEqual(cart.entries(), [[1, 3]]);
  });

  it("ignores out-of-stock products", () => {
    const cart = Cart.load();
    cart.addOne(tee);
    assert.equal(cart.isEmpty, true);
  });

  it("computes an exact total in cents", () => {
    const cart = Cart.load();
    cart.addOne(mug);
    cart.addOne(mug);
    assert.equal(cart.totalCents(productsById), 2500);
  });

  it("removes a line when the quantity drops below 1", () => {
    const cart = Cart.load();
    cart.addOne(mug);
    cart.setQuantity(mug.id, 0, mug.stock);
    assert.equal(cart.isEmpty, true);
  });

  it("caps a typed quantity at the available stock", () => {
    const cart = Cart.load();
    cart.addOne(mug);
    cart.setQuantity(mug.id, 99, mug.stock);
    assert.deepEqual(cart.entries(), [[1, 3]]);
  });

  it("builds the order request lines", () => {
    const cart = Cart.load();
    cart.addOne(mug);
    assert.deepEqual(cart.toOrderLines(), [{ productId: 1, quantity: 1 }]);
  });

  it("survives a reload through storage", () => {
    const cart = Cart.load();
    cart.addOne(mug);
    cart.addOne(mug);
    assert.deepEqual(Cart.load().entries(), [[1, 2]]);
  });

  it("starts empty when storage holds garbage", () => {
    localStorage.setItem("shopflow.cart", "{not json");
    assert.equal(Cart.load().isEmpty, true);
  });

  it("still works when storage is unavailable", () => {
    delete globalThis.localStorage;
    const cart = Cart.load();
    cart.addOne(mug);
    assert.deepEqual(cart.entries(), [[1, 1]]);
  });
});
