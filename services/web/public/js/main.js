// Entry point: holds the page state and connects the API, the cart model and the views.
// Views only render; this file decides what happens when the user acts.

import * as api from "./api.js";
import { HttpStatus } from "./api.js";
import { Cart } from "./cart.js";
import { byId } from "./dom.js";
import { formatAmount } from "./money.js";
import { readItem, writeItem } from "./storage.js";
import { MessageKind, renderCart, setPlaceOrderBusy, showOrderMessage } from "./views/cart-view.js";
import { renderOrders, showOrdersMessage } from "./views/orders-view.js";
import { ProductDialog } from "./views/product-dialog.js";
import { renderProducts, showProductsMessage } from "./views/products-view.js";

const CUSTOMER_STORAGE_KEY = "shopflow.customer";

const state = {
  productsById: new Map(),
  cart: Cart.load(),
};

const customerInput = byId("customer");
const currentCustomer = () => customerInput.value.trim();

const productDialog = new ProductDialog({ onAdd: addToCart });

// ---------- Actions ----------

function addToCart(product) {
  state.cart.addOne(product);
  showOrderMessage("", MessageKind.NONE);
  refreshCart();
}

function changeQuantity(productId, quantity) {
  state.cart.setQuantity(productId, quantity, state.productsById.get(productId)?.stock);
  refreshCart();
}

function removeLine(productId) {
  state.cart.remove(productId);
  refreshCart();
}

async function openProduct(productId) {
  try {
    const product = await api.fetchProduct(productId);
    state.productsById.set(product.id, product);
    productDialog.show(product);
  } catch (error) {
    showProductsMessage(
      error.status === HttpStatus.NOT_FOUND
        ? "This product no longer exists."
        : `Product could not be loaded: ${error.message}`,
    );
  }
}

async function submitOrder() {
  const customer = currentCustomer();
  if (!customer) {
    showOrderMessage("Enter your name before placing an order.", MessageKind.ERROR);
    customerInput.focus();
    return;
  }
  setPlaceOrderBusy(true);
  try {
    const order = await api.placeOrder(customer, state.cart.toOrderLines());
    state.cart.clear();
    showOrderMessage(`Order #${order.id} confirmed. Total ${formatAmount(order.total)}.`, MessageKind.OK);
  } catch (error) {
    showOrderMessage(orderFailureMessage(error), MessageKind.ERROR);
  } finally {
    await refreshProducts();
    await refreshOrders();
  }
}

function orderFailureMessage(error) {
  switch (error.status) {
    case HttpStatus.CONFLICT:
      return `Not enough stock: ${error.message}. Adjust your cart and retry.`;
    case HttpStatus.UNPROCESSABLE:
      return `${error.message}. Remove it from your cart and retry.`;
    case HttpStatus.SERVICE_UNAVAILABLE:
      return "Orders are temporarily unavailable. Your cart is kept, please retry in a moment.";
    default:
      return `The order failed: ${error.message}`;
  }
}

function changeCustomer() {
  writeItem(CUSTOMER_STORAGE_KEY, currentCustomer());
  refreshOrders();
}

// ---------- Rendering ----------

function refreshCart() {
  renderCart(state.cart, state.productsById, { onQuantityChange: changeQuantity, onRemove: removeLine });
}

async function refreshProducts() {
  try {
    const products = await api.fetchProducts();
    state.productsById = new Map(products.map((product) => [product.id, product]));
    showProductsMessage(products.length === 0 ? "No products yet." : "");
  } catch (error) {
    showProductsMessage(`Products could not be loaded: ${error.message}`);
  }
  renderProducts([...state.productsById.values()], { onAdd: addToCart, onOpen: openProduct });
  refreshCart();
}

async function refreshOrders() {
  renderOrders([], state.productsById);
  const customer = currentCustomer();
  if (!customer) {
    showOrdersMessage("Enter your name to see your orders.");
    return;
  }
  try {
    const orders = await api.fetchOrders(customer);
    showOrdersMessage(orders.length === 0 ? "No orders yet." : "");
    renderOrders(orders, state.productsById);
  } catch (error) {
    showOrdersMessage(`Orders could not be loaded: ${error.message}`);
  }
}

// ---------- Start ----------

function start() {
  customerInput.value = readItem(CUSTOMER_STORAGE_KEY) || "";
  customerInput.addEventListener("change", changeCustomer);
  byId("customer-form").addEventListener("submit", (event) => {
    event.preventDefault();
    changeCustomer();
  });
  byId("place-order").addEventListener("click", submitOrder);
  refreshCart();
  refreshProducts().then(refreshOrders);
}

start();
