package com.shopflow.orders.catalog;

import com.fasterxml.jackson.annotation.JsonProperty;

/** One product and quantity to reserve. Serialised in catalog-api's snake_case. */
public record ReservationItem(@JsonProperty("product_id") Long productId, int quantity) {
}
