package com.shopflow.orders.order;

import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.shopflow.orders.catalog.CatalogClient;
import com.shopflow.orders.catalog.CatalogClient.ReservationItem;
import com.shopflow.orders.catalog.CatalogClient.ReservedItem;
import com.shopflow.orders.order.dto.CreateOrderRequest;
import com.shopflow.orders.order.dto.OrderResponse;

@Service
public class OrderService {

    private final OrderRepository orders;
    private final CatalogClient catalog;

    public OrderService(OrderRepository orders, CatalogClient catalog) {
        this.orders = orders;
        this.catalog = catalog;
    }

    /**
     * Reserves stock in catalog-api first, then saves the order with the catalog prices.
     * No order is saved if the reservation fails (unknown product, not enough stock,
     * catalog down). Deliberately not @Transactional: we do not hold a database
     * connection open while waiting for a remote HTTP call; save() runs its own transaction.
     */
    public OrderResponse create(CreateOrderRequest request) {
        List<ReservationItem> items = request.lines().stream()
                .map(line -> new ReservationItem(line.productId(), line.quantity()))
                .toList();
        List<ReservedItem> reserved = catalog.reserve(items);

        Order order = new Order(request.customerId());
        reserved.forEach(item -> order.addLine(item.productId(), item.quantity(), item.unitPrice()));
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
