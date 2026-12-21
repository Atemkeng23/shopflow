import { byId } from "../dom.js";
import { formatAmount } from "../money.js";

const LOW_STOCK_THRESHOLD = 5;

export function stockLabel(stock) {
  if (stock <= 0) return "Out of stock";
  if (stock <= LOW_STOCK_THRESHOLD) return `${stock} left`;
  return "In stock";
}

export function showProductsMessage(text) {
  byId("products-message").textContent = text;
}

/** Renders the catalog grid. Handlers: onAdd(product), onOpen(productId). */
export function renderProducts(products, { onAdd, onOpen }) {
  const template = byId("product-template");
  byId("products").replaceChildren(...products.map((product) => productCard(template, product, { onAdd, onOpen })));
}

function productCard(template, product, { onAdd, onOpen }) {
  const card = template.content.firstElementChild.cloneNode(true);
  card.dataset.productId = product.id;

  const name = card.querySelector(".product-name");
  name.textContent = product.name;
  name.addEventListener("click", () => onOpen(product.id));

  card.querySelector(".product-description").textContent = product.description || "";
  card.querySelector(".price").textContent = formatAmount(product.price);

  const stock = card.querySelector(".stock");
  stock.textContent = stockLabel(product.stock);
  stock.classList.toggle("out", product.stock <= 0);

  const add = card.querySelector(".add");
  add.disabled = product.stock <= 0;
  add.setAttribute("aria-label", `Add ${product.name} to cart`);
  add.addEventListener("click", () => onAdd(product));

  return card;
}
