package com.yashe.dto;

import java.util.List;

/** 后台 ZIP 方案包预检 / 导入结果。 */
public record TourZipImportReport(
    boolean dryRun,
    boolean valid,
    String projectName,
    List<PlanReport> plans,
    List<String> errors,
    List<String> warnings,
    List<TourDetailView> createdTours
) {
    public record PlanReport(
        String key,
        String file,
        String title,
        String subtitle,
        String badge,
        String sceneType,
        String coverAssetKey,
        String modelAssetKey,
        int imageCount,
        int modelCount,
        Long tourId,
        List<String> errors,
        List<String> warnings
    ) {}
}
