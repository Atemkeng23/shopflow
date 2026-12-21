package com.shopflow.orders.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

import com.shopflow.orders.catalog.ReservationItem;
import com.shopflow.orders.catalog.ReservedItem;
import com.sun.net.httpserver.HttpServer;

/**
 * Tests the real HTTP client (timeouts, headers, JSON, error mapping) against a real
 * local HTTP server from the JDK, with no extra dependency.
 */
class CatalogClientTest {

    private static final Duration TIMEOUT = Duration.ofMillis(500);
    private static final List<ReservationItem> ITEMS = List.of(new ReservationItem(1L, 2));

    private HttpServer server;
    private final AtomicReference<String> receivedBody = new AtomicReference<>();
    private final AtomicReference<String> receivedKey = new AtomicReference<>();

    @AfterEach
    void stopServer() {
        if (server != null) {
            server.stop(0);
        }
    }

    private static CatalogClient clientFor(String baseUrl) {
        var properties = new CatalogProperties(baseUrl, "test-internal-key", TIMEOUT);
        return new CatalogClient(new CatalogClientConfig().catalogRestClient(properties));
    }

    /** Starts a stub catalog-api that answers every reservation with the given status and body. */
    private CatalogClient stubCatalog(int status, String json) throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext(CatalogClient.RESERVATIONS_PATH, exchange -> {
            receivedBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            receivedKey.set(exchange.getRequestHeaders().getFirst(CatalogClientConfig.INTERNAL_KEY_HEADER));
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        return clientFor("http://127.0.0.1:" + server.getAddress().getPort());
    }

    @Test
    void successReturnsReservedItemsWithPricesSentAsStrings() throws IOException {
        // catalog-api (Pydantic) serialises Decimal as a JSON string: "12.50"
        CatalogClient client = stubCatalog(200, """
                [{"product_id": 1, "quantity": 2, "unit_price": "12.50"}]
                """);

        List<ReservedItem> reserved = client.reserve(ITEMS);

        assertThat(reserved).hasSize(1);
        assertThat(reserved.getFirst().productId()).isEqualTo(1L);
        assertThat(reserved.getFirst().unitPrice()).isEqualByComparingTo("12.50");
    }

    @Test
    void requestSendsInternalKeyAndSnakeCaseJson() throws IOException {
        CatalogClient client = stubCatalog(200, "[]");

        client.reserve(ITEMS);

        assertThat(receivedKey.get()).isEqualTo("test-internal-key");
        assertThat(receivedBody.get())
                .contains("\"items\"")
                .contains("\"product_id\":1")
                .contains("\"quantity\":2");
    }

    @Test
    void catalog404BecomesUnknownProductWithCatalogDetail() throws IOException {
        CatalogClient client = stubCatalog(404, "{\"detail\": \"Product 1 not found\"}");

        assertThatThrownBy(() -> client.reserve(ITEMS))
                .isInstanceOf(UnknownProductException.class)
                .hasMessage("Product 1 not found");
    }

    @Test
    void catalog409BecomesInsufficientStockWithCatalogDetail() throws IOException {
        CatalogClient client = stubCatalog(409,
                "{\"detail\": \"Insufficient stock for product 1: 0 available, 2 requested\"}");

        assertThatThrownBy(() -> client.reserve(ITEMS))
                .isInstanceOf(InsufficientStockException.class)
                .hasMessageContaining("0 available");
    }

    @Test
    void catalog500BecomesUnavailable() throws IOException {
        CatalogClient client = stubCatalog(500, "{\"detail\": \"boom\"}");

        assertThatThrownBy(() -> client.reserve(ITEMS)).isInstanceOf(CatalogUnavailableException.class);
    }

    @Test
    void wrongInternalKeyBecomesUnavailableNotACustomerError() throws IOException {
        CatalogClient client = stubCatalog(401, "{\"detail\": \"Invalid or missing internal API key\"}");

        assertThatThrownBy(() -> client.reserve(ITEMS)).isInstanceOf(CatalogUnavailableException.class);
    }

    @Test
    void connectionRefusedBecomesUnavailable() throws IOException {
        int closedPort;
        try (ServerSocket socket = new ServerSocket(0)) {
            closedPort = socket.getLocalPort();
        } // closed: nothing listens on this port any more

        CatalogClient client = clientFor("http://127.0.0.1:" + closedPort);

        assertThatThrownBy(() -> client.reserve(ITEMS)).isInstanceOf(CatalogUnavailableException.class);
    }

    /**
     * Regression test: a catalog that accepts the connection but never answers used to
     * produce a 500, because the read timeout surfaced as a plain RestClientException.
     */
    @Test
    @Timeout(5)
    void hangingCatalogTimesOutAndBecomesUnavailable() throws IOException {
        try (ServerSocket blackHole = new ServerSocket(0)) {
            Thread acceptor = Thread.ofVirtual().start(() -> {
                try (Socket ignored = blackHole.accept()) {
                    Thread.sleep(Duration.ofSeconds(10)); // keep the connection open, never reply
                } catch (IOException | InterruptedException e) {
                    // test finished
                }
            });
            CatalogClient client = clientFor("http://127.0.0.1:" + blackHole.getLocalPort());

            long start = System.nanoTime();
            assertThatThrownBy(() -> client.reserve(ITEMS)).isInstanceOf(CatalogUnavailableException.class);
            Duration elapsed = Duration.ofNanos(System.nanoTime() - start);

            assertThat(elapsed).isGreaterThanOrEqualTo(TIMEOUT).isLessThan(Duration.ofSeconds(3));
            acceptor.interrupt();
        }
    }
}
