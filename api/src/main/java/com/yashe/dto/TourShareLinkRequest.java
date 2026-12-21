package com.yashe.dto;

public class TourShareLinkRequest {
    private Boolean allowComments;
    /** 有效期天数：7 / 30 / null（永久有效） */
    private Integer expiryDays;
    /** true = 重新生成随机 token，使旧链接立即失效 */
    private Boolean regenerate;

    public Boolean getAllowComments() { return allowComments; }
    public void setAllowComments(Boolean allowComments) { this.allowComments = allowComments; }
    public Integer getExpiryDays() { return expiryDays; }
    public void setExpiryDays(Integer expiryDays) { this.expiryDays = expiryDays; }
    public Boolean getRegenerate() { return regenerate; }
    public void setRegenerate(Boolean regenerate) { this.regenerate = regenerate; }
}
