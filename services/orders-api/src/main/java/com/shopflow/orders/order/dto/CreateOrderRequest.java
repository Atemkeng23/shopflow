package com.shopflow.orders.order.dto;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

/**
 * The client only says what it wants. Prices come from catalog-api: a client must never
 * be able to choose the price it pays.
 */
public record CreateOrderRequest(
        @NotBlank String customerId,
        @NotEmpty List<@Valid @NotNull Line> lines) {

    public record Line(
            @NotNull @Positive Long productId,
            @NotNull @Min(1) Integer quantity) {
    }
}
