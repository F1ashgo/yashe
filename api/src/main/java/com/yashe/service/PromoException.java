package com.yashe.service;

public class PromoException extends RuntimeException {
    private final int status;

    public PromoException(int status, String message) {
        super(message);
        this.status = status;
    }

    public int getStatus() {
        return status;
    }
}
