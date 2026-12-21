package com.shopflow.orders.order.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.shopflow.orders.order.Order;
import com.shopflow.orders.order.OrderLine;
import com.shopflow.orders.order.OrderStatus;

/** What the API returns. Entities are never exposed directly. */
public record OrderResponse(
        Long id,
        String customerId,
        Instant createdAt,
        OrderStatus status,
        BigDecimal total,
        List<LineResponse> lines) {

    public record LineResponse(Long productId, int quantity, BigDecimal unitPrice) {

        static LineResponse from(OrderLine line) {
            return new LineResponse(line.getProductId(), line.getQuantity(), line.getUnitPrice());
        }
    }

    public static OrderResponse from(Order order) {
        return new OrderResponse(
                order.getId(),
                order.getCustomerId(),
                order.getCreatedAt(),
                order.getStatus(),
                order.getTotal(),
                order.getLines().stream().map(LineResponse::from).toList());
    }
}
