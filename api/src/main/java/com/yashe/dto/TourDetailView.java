package com.yashe.dto;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.LocalDateTime;
import java.util.List;

/** 方案详情：查看器与后台编辑器使用。 */
public record TourDetailView(
    Long id,
    Long userId,
    String userName,
    String userEmail,
    String title,
    String subtitle,
    String badge,
    String coverAssetKey,
    String sceneType,
    String modelAssetKey,
    Integer status,
    JsonNode sceneConfig,
    List<TourAssetView> assets,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
