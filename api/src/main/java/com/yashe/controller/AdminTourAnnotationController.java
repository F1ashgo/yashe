package com.yashe.controller;

import com.yashe.config.AuthenticatedUser;
import com.yashe.dto.ApiResponse;
import com.yashe.dto.TourAnnotationReviewRequest;
import com.yashe.service.TourAnnotationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 后台 3D 方案批注审阅（/api/admin/** 已限制为 ADMIN）。 */
@RestController
@RequestMapping("/api/admin/tour-annotations")
public class AdminTourAnnotationController {
    private final TourAnnotationService annotationService;

    public AdminTourAnnotationController(TourAnnotationService annotationService) {
        this.annotationService = annotationService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse> list(
        @RequestParam(required = false) String status,
        @RequestParam(required = false) Long tourId,
        @RequestParam(required = false) Long userId,
        @RequestParam(defaultValue = "") String keyword,
        @RequestParam(defaultValue = "1") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(ApiResponse.success("OK")
            .put("data", annotationService.listAdmin(status, tourId, userId, keyword, page, size)));
    }

    @PatchMapping("/{id}")
    public ResponseEntity<ApiResponse> review(
        @PathVariable Long id,
        @RequestBody TourAnnotationReviewRequest request,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return ResponseEntity.ok(ApiResponse.success("已更新批注审阅")
            .put("annotation", annotationService.review(id, request, principal == null ? null : principal.userId())));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse> delete(@PathVariable Long id) {
        annotationService.deleteAdmin(id);
        return ResponseEntity.ok(ApiResponse.success("批注已删除"));
    }
}
