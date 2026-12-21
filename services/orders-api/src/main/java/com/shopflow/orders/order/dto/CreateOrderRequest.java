package com.shopflow.orders.order.dto;

import java.math.BigDecimal;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record CreateOrderRequest(
        @NotBlank String customerId,
        @NotEmpty List<@Valid @NotNull Line> lines) {

    /**
     * For now the client sends the unit price. In task 3.2 it will come from catalog-api,
     * together with the stock check, and this field will be removed.
     */
    public record Line(
            @NotNull @Positive Long productId,
            @NotNull @Min(1) Integer quantity,
            @NotNull @DecimalMin(value = "0.00", inclusive = false) @Digits(integer = 8, fraction = 2)
            BigDecimal unitPrice) {
    }
}
