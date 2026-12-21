package com.yashe.service;

public class TourException extends RuntimeException {
    private final int status;

    public TourException(int status, String message) {
        super(message);
        this.status = status;
    }

    public int getStatus() {
        return status;
    }

    public static TourException notFound() {
        return new TourException(404, "方案不存在或无权访问");
    }
}
