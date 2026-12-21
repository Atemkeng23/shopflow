import { byId, element } from "../dom.js";
import { formatAmount } from "../money.js";

export function showOrdersMessage(text) {
  byId("orders-message").textContent = text;
}

/** Orders arrive newest first from orders-api. */
export function renderOrders(orders, productsById) {
  byId("orders").replaceChildren(...orders.map((order) => orderItem(order, productsById)));
}

function orderItem(order, productsById) {
  const date = new Date(order.createdAt).toLocaleString();
  const title = element("strong", {
    text: `Order #${order.id} · ${date} · ${formatAmount(order.total)} · ${order.status}`,
  });
  const lines = element("ul", {}, ...order.lines.map((line) => orderLine(line, productsById)));
  const item = element("li", { className: "order" }, title, lines);
  item.dataset.orderId = order.id;
  return item;
}

function orderLine(line, productsById) {
  const name = productsById.get(line.productId)?.name ?? `Product #${line.productId}`;
  return element("li", { text: `${line.quantity} × ${name} at ${formatAmount(line.unitPrice)}` });
}
