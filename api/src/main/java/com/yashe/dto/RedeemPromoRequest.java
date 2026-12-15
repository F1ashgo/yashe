package com.yashe.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class RedeemPromoRequest {
    @NotNull(message = "请选择会员")
    private Long userId;

    private Long promoId;

    @Size(max = 50, message = "优惠码过长")
    private String promoCode;

    @Size(max = 255, message = "核销备注不能超过 255 个字符")
    private String note;

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public Long getPromoId() { return promoId; }
    public void setPromoId(Long promoId) { this.promoId = promoId; }
    public String getPromoCode() { return promoCode; }
    public void setPromoCode(String promoCode) { this.promoCode = promoCode; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
}
