package com.yashe.dto;

public class TourAnnotationCreateRequest {
    private int revision = 1;
    public int getRevision() { return revision; }
    public void setRevision(int revision) { this.revision = revision; }
    private String category;
    private String content;
    private double[] pos;
    private double[] cameraPos;
    private double[] cameraTarget;
    private String roomKey;
    private String povId;
    private Boolean isBird;
    private String lighting;
    private Boolean removePhoto;

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }
    public double[] getPos() { return pos; }
    public void setPos(double[] pos) { this.pos = pos; }
    public double[] getCameraPos() { return cameraPos; }
    public void setCameraPos(double[] cameraPos) { this.cameraPos = cameraPos; }
    public double[] getCameraTarget() { return cameraTarget; }
    public void setCameraTarget(double[] cameraTarget) { this.cameraTarget = cameraTarget; }
    public String getRoomKey() { return roomKey; }
    public void setRoomKey(String roomKey) { this.roomKey = roomKey; }
    public String getPovId() { return povId; }
    public void setPovId(String povId) { this.povId = povId; }
    public Boolean getIsBird() { return isBird; }
    public void setIsBird(Boolean isBird) { this.isBird = isBird; }
    public String getLighting() { return lighting; }
    public void setLighting(String lighting) { this.lighting = lighting; }
    public Boolean getRemovePhoto() { return removePhoto; }
    public void setRemovePhoto(Boolean removePhoto) { this.removePhoto = removePhoto; }
}
