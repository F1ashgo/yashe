package com.yashe.controller;

import com.yashe.config.AuthenticatedUser;
import com.yashe.dto.ApiResponse;
import com.yashe.service.InteractiveTourService;
import com.yashe.service.InteractiveTourService.StoredAsset;
import java.util.concurrent.TimeUnit;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 会员查看 3D 方案。会员仅能访问自己已发布的方案；管理员可访问全部（用于后台预览草稿）。
 * 无权限与不存在统一返回 404，避免泄露方案是否存在。
 */
@RestController
@RequestMapping("/api/tours")
public class MemberTourController {
    private final InteractiveTourService tourService;

    public MemberTourController(InteractiveTourService tourService) {
        this.tourService = tourService;
    }

    @GetMapping("/my")
    public ResponseEntity<ApiResponse> myTours(@AuthenticationPrincipal AuthenticatedUser principal) {
        return ResponseEntity.ok(ApiResponse.success("OK").put("list", tourService.listMine(principal.userId())));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse> detail(
        @PathVariable Long id,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return ResponseEntity.ok(ApiResponse.success("OK").put("tour", tourService.getViewable(id, principal)));
    }

    @GetMapping("/{id}/assets/{assetKey:.+}")
    public ResponseEntity<Resource> asset(
        @PathVariable Long id,
        @PathVariable String assetKey,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        StoredAsset asset = tourService.loadAsset(id, assetKey, principal);
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(asset.contentType()))
            .contentLength(asset.size())
            .cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePrivate())
            .header("X-Content-Type-Options", "nosniff")
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(asset.assetKey()).build().toString())
            .body(new FileSystemResource(asset.path()));
    }
}
