package com.yashe.dto;

import com.yashe.entity.TourAsset;
import java.time.LocalDateTime;

/** 素材元数据（不暴露磁盘文件名）。 */
public record TourAssetView(
    Long id,
    String assetKey,
    String originalName,
    String assetType,
    String contentType,
    Long fileSize,
    LocalDateTime createdAt
) {
    public static TourAssetView of(TourAsset asset) {
        return new TourAssetView(
            asset.getId(),
            asset.getAssetKey(),
            asset.getOriginalName(),
            asset.getAssetType(),
            asset.getContentType(),
            asset.getFileSize(),
            asset.getCreatedAt()
        );
    }
}
