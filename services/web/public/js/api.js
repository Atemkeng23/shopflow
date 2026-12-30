// HTTP access to the two services, through the nginx paths. The rest of the front only
// calls these functions and never builds URLs itself.

export const HttpStatus = Object.freeze({
  NETWORK_ERROR: 0,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE: 422,
  SERVICE_UNAVAILABLE: 503,
});

export class ApiError extends Error {
  constructor(status, detail) {
    super(detail || `Request failed (${status})`);
    this.status = status;
  }
}

async function request(path, { method = "GET", body } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: body
        ? { Accept: "application/json", "Content-Type": "application/json" }
        : { Accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(HttpStatus.NETWORK_ERROR, "The shop cannot be reached. Check your connection and retry.");
  }
  const payload = parseJson(await response.text());
  if (!response.ok) {
    throw new ApiError(response.status, typeof payload?.detail === "string" ? payload.detail : null);
  }
  return payload;
}

function parseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export const fetchProducts = () => request("/api/catalog/products");

export const fetchProduct = (productId) => request(`/api/catalog/products/${productId}`);

export const fetchOrders = (customerId) => request(`/api/orders?customerId=${encodeURIComponent(customerId)}`);

/** lines: [{ productId, quantity }]. Prices are decided by the server, never sent. */
export const placeOrder = (customerId, lines) =>
  request("/api/orders", { method: "POST", body: { customerId, lines } });
