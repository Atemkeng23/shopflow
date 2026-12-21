package com.shopflow.orders.catalog;

public class UnknownProductException extends RuntimeException {

    public UnknownProductException(String message) {
        super(message);
    }
}
