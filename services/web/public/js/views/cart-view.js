import { byId, element } from "../dom.js";
import { formatCents, toCents } from "../money.js";

export const MessageKind = Object.freeze({ NONE: "", OK: "ok", ERROR: "error" });

/** Renders the cart panel. Handlers: onQuantityChange(productId, quantity), onRemove(productId). */
export function renderCart(cart, productsById, { onQuantityChange, onRemove }) {
  const lines = cart
    .entries()
    .map(([productId, quantity]) =>
      cartLine(productId, quantity, productsById.get(productId), { onQuantityChange, onRemove }),
    );
  byId("cart-lines").replaceChildren(...lines);
  byId("cart-total").textContent = formatCents(cart.totalCents(productsById));
  byId("cart-empty").hidden = !cart.isEmpty;
  byId("place-order").disabled = cart.isEmpty;
}

function cartLine(productId, quantity, product, { onQuantityChange, onRemove }) {
  const label = product ? product.name : `Product #${productId} (unavailable)`;

  const quantityInput = element("input", {
    attributes: { type: "number", min: "1", "aria-label": `Quantity of ${label}` },
  });
  quantityInput.value = String(quantity);
  quantityInput.addEventListener("change", () => onQuantityChange(productId, Number(quantityInput.value)));

  const lineTotal = element("span", { text: product ? formatCents(toCents(product.price) * quantity) : "" });

  const removeButton = element("button", {
    text: "Remove",
    attributes: { type: "button", "aria-label": `Remove ${label}` },
  });
  removeButton.addEventListener("click", () => onRemove(productId));

  const line = element(
    "li",
    {},
    element("span", { className: "cart-name", text: label }),
    quantityInput,
    lineTotal,
    removeButton,
  );
  line.dataset.productId = productId;
  return line;
}

export function showOrderMessage(text, kind) {
  const message = byId("order-message");
  message.textContent = text;
  message.className = kind;
}

export function setPlaceOrderBusy(busy) {
  byId("place-order").disabled = busy;
}
