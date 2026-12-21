import { APIRequestContext, expect, Page } from "@playwright/test";

const CATALOG_URL = process.env.E2E_CATALOG_URL ?? "http://127.0.0.1:8000";
const ORDERS_URL = process.env.E2E_ORDERS_URL ?? "http://127.0.0.1:8080";
const ADMIN_KEY = process.env.E2E_ADMIN_KEY ?? "";

export type Product = { id: number; name: string; price: string; stock: number };

/** A unique suffix so tests never depend on data left by other runs or other tests. */
export function unique(prefix: string): string {
  return `${prefix} ${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
}

/** Test data is created through the catalog API (admin key), not through the UI. */
export async function createProduct(
  request: APIRequestContext,
  data: { name: string; price: string; stock: number; description?: string },
): Promise<Product> {
  expect(ADMIN_KEY, "set E2E_ADMIN_KEY to the catalog-api ADMIN_API_KEY").not.toBe("");
  const response = await request.post(`${CATALOG_URL}/products`, {
    headers: { "X-Admin-Key": ADMIN_KEY },
    data,
  });
  expect(response.status()).toBe(201);
  return response.json();
}

export async function getProduct(request: APIRequestContext, id: number): Promise<Product> {
  const response = await request.get(`${CATALOG_URL}/products/${id}`);
  expect(response.ok()).toBeTruthy();
  return response.json();
}

/** Places an order directly on orders-api, as another shopper would. */
export async function orderDirectly(
  request: APIRequestContext,
  customerId: string,
  productId: number,
  quantity: number,
): Promise<void> {
  const response = await request.post(`${ORDERS_URL}/orders`, {
    data: { customerId, lines: [{ productId, quantity }] },
  });
  expect(response.status()).toBe(201);
}

export async function openShopAs(page: Page, customer: string): Promise<void> {
  await page.goto("/");
  await page.getByLabel("Your name").fill(customer);
  await page.getByLabel("Your name").press("Enter");
}

export function productCard(page: Page, name: string) {
  return page.locator(".product").filter({ has: page.getByRole("button", { name, exact: true }) });
}
