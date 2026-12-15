package com.yashe.dto;

import jakarta.validation.constraints.Size;

public class RevokePromoRequest {
    @Size(max = 255, message = "撤销原因不能超过 255 个字符")
    private String reason;

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
}
