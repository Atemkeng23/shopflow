package com.shopflow.orders.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

class OrderTest {

    @Test
    void newOrderStartsEmptyWithCreatedStatus() {
        Order order = new Order("alice");

        assertThat(order.getStatus()).isEqualTo(OrderStatus.CREATED);
        assertThat(order.getTotal()).isEqualByComparingTo("0");
        assertThat(order.getLines()).isEmpty();
        assertThat(order.getCreatedAt()).isNotNull();
    }

    @Test
    void totalIsTheSumOfLineTotals() {
        Order order = new Order("alice");

        order.addLine(1L, 2, new BigDecimal("12.50"));
        order.addLine(2L, 3, new BigDecimal("0.10"));

        assertThat(order.getLines()).hasSize(2);
        assertThat(order.getTotal()).isEqualByComparingTo("25.30");
    }

    @Test
    void moneyIsExactWithBigDecimal() {
        // With double, 0.1 + 0.2 = 0.30000000000000004. Prices must stay exact.
        Order order = new Order("alice");

        order.addLine(1L, 1, new BigDecimal("0.10"));
        order.addLine(2L, 1, new BigDecimal("0.20"));

        assertThat(order.getTotal()).isEqualByComparingTo("0.30");
    }

    @Test
    void linesCannotBeChangedFromOutside() {
        Order order = new Order("alice");
        order.addLine(1L, 1, new BigDecimal("5.00"));

        assertThatThrownBy(() -> order.getLines().clear())
                .isInstanceOf(UnsupportedOperationException.class);
    }
}
