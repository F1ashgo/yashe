package com.yashe.controller;

import com.yashe.config.AuthenticatedUser;
import com.yashe.dto.ApiResponse;
import com.yashe.dto.TourShareLinkRequest;
import com.yashe.dto.TourShareLinkView;
import com.yashe.service.TourShareService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 后台管理 3D 方案公开分享链接（/api/admin/** 已限制为 ADMIN）。 */
@RestController
@RequestMapping("/api/admin/tours/{tourId}/share")
public class AdminTourShareController {
    private final TourShareService shareService;

    public AdminTourShareController(TourShareService shareService) {
        this.shareService = shareService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse> get(@PathVariable Long tourId) {
        TourShareLinkView share = shareService.getShareLink(tourId);
        return ResponseEntity.ok(ApiResponse.success("OK").put("share", share));
    }

    @PostMapping
    public ResponseEntity<ApiResponse> upsert(
        @PathVariable Long tourId,
        @RequestBody(required = false) TourShareLinkRequest request,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        Long adminId = principal == null ? null : principal.userId();
        TourShareLinkView share = shareService.upsertShareLink(tourId, request, adminId);
        return ResponseEntity.ok(ApiResponse.success("分享链接已保存").put("share", share));
    }

    @DeleteMapping
    public ResponseEntity<ApiResponse> revoke(@PathVariable Long tourId) {
        shareService.revokeShareLink(tourId);
        return ResponseEntity.ok(ApiResponse.success("分享链接已撤销"));
    }
}
