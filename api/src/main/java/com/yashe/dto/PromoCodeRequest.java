package com.yashe.dto;

import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;

public class PromoCodeRequest {
    @Size(max = 50, message = "优惠码长度不能超过 50 个字符")
    private String code;

    @Size(max = 60, message = "展示标签不能超过 60 个字符")
    private String label;

    private BigDecimal discount;
    private BigDecimal amount;
    private Integer maxUses;
    private LocalDate validFrom;
    private LocalDate validUntil;
    private Integer isPublic;
    private Integer status;

    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public BigDecimal getDiscount() { return discount; }
    public void setDiscount(BigDecimal discount) { this.discount = discount; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public Integer getMaxUses() { return maxUses; }
    public void setMaxUses(Integer maxUses) { this.maxUses = maxUses; }
    public LocalDate getValidFrom() { return validFrom; }
    public void setValidFrom(LocalDate validFrom) { this.validFrom = validFrom; }
    public LocalDate getValidUntil() { return validUntil; }
    public void setValidUntil(LocalDate validUntil) { this.validUntil = validUntil; }
    public Integer getIsPublic() { return isPublic; }
    public void setIsPublic(Integer isPublic) { this.isPublic = isPublic; }
    public Integer getStatus() { return status; }
    public void setStatus(Integer status) { this.status = status; }
}
