"use strict";

// ShopFlow front: plain JavaScript, no framework, no build step.
// Every value coming from the API is written with textContent, never innerHTML,
// so a product name like "<script>" is displayed as text, not executed (XSS).

const CART_KEY = "shopflow.cart";
const CUSTOMER_KEY = "shopflow.customer";

const state = {
  products: new Map(), // id -> product
  cart: new Map(),     // productId -> quantity
  dialogProductId: null,
};

const $ = (id) => document.getElementById(id);

// ---------- Money: work in integer cents, never in floating point ----------

function toCents(value) {
  const [units, fraction = ""] = String(value).split(".");
  const sign = units.startsWith("-") ? -1 : 1;
  return sign * (Math.abs(parseInt(units, 10)) * 100 + parseInt((fraction + "00").slice(0, 2), 10));
}

const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });
const formatCents = (cents) => euro.format(cents / 100);

// ---------- Storage (can be unavailable: private mode, blocked cookies) ----------

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // the page keeps working, the cart just won't survive a reload
  }
}

function loadCart() {
  try {
    const saved = JSON.parse(readStorage(CART_KEY) || "{}");
    for (const [id, qty] of Object.entries(saved)) {
      if (Number.isInteger(qty) && qty > 0) state.cart.set(Number(id), qty);
    }
  } catch {
    state.cart.clear();
  }
}

function saveCart() {
  writeStorage(CART_KEY, JSON.stringify(Object.fromEntries(state.cart)));
}

// ---------- API ----------

class ApiError extends Error {
  constructor(status, detail) {
    super(detail || `Request failed (${status})`);
    this.status = status;
  }
}

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}) },
    });
  } catch {
    throw new ApiError(0, "The shop cannot be reached. Check your connection and retry.");
  }
  const text = await response.text();
  const body = text ? safeJson(text) : null;
  if (!response.ok) {
    const detail = body && typeof body.detail === "string" ? body.detail : null;
    throw new ApiError(response.status, detail);
  }
  return body;
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// ---------- Customer ----------

function customerId() {
  return $("customer").value.trim();
}

// ---------- Products (US-1, US-2) ----------

function stockLabel(stock) {
  if (stock <= 0) return "Out of stock";
  if (stock <= 5) return `${stock} left`;
  return "In stock";
}

async function loadProducts() {
  const message = $("products-message");
  try {
    const products = await api("/api/catalog/products");
    state.products = new Map(products.map((p) => [p.id, p]));
    message.textContent = products.length === 0 ? "No products yet." : "";
  } catch (error) {
    message.textContent = `Products could not be loaded: ${error.message}`;
  }
  renderProducts();
  renderCart();
}

function renderProducts() {
  const list = $("products");
  const template = $("product-template");
  list.replaceChildren();
  for (const product of state.products.values()) {
    const item = template.content.firstElementChild.cloneNode(true);
    item.dataset.productId = product.id;
    const name = item.querySelector(".product-name");
    name.textContent = product.name;
    name.addEventListener("click", () => openProduct(product.id));
    item.querySelector(".product-description").textContent = product.description || "";
    item.querySelector(".price").textContent = formatCents(toCents(product.price));
    const stock = item.querySelector(".stock");
    stock.textContent = stockLabel(product.stock);
    stock.classList.toggle("out", product.stock <= 0);
    const add = item.querySelector(".add");
    add.disabled = product.stock <= 0;
    add.setAttribute("aria-label", `Add ${product.name} to cart`);
    add.addEventListener("click", () => addToCart(product.id));
    list.append(item);
  }
}

async function openProduct(id) {
  const dialog = $("product-dialog");
  try {
    const product = await api(`/api/catalog/products/${id}`);
    state.products.set(product.id, product);
    state.dialogProductId = product.id;
    $("dialog-name").textContent = product.name;
    $("dialog-description").textContent = product.description || "No description.";
    $("dialog-price").textContent = formatCents(toCents(product.price));
    $("dialog-stock").textContent = stockLabel(product.stock);
    $("dialog-add").disabled = product.stock <= 0;
    dialog.showModal();
  } catch (error) {
    $("products-message").textContent =
      error.status === 404 ? "This product no longer exists." : `Product could not be loaded: ${error.message}`;
  }
}

// ---------- Cart (US-3) ----------

function addToCart(productId) {
  const product = state.products.get(productId);
  if (!product || product.stock <= 0) return;
  const current = state.cart.get(productId) || 0;
  state.cart.set(productId, Math.min(current + 1, product.stock));
  saveCart();
  renderCart();
  setOrderMessage("", "");
}

function setQuantity(productId, quantity) {
  if (!Number.isInteger(quantity) || quantity < 1) {
    state.cart.delete(productId);
  } else {
    const product = state.products.get(productId);
    state.cart.set(productId, product ? Math.min(quantity, Math.max(product.stock, 1)) : quantity);
  }
  saveCart();
  renderCart();
}

function renderCart() {
  const list = $("cart-lines");
  list.replaceChildren();
  let totalCents = 0;
  for (const [productId, quantity] of state.cart) {
    const product = state.products.get(productId);
    const li = document.createElement("li");
    li.dataset.productId = productId;

    const name = document.createElement("span");
    name.className = "cart-name";
    name.textContent = product ? product.name : `Product #${productId} (unavailable)`;

    const qty = document.createElement("input");
    qty.type = "number";
    qty.min = "1";
    qty.value = String(quantity);
    qty.setAttribute("aria-label", `Quantity of ${name.textContent}`);
    qty.addEventListener("change", () => setQuantity(productId, Number(qty.value)));

    const lineTotal = document.createElement("span");
    if (product) {
      const cents = toCents(product.price) * quantity;
      totalCents += cents;
      lineTotal.textContent = formatCents(cents);
    }

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove ${name.textContent}`);
    remove.addEventListener("click", () => setQuantity(productId, 0));

    li.append(name, qty, lineTotal, remove);
    list.append(li);
  }
  $("cart-total").textContent = formatCents(totalCents);
  $("cart-empty").hidden = state.cart.size > 0;
  $("place-order").disabled = state.cart.size === 0;
}

// ---------- Orders (US-4, US-5) ----------

function setOrderMessage(text, kind) {
  const message = $("order-message");
  message.textContent = text;
  message.className = kind;
}

async function placeOrder() {
  const customer = customerId();
  if (!customer) {
    setOrderMessage("Enter your name before placing an order.", "error");
    $("customer").focus();
    return;
  }
  const button = $("place-order");
  button.disabled = true;
  try {
    const order = await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        customerId: customer,
        lines: [...state.cart].map(([productId, quantity]) => ({ productId, quantity })),
      }),
    });
    state.cart.clear();
    saveCart();
    setOrderMessage(`Order #${order.id} confirmed. Total ${formatCents(toCents(order.total))}.`, "ok");
  } catch (error) {
    setOrderMessage(orderErrorMessage(error), "error");
  } finally {
    await Promise.all([loadProducts(), loadOrders()]);
  }
}

function orderErrorMessage(error) {
  switch (error.status) {
    case 409:
      return `Not enough stock: ${error.message}. Adjust your cart and retry.`;
    case 422:
      return `${error.message}. Remove it from your cart and retry.`;
    case 503:
      return "Orders are temporarily unavailable. Your cart is kept, please retry in a moment.";
    default:
      return `The order failed: ${error.message}`;
  }
}

async function loadOrders() {
  const list = $("orders");
  const message = $("orders-message");
  list.replaceChildren();
  const customer = customerId();
  if (!customer) {
    message.textContent = "Enter your name to see your orders.";
    return;
  }
  try {
    const orders = await api(`/api/orders?customerId=${encodeURIComponent(customer)}`);
    message.textContent = orders.length === 0 ? "No orders yet." : "";
    for (const order of orders) list.append(renderOrder(order));
  } catch (error) {
    message.textContent = `Orders could not be loaded: ${error.message}`;
  }
}

function renderOrder(order) {
  const li = document.createElement("li");
  li.className = "order";
  li.dataset.orderId = order.id;
  const title = document.createElement("strong");
  const date = new Date(order.createdAt).toLocaleString();
  title.textContent = `Order #${order.id} · ${date} · ${formatCents(toCents(order.total))} · ${order.status}`;
  const lines = document.createElement("ul");
  for (const line of order.lines) {
    const item = document.createElement("li");
    const product = state.products.get(line.productId);
    const label = product ? product.name : `Product #${line.productId}`;
    item.textContent = `${line.quantity} × ${label} at ${formatCents(toCents(line.unitPrice))}`;
    lines.append(item);
  }
  li.append(title, lines);
  return li;
}

// ---------- Start ----------

function init() {
  loadCart();
  const customer = $("customer");
  customer.value = readStorage(CUSTOMER_KEY) || "";
  customer.addEventListener("change", () => {
    writeStorage(CUSTOMER_KEY, customerId());
    loadOrders();
  });
  $("customer-form").addEventListener("submit", (event) => {
    event.preventDefault();
    customer.dispatchEvent(new Event("change"));
  });
  $("place-order").addEventListener("click", placeOrder);
  $("dialog-close").addEventListener("click", () => $("product-dialog").close());
  $("dialog-add").addEventListener("click", () => {
    if (state.dialogProductId !== null) addToCart(state.dialogProductId);
    $("product-dialog").close();
  });
  renderCart();
  loadProducts().then(loadOrders);
}

init();
