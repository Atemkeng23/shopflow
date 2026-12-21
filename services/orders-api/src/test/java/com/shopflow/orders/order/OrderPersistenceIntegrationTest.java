package com.shopflow.orders.order;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.shopflow.orders.TestcontainersConfiguration;
import com.shopflow.orders.catalog.CatalogClient;
import com.shopflow.orders.catalog.CatalogClient.ReservedItem;

/**
 * Full application against a real PostgreSQL (Testcontainers). Only catalog-api is replaced,
 * so this checks the JPA mapping, the cascade to order lines and the repository queries.
 */
@SpringBootTest(properties = "catalog.internal-key=test-key")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class OrderPersistenceIntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    OrderRepository repository;

    @MockitoBean
    CatalogClient catalog;

    @BeforeEach
    void cleanDatabase() {
        repository.deleteAll();
    }

    private String placeOrder(String customerId, long productId, int quantity, String price) throws Exception {
        when(catalog.reserve(any())).thenReturn(
                List.of(new ReservedItem(productId, quantity, new BigDecimal(price))));
        return mvc.perform(post("/orders").contentType(MediaType.APPLICATION_JSON).content(
                        "{\"customerId\": \"%s\", \"lines\": [{\"productId\": %d, \"quantity\": %d}]}"
                                .formatted(customerId, productId, quantity)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getHeader("Location");
    }

    @Test
    void savedOrderCanBeReadBackWithItsLines() throws Exception {
        String location = placeOrder("alice", 1, 3, "12.50");

        mvc.perform(get(location))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customerId").value("alice"))
                .andExpect(jsonPath("$.status").value("CREATED"))
                .andExpect(jsonPath("$.total").value(37.50))
                .andExpect(jsonPath("$.lines.length()").value(1))
                .andExpect(jsonPath("$.lines[0].productId").value(1))
                .andExpect(jsonPath("$.lines[0].quantity").value(3))
                .andExpect(jsonPath("$.lines[0].unitPrice").value(12.50));
    }

    @Test
    void customerSeesOnlyTheirOrdersNewestFirst() throws Exception {
        placeOrder("alice", 1, 1, "10.00");
        placeOrder("bob", 2, 1, "99.00");
        placeOrder("alice", 3, 2, "5.00");

        mvc.perform(get("/orders").param("customerId", "alice"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].lines[0].productId").value(3))
                .andExpect(jsonPath("$[1].lines[0].productId").value(1))
                .andExpect(jsonPath("$[*].customerId").value(org.hamcrest.Matchers.everyItem(
                        org.hamcrest.Matchers.is("alice"))));
    }

    @Test
    void customerWithoutOrdersGetsAnEmptyList() throws Exception {
        mvc.perform(get("/orders").param("customerId", "nobody"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }
}
