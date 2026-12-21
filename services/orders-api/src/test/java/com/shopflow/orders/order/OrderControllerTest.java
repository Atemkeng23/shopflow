package com.shopflow.orders.order;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.shopflow.orders.catalog.CatalogUnavailableException;
import com.shopflow.orders.catalog.InsufficientStockException;
import com.shopflow.orders.catalog.UnknownProductException;
import com.shopflow.orders.order.dto.OrderResponse;

/**
 * Web layer only: the controller, validation and the exception handler.
 * The service is mocked, so no database and no catalog-api are needed.
 */
@WebMvcTest(OrderController.class)
class OrderControllerTest {

    private static final String VALID_ORDER =
            """
            {"customerId": "alice", "lines": [{"productId": 1, "quantity": 2}]}
            """;

    @Autowired
    MockMvc mvc;

    @MockitoBean
    OrderService service;

    private static OrderResponse sampleOrder(long id) {
        return new OrderResponse(id, "alice", Instant.parse("2026-12-21T10:00:00Z"), OrderStatus.CREATED,
                new BigDecimal("25.00"),
                List.of(new OrderResponse.LineResponse(1L, 2, new BigDecimal("12.50"))));
    }

    @Test
    void createReturns201WithLocationAndBody() throws Exception {
        when(service.create(any())).thenReturn(sampleOrder(7));

        mvc.perform(post("/orders").contentType(MediaType.APPLICATION_JSON).content(VALID_ORDER))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/orders/7"))
                .andExpect(jsonPath("$.id").value(7))
                .andExpect(jsonPath("$.total").value(25.00))
                .andExpect(jsonPath("$.lines[0].unitPrice").value(12.50));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"customerId\": \"\", \"lines\": [{\"productId\": 1, \"quantity\": 1}]}",
            "{\"customerId\": \"alice\", \"lines\": []}",
            "{\"customerId\": \"alice\", \"lines\": [{\"productId\": 1, \"quantity\": 0}]}",
            "{\"customerId\": \"alice\", \"lines\": [{\"productId\": -1, \"quantity\": 1}]}",
            "{\"customerId\": \"alice\", \"lines\": [{\"quantity\": 1}]}",
            "{\"customerId\": \"alice\", \"lines\": [null]}",
            "not json"
    })
    void invalidOrderReturns400AndNeverReachesService(String body) throws Exception {
        mvc.perform(post("/orders").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    @Test
    void insufficientStockReturns409ProblemDetail() throws Exception {
        when(service.create(any())).thenThrow(
                new InsufficientStockException("Insufficient stock for product 1: 0 available, 2 requested"));

        mvc.perform(post("/orders").contentType(MediaType.APPLICATION_JSON).content(VALID_ORDER))
                .andExpect(status().isConflict())
                .andExpect(header().string("Content-Type", "application/problem+json"))
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.detail").value("Insufficient stock for product 1: 0 available, 2 requested"));
    }

    @Test
    void unknownProductReturns422() throws Exception {
        when(service.create(any())).thenThrow(new UnknownProductException("Product 1 not found"));

        mvc.perform(post("/orders").contentType(MediaType.APPLICATION_JSON).content(VALID_ORDER))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("Product 1 not found"));
    }

    @Test
    void catalogUnavailableReturns503WithoutLeakingInternals() throws Exception {
        when(service.create(any())).thenThrow(
                new CatalogUnavailableException("Catalog service unavailable",
                        new RuntimeException("Connection refused: localhost:8000")));

        mvc.perform(post("/orders").contentType(MediaType.APPLICATION_JSON).content(VALID_ORDER))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.detail").value(
                        "Orders cannot be placed right now because stock cannot be checked. Please retry later."));
    }

    @Test
    void listReturnsCustomerOrders() throws Exception {
        when(service.listForCustomer("alice")).thenReturn(List.of(sampleOrder(2), sampleOrder(1)));

        mvc.perform(get("/orders").param("customerId", "alice"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(2));
    }

    @Test
    void listWithoutCustomerIdReturns400() throws Exception {
        mvc.perform(get("/orders")).andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    @Test
    void getUnknownOrderReturns404() throws Exception {
        when(service.find(99L)).thenReturn(Optional.empty());

        mvc.perform(get("/orders/99"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Order not found"));
    }
}
