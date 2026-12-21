package com.shopflow.orders.order;

import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.shopflow.orders.order.dto.CreateOrderRequest;
import com.shopflow.orders.order.dto.OrderResponse;

@Service
public class OrderService {

    private final OrderRepository orders;

    public OrderService(OrderRepository orders) {
        this.orders = orders;
    }

    @Transactional
    public OrderResponse create(CreateOrderRequest request) {
        Order order = new Order(request.customerId());
        request.lines().forEach(line -> order.addLine(line.productId(), line.quantity(), line.unitPrice()));
        return OrderResponse.from(orders.save(order));
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> listForCustomer(String customerId) {
        return orders.findByCustomerIdOrderByCreatedAtDesc(customerId).stream()
                .map(OrderResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<OrderResponse> find(Long id) {
        return orders.findWithLinesById(id).map(OrderResponse::from);
    }
}
