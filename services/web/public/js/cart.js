// The cart model: product ids and quantities, persisted in the browser.
// It knows nothing about the DOM; the cart view renders it.

import { readItem, writeItem } from "./storage.js";
import { toCents } from "./money.js";

const STORAGE_KEY = "shopflow.cart";
const MIN_QUANTITY = 1;

export class Cart {
  #quantities = new Map(); // productId -> quantity

  static load() {
    const cart = new Cart();
    try {
      const saved = JSON.parse(readItem(STORAGE_KEY) || "{}");
      for (const [productId, quantity] of Object.entries(saved)) {
        if (Number.isInteger(quantity) && quantity >= MIN_QUANTITY) {
          cart.#quantities.set(Number(productId), quantity);
        }
      }
    } catch {
      // corrupted storage: start with an empty cart
    }
    return cart;
  }

  get isEmpty() {
    return this.#quantities.size === 0;
  }

  /** [[productId, quantity], ...] in the order products were added. */
  entries() {
    return [...this.#quantities];
  }

  /** Adds one unit, without going over the available stock. */
  addOne(product) {
    if (product.stock < MIN_QUANTITY) return;
    const current = this.#quantities.get(product.id) ?? 0;
    this.#quantities.set(product.id, Math.min(current + 1, product.stock));
    this.#save();
  }

  /** A quantity below 1 removes the line; above the known stock it is capped. */
  setQuantity(productId, quantity, availableStock) {
    if (!Number.isInteger(quantity) || quantity < MIN_QUANTITY) {
      this.#quantities.delete(productId);
    } else {
      const cap = availableStock ?? Number.POSITIVE_INFINITY;
      this.#quantities.set(productId, Math.max(MIN_QUANTITY, Math.min(quantity, cap)));
    }
    this.#save();
  }

  remove(productId) {
    this.#quantities.delete(productId);
    this.#save();
  }

  clear() {
    this.#quantities.clear();
    this.#save();
  }

  /** Total in cents for the products whose price is known. */
  totalCents(productsById) {
    let total = 0;
    for (const [productId, quantity] of this.#quantities) {
      const product = productsById.get(productId);
      if (product) total += toCents(product.price) * quantity;
    }
    return total;
  }

  /** Request body lines for orders-api. */
  toOrderLines() {
    return this.entries().map(([productId, quantity]) => ({ productId, quantity }));
  }

  #save() {
    writeItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(this.#quantities)));
  }
}
