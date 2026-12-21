import { byId } from "../dom.js";
import { formatAmount } from "../money.js";
import { stockLabel } from "./products-view.js";

/** The product details dialog. onAdd(product) is called by its "Add to cart" button. */
export class ProductDialog {
  #dialog = byId("product-dialog");
  #product = null;

  constructor({ onAdd }) {
    byId("dialog-close").addEventListener("click", () => this.#dialog.close());
    byId("dialog-add").addEventListener("click", () => {
      if (this.#product) onAdd(this.#product);
      this.#dialog.close();
    });
  }

  show(product) {
    this.#product = product;
    byId("dialog-name").textContent = product.name;
    byId("dialog-description").textContent = product.description || "No description.";
    byId("dialog-price").textContent = formatAmount(product.price);
    byId("dialog-stock").textContent = stockLabel(product.stock);
    byId("dialog-add").disabled = product.stock <= 0;
    this.#dialog.showModal();
  }
}
