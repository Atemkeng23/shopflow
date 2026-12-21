package com.shopflow.orders.catalog;

import java.math.BigDecimal;

import com.fasterxml.jackson.annotation.JsonProperty;

/** A reserved line, with the catalog price at the time of the reservation. */
public record ReservedItem(
        @JsonProperty("product_id") Long productId,
        int quantity,
        @JsonProperty("unit_price") BigDecimal unitPrice) {
}
