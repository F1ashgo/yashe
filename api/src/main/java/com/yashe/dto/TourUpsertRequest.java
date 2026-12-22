package com.yashe.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class TourUpsertRequest {
    @NotNull(message = "请选择所属会员")
    private Long userId;
    private String draftKey;

    public String getDraftKey() { return draftKey; }
    public void setDraftKey(String draftKey) { this.draftKey = draftKey; }

    @NotBlank(message = "方案标题不能为空")
    @Size(max = 120, message = "方案标题不能超过120个字符")
    private String title;

    @Size(max = 255, message = "副标题不能超过255个字符")
    private String subtitle;

    @Size(max = 30, message = "徽标文字不能超过30个字符")
    private String badge;

    @Size(max = 120, message = "封面素材名过长")
    private String coverAssetKey;

    @Size(max = 20, message = "场景类型无效")
    private String sceneType;

    @Size(max = 120, message = "模型素材名过长")
    private String modelAssetKey;

    @NotBlank(message = "场景配置不能为空")
    private String sceneConfig;

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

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
}
