// Small DOM helpers. Text is always set with textContent, never innerHTML, so values
// coming from the API (product names...) are shown as text and never executed (XSS).

export const byId = (id) => document.getElementById(id);

/** element("li", { className: "order", text: "..." }, child1, child2) */
export function element(tag, { className, text, attributes = {} } = {}, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}
