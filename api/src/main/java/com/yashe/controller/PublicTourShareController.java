package com.yashe.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.yashe.dto.ApiResponse;
import com.yashe.dto.TourAnnotationCreateRequest;
import com.yashe.service.InteractiveTourService.StoredAsset;
import com.yashe.service.TourException;
import com.yashe.service.TourShareService;
import com.yashe.service.TourShareService.SharedTourBundle;
import java.io.IOException;
import java.util.concurrent.TimeUnit;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** 公开免登录 3D 方案分享访问接口（仅凭有效 shareToken 访问，无效或过期统一 404）。 */
@RestController
@RequestMapping("/api/share/tours/{token}")
public class PublicTourShareController {
    private final TourShareService shareService;
    private final ObjectMapper objectMapper;

    public PublicTourShareController(TourShareService shareService, ObjectMapper objectMapper) {
        this.shareService = shareService;
        this.objectMapper = objectMapper;
    }

    @GetMapping
    public ResponseEntity<ApiResponse> getBundle(@PathVariable String token) {
        SharedTourBundle bundle = shareService.getSharedBundle(token);
        return ResponseEntity.ok(ApiResponse.success("OK")
            .put("tour", bundle.tour())
            .put("siblings", bundle.siblings())
            .put("allowComments", bundle.allowComments())
            .put("expiresAt", bundle.expiresAt()));
    }

    @GetMapping("/plans/{planId}/assets/{assetKey:.+}")
    public ResponseEntity<Resource> asset(
        @PathVariable String token,
        @PathVariable Long planId,
        @PathVariable String assetKey
    ) {
        StoredAsset asset = shareService.loadSharedAsset(token, planId, assetKey);
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(asset.contentType()))
            .contentLength(asset.size())
            .cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePrivate())
            .header("X-Content-Type-Options", "nosniff")
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(asset.assetKey()).build().toString())
            .body(new FileSystemResource(asset.path()));
    }

    @GetMapping("/plans/{planId}/annotations")
    public ResponseEntity<ApiResponse> listAnnotations(
        @PathVariable String token,
        @PathVariable Long planId
    ) {
        return ResponseEntity.ok(ApiResponse.success("OK")
            .put("list", shareService.listSharedAnnotations(token, planId)));
    }

    @PostMapping("/plans/{planId}/annotations")
    public ResponseEntity<ApiResponse> createAnnotation(
        @PathVariable String token,
        @PathVariable Long planId,
        @RequestParam("payload") String payloadJson,
        @RequestParam(value = "photo", required = false) MultipartFile photo
    ) {
        TourAnnotationCreateRequest req;
        try {
            req = objectMapper.readValue(payloadJson, TourAnnotationCreateRequest.class);
        } catch (IOException e) {
            throw new TourException(400, "批注数据格式无效");
        }
        return ResponseEntity.ok(ApiResponse.success("批注已提交")
            .put("annotation", shareService.createGuestAnnotation(token, planId, req, photo)));
    }

    @GetMapping("/plans/{planId}/annotations/{annId}/photo")
    public ResponseEntity<Resource> annotationPhoto(
        @PathVariable String token,
        @PathVariable Long planId,
        @PathVariable Long annId
    ) {
        StoredAsset photo = shareService.loadSharedAnnotationPhoto(token, planId, annId);
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(photo.contentType()))
            .contentLength(photo.size())
            .cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePrivate())
            .header("X-Content-Type-Options", "nosniff")
            .body(new FileSystemResource(photo.path()));
    }
}
