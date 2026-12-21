package com.shopflow.orders.catalog;

import java.math.BigDecimal;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Calls catalog-api to check and reserve stock. Translates HTTP failures into domain exceptions. */
@Component
public class CatalogClient {

    private static final Logger log = LoggerFactory.getLogger(CatalogClient.class);

    private final RestClient restClient;

    public CatalogClient(RestClient catalogRestClient) {
        this.restClient = catalogRestClient;
    }

    public record ReservationItem(@JsonProperty("product_id") Long productId, int quantity) {
    }

    public record ReservedItem(
            @JsonProperty("product_id") Long productId,
            int quantity,
            @JsonProperty("unit_price") BigDecimal unitPrice) {
    }

    record ReservationRequest(List<ReservationItem> items) {
    }

    record CatalogError(String detail) {
    }

    /**
     * Reserves stock for all items at once (all or nothing) and returns the catalog prices.
     *
     * @throws UnknownProductException    a product does not exist (catalog 404)
     * @throws InsufficientStockException not enough stock for a product (catalog 409)
     * @throws CatalogUnavailableException catalog-api is down, too slow, or failed
     */
    public List<ReservedItem> reserve(List<ReservationItem> items) {
        try {
            ReservedItem[] reserved = restClient.post()
                    .uri("/stock/reservations")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new ReservationRequest(items))
                    .retrieve()
                    .body(ReservedItem[].class);
            return reserved == null ? List.of() : List.of(reserved);
        } catch (HttpClientErrorException.NotFound e) {
            throw new UnknownProductException(detailOf(e));
        } catch (HttpClientErrorException.Conflict e) {
            throw new InsufficientStockException(detailOf(e));
        } catch (RestClientResponseException e) {
            // 401 (wrong internal key), 422, 5xx...: our fault or theirs, not the customer's.
            log.error("catalog-api returned {} on stock reservation: {}", e.getStatusCode(), e.getResponseBodyAsString());
            throw new CatalogUnavailableException("Catalog service error", e);
        } catch (RestClientException e) {
            // Connection refused, connect/read timeout, or an unreadable response.
            // Must be caught as RestClientException, not only ResourceAccessException:
            // a read timeout while extracting the body surfaces as a plain RestClientException.
            log.warn("catalog-api unreachable: {}", e.getMessage());
            throw new CatalogUnavailableException("Catalog service unavailable", e);
        }
    }

    private static String detailOf(RestClientResponseException e) {
        try {
            CatalogError error = e.getResponseBodyAs(CatalogError.class);
            if (error != null && error.detail() != null) {
                return error.detail();
            }
        } catch (RuntimeException ignored) {
            // body was not the expected JSON; fall back to the status text
        }
        return e.getStatusText();
    }
}
