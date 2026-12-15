package com.yashe.entity;

import java.time.LocalDateTime;

public class UserPromo {
    public static final String STATUS_USED = "USED";
    public static final String STATUS_REVOKED = "REVOKED";

    private Long id;
    private Long userId;
    private Long promoId;
    private String status;
    private Integer activeLock;
    private String phoneNormalized;
    private Long redeemedBy;
    private String note;
    private LocalDateTime usedAt;
    private LocalDateTime revokedAt;
    private Long revokedBy;
    private String revokeReason;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public Long getPromoId() { return promoId; }
    public void setPromoId(Long promoId) { this.promoId = promoId; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Integer getActiveLock() { return activeLock; }
    public void setActiveLock(Integer activeLock) { this.activeLock = activeLock; }
    public String getPhoneNormalized() { return phoneNormalized; }
    public void setPhoneNormalized(String phoneNormalized) { this.phoneNormalized = phoneNormalized; }
    public Long getRedeemedBy() { return redeemedBy; }
    public void setRedeemedBy(Long redeemedBy) { this.redeemedBy = redeemedBy; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public LocalDateTime getUsedAt() { return usedAt; }
    public void setUsedAt(LocalDateTime usedAt) { this.usedAt = usedAt; }
    public LocalDateTime getRevokedAt() { return revokedAt; }
    public void setRevokedAt(LocalDateTime revokedAt) { this.revokedAt = revokedAt; }
    public Long getRevokedBy() { return revokedBy; }
    public void setRevokedBy(Long revokedBy) { this.revokedBy = revokedBy; }
    public String getRevokeReason() { return revokeReason; }
    public void setRevokeReason(String revokeReason) { this.revokeReason = revokeReason; }
}
