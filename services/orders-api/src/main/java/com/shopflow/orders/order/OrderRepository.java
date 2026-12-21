package com.shopflow.orders.order;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderRepository extends JpaRepository<Order, Long> {

    /** Loads the lines in the same query to avoid one extra query per order (N+1 problem). */
    @EntityGraph(attributePaths = "lines")
    List<Order> findByCustomerIdOrderByCreatedAtDesc(String customerId);

    @EntityGraph(attributePaths = "lines")
    Optional<Order> findWithLinesById(Long id);
}
