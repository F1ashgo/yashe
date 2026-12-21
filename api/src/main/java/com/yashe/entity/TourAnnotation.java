package com.yashe.entity;

import java.time.LocalDateTime;

public class TourAnnotation {
    private Long id;
    private Long tourId;
    private Long userId;
    private String category;
    private String content;
    private Double posX;
    private Double posY;
    private Double posZ;
    private String cameraPosJson;
    private String cameraTargetJson;
    private String roomKey;
    private String povId;
    private Integer isBird;
    private String lighting;
    private String photoStoredName;
    private String photoContentType;
    private String guestEditToken;
    private String status;
    private String adminReply;
    private Long reviewedBy;
    private LocalDateTime reviewedAt;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    private String tourTitle;
    private String tourBadge;
    private String userName;
    private String userEmail;
    private String reviewerName;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getTourId() { return tourId; }
    public void setTourId(Long tourId) { this.tourId = tourId; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }
    public Double getPosX() { return posX; }
    public void setPosX(Double posX) { this.posX = posX; }
    public Double getPosY() { return posY; }
    public void setPosY(Double posY) { this.posY = posY; }
    public Double getPosZ() { return posZ; }
    public void setPosZ(Double posZ) { this.posZ = posZ; }
    public String getCameraPosJson() { return cameraPosJson; }
    public void setCameraPosJson(String cameraPosJson) { this.cameraPosJson = cameraPosJson; }
    public String getCameraTargetJson() { return cameraTargetJson; }
    public void setCameraTargetJson(String cameraTargetJson) { this.cameraTargetJson = cameraTargetJson; }
    public String getRoomKey() { return roomKey; }
    public void setRoomKey(String roomKey) { this.roomKey = roomKey; }
    public String getPovId() { return povId; }
    public void setPovId(String povId) { this.povId = povId; }
    public Integer getIsBird() { return isBird; }
    public void setIsBird(Integer isBird) { this.isBird = isBird; }
    public String getLighting() { return lighting; }
    public void setLighting(String lighting) { this.lighting = lighting; }
    public String getPhotoStoredName() { return photoStoredName; }
    public void setPhotoStoredName(String photoStoredName) { this.photoStoredName = photoStoredName; }
    public String getPhotoContentType() { return photoContentType; }
    public void setPhotoContentType(String photoContentType) { this.photoContentType = photoContentType; }
    public String getGuestEditToken() { return guestEditToken; }
    public void setGuestEditToken(String guestEditToken) { this.guestEditToken = guestEditToken; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getAdminReply() { return adminReply; }
    public void setAdminReply(String adminReply) { this.adminReply = adminReply; }
    public Long getReviewedBy() { return reviewedBy; }
    public void setReviewedBy(Long reviewedBy) { this.reviewedBy = reviewedBy; }
    public LocalDateTime getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(LocalDateTime reviewedAt) { this.reviewedAt = reviewedAt; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
    public String getTourTitle() { return tourTitle; }
    public void setTourTitle(String tourTitle) { this.tourTitle = tourTitle; }
    public String getTourBadge() { return tourBadge; }
    public void setTourBadge(String tourBadge) { this.tourBadge = tourBadge; }
    public String getUserName() { return userName; }
    public void setUserName(String userName) { this.userName = userName; }
    public String getUserEmail() { return userEmail; }
    public void setUserEmail(String userEmail) { this.userEmail = userEmail; }
    public String getReviewerName() { return reviewerName; }
    public void setReviewerName(String reviewerName) { this.reviewerName = reviewerName; }
}
