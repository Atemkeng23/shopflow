package com.shopflow.orders.catalog;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * Settings for calling catalog-api, bound from the "catalog.*" properties.
 * Validated at startup: the app refuses to start with a missing URL or key.
 */
@Validated
@ConfigurationProperties("catalog")
public record CatalogProperties(
        @NotBlank String apiUrl,
        @NotBlank String internalKey,
        @NotNull Duration timeout) {
}
