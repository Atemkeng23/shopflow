package com.shopflow.orders.catalog;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(CatalogProperties.class)
class CatalogClientConfig {

    /** Shared secret header checked by catalog-api on internal endpoints. */
    static final String INTERNAL_KEY_HEADER = "X-Internal-Key";

    /**
     * Every network call needs a timeout: without one, a catalog-api that hangs
     * would block order requests (and their threads) indefinitely.
     */
    @Bean
    RestClient catalogRestClient(CatalogProperties properties) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(properties.timeout());
        requestFactory.setReadTimeout(properties.timeout());
        return RestClient.builder()
                .baseUrl(properties.apiUrl())
                .requestFactory(requestFactory)
                .defaultHeader(INTERNAL_KEY_HEADER, properties.internalKey())
                .build();
    }
}
