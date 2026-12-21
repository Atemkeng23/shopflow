package com.shopflow.orders.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.shopflow.orders.catalog.CatalogClient;
import com.shopflow.orders.catalog.CatalogClient.ReservationItem;
import com.shopflow.orders.catalog.CatalogClient.ReservedItem;
import com.shopflow.orders.catalog.CatalogUnavailableException;
import com.shopflow.orders.catalog.InsufficientStockException;
import com.shopflow.orders.catalog.UnknownProductException;
import com.shopflow.orders.order.dto.CreateOrderRequest;
import com.shopflow.orders.order.dto.OrderResponse;

@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    @Mock
    OrderRepository repository;

    @Mock
    CatalogClient catalog;

    @InjectMocks
    OrderService service;

    private static CreateOrderRequest request() {
        return new CreateOrderRequest("alice", List.of(
                new CreateOrderRequest.Line(1L, 2),
                new CreateOrderRequest.Line(2L, 1)));
    }

    @Test
    void createReservesStockThenSavesOrderWithCatalogPrices() {
        when(catalog.reserve(any())).thenReturn(List.of(
                new ReservedItem(1L, 2, new BigDecimal("12.50")),
                new ReservedItem(2L, 1, new BigDecimal("20.00"))));
        when(repository.save(any(Order.class))).thenAnswer(call -> call.getArgument(0));

        OrderResponse response = service.create(request());

        assertThat(response.customerId()).isEqualTo("alice");
        assertThat(response.total()).isEqualByComparingTo("45.00");
        assertThat(response.lines()).extracting(OrderResponse.LineResponse::unitPrice)
                .usingComparatorForType(BigDecimal::compareTo, BigDecimal.class)
                .containsExactly(new BigDecimal("12.50"), new BigDecimal("20.00"));
    }

    @Test
    void createSendsProductsAndQuantitiesToCatalog() {
        when(catalog.reserve(any())).thenReturn(List.of(new ReservedItem(1L, 2, BigDecimal.ONE)));
        when(repository.save(any(Order.class))).thenAnswer(call -> call.getArgument(0));
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<ReservationItem>> captor = ArgumentCaptor.forClass(List.class);

        service.create(request());

        verify(catalog).reserve(captor.capture());
        assertThat(captor.getValue()).containsExactly(
                new ReservationItem(1L, 2), new ReservationItem(2L, 1));
    }

    @Test
    void noOrderIsSavedWhenStockIsInsufficient() {
        when(catalog.reserve(any())).thenThrow(new InsufficientStockException("no stock"));

        assertThatThrownBy(() -> service.create(request()))
                .isInstanceOf(InsufficientStockException.class);
        verify(repository, never()).save(any());
    }

    @Test
    void noOrderIsSavedWhenProductIsUnknown() {
        when(catalog.reserve(any())).thenThrow(new UnknownProductException("Product 9 not found"));

        assertThatThrownBy(() -> service.create(request()))
                .isInstanceOf(UnknownProductException.class);
        verify(repository, never()).save(any());
    }

    @Test
    void noOrderIsSavedWhenCatalogIsUnavailable() {
        when(catalog.reserve(any()))
                .thenThrow(new CatalogUnavailableException("down", new RuntimeException()));

        assertThatThrownBy(() -> service.create(request()))
                .isInstanceOf(CatalogUnavailableException.class);
        verify(repository, never()).save(any());
    }
}
