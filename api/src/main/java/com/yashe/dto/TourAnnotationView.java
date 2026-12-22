package com.yashe.dto;

import java.time.LocalDateTime;

/** 3D 方案客户空间批注视图（供会员 3D 查看器与后台审阅列表复用）。 */
public record TourAnnotationView(
    Long id,
    Long tourId,
    String tourTitle,
    String tourBadge,
    Long userId,
    String userName,
    String userEmail,
    String category,
    String content,
    double[] pos,
    double[] cameraPos,
    double[] cameraTarget,
    String roomKey,
    String povId,
    boolean isBird,
    String lighting,
    boolean hasPhoto,
    String status,
    String adminReply,
    String reviewerName,
    LocalDateTime reviewedAt,
    LocalDateTime createdAt,
    LocalDateTime updatedAt,
    int originRevision, java.util.Map<Integer,double[]> placements, java.util.List<java.util.Map<String,Object>> reviews
) {}
