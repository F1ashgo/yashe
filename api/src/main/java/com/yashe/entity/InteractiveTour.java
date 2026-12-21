package com.yashe.entity;

import java.time.LocalDateTime;

public class InteractiveTour {
    private Long id;
    private Long userId;
    private String userName;   // 联表查询字段（仅后台列表）
    private String userEmail;  // 联表查询字段（仅后台列表）
    private String title;
    private String subtitle;
    private String badge;
    private String coverAssetKey;
    private String sceneType;
    private String modelAssetKey;
    private String sceneConfig;
    private Integer status;
    private Long createdBy;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private Integer openAnnotationCount;
    private Integer repliedAnnotationCount;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public String getUserName() { return userName; }
    public void setUserName(String userName) { this.userName = userName; }

    public String getUserEmail() { return userEmail; }
    public void setUserEmail(String userEmail) { this.userEmail = userEmail; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getSubtitle() { return subtitle; }
    public void setSubtitle(String subtitle) { this.subtitle = subtitle; }

    public String getBadge() { return badge; }
    public void setBadge(String badge) { this.badge = badge; }

    public String getCoverAssetKey() { return coverAssetKey; }
    public void setCoverAssetKey(String coverAssetKey) { this.coverAssetKey = coverAssetKey; }

    public String getSceneType() { return sceneType; }
    public void setSceneType(String sceneType) { this.sceneType = sceneType; }

    public String getModelAssetKey() { return modelAssetKey; }
    public void setModelAssetKey(String modelAssetKey) { this.modelAssetKey = modelAssetKey; }

    public String getSceneConfig() { return sceneConfig; }
    public void setSceneConfig(String sceneConfig) { this.sceneConfig = sceneConfig; }

    public Integer getStatus() { return status; }
    public void setStatus(Integer status) { this.status = status; }

    public Long getCreatedBy() { return createdBy; }
    public void setCreatedBy(Long createdBy) { this.createdBy = createdBy; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    public Integer getOpenAnnotationCount() { return openAnnotationCount; }
    public void setOpenAnnotationCount(Integer openAnnotationCount) { this.openAnnotationCount = openAnnotationCount; }

    public Integer getRepliedAnnotationCount() { return repliedAnnotationCount; }
    public void setRepliedAnnotationCount(Integer repliedAnnotationCount) { this.repliedAnnotationCount = repliedAnnotationCount; }
}
