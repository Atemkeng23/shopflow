import { APIRequestContext, expect } from "@playwright/test";

/**
 * Test data goes through the APIs, never through the UI: faster, and a UI bug in
 * one screen cannot break the setup of an unrelated test.
 */

const CATALOG_URL = process.env.E2E_CATALOG_URL ?? "http://127.0.0.1:8000";
const ORDERS_URL = process.env.E2E_ORDERS_URL ?? "http://127.0.0.1:8080";
const ADMIN_KEY = process.env.E2E_ADMIN_KEY ?? "";

export type Product = { id: number; name: string; price: string; stock: number; description?: string };
export type NewProduct = { name: string; price: string; stock: number; description?: string };

/** A unique suffix so tests never depend on data left by other runs or other tests. */
export function unique(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
}

export class ShopApi {
  constructor(private readonly request: APIRequestContext) {}

  async createProduct(data: NewProduct): Promise<Product> {
    expect(ADMIN_KEY, "set E2E_ADMIN_KEY to the catalog-api ADMIN_API_KEY").not.toBe("");
    const response = await this.request.post(`${CATALOG_URL}/products`, {
      headers: { "X-Admin-Key": ADMIN_KEY },
      data,
    });
    expect(response.status(), await response.text()).toBe(201);
    return response.json();
  }

  async getProduct(id: number): Promise<Product> {
    const response = await this.request.get(`${CATALOG_URL}/products/${id}`);
    expect(response.ok()).toBeTruthy();
    return response.json();
  }

  /** Places an order directly on orders-api, as another shopper would. */
  async placeOrder(customerId: string, productId: number, quantity: number): Promise<void> {
    const response = await this.request.post(`${ORDERS_URL}/orders`, {
      data: { customerId, lines: [{ productId, quantity }] },
    });
    expect(response.status(), await response.text()).toBe(201);
  }
}
