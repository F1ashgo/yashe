package com.yashe.dto;

import java.time.LocalDateTime;

/** 方案摘要（不含场景配置），用于会员中心卡片与后台列表。 */
public record TourSummaryView(
    Long id,
    Long userId,
    String userName,
    String userEmail,
    String title,
    String subtitle,
    String badge,
    String coverAssetKey,
    String sceneType,
    Integer status,
    LocalDateTime updatedAt,
    int openAnnotationCount,
    int repliedAnnotationCount
) {}
