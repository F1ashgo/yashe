package com.yashe.dto;

import java.time.LocalDateTime;

public record TourShareLinkView(
    Long tourId,
    String shareToken,
    boolean allowComments,
    LocalDateTime expiresAt,
    boolean expired,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
