package com.yashe.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.yashe.dto.ApiResponse;
import com.yashe.dto.TourAnnotationCreateRequest;
import com.yashe.service.InteractiveTourService.StoredAsset;
import com.yashe.service.TourAnnotationService.GuestCreatedAnnotation;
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
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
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

    @GetMapping("/plans/{planId}/versions/{rev}")
    public ResponseEntity<ApiResponse> version(@PathVariable String token,@PathVariable Long planId,@PathVariable int rev) {
        return ResponseEntity.ok(ApiResponse.success("OK").put("tour",shareService.version(token,planId,rev)));
    }

    @GetMapping("/plans/{planId}/assets/{assetKey:.+}")
    public ResponseEntity<Resource> asset(
        @PathVariable String token,
        @PathVariable Long planId,
        @PathVariable String assetKey, @RequestParam(required=false) Integer revision
    ) {
        StoredAsset asset = revision==null ? shareService.loadSharedAsset(token,planId,assetKey) : shareService.versionAsset(token,planId,revision,assetKey);
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(asset.contentType()))
            .contentLength(asset.size())
            .cacheControl(CacheControl.noStore().cachePrivate())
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
        GuestCreatedAnnotation created = shareService.createGuestAnnotation(token, planId, req, photo);
        return ResponseEntity.ok(ApiResponse.success("批注已提交")
            .put("annotation", created.annotation())
            .put("editToken", created.editToken()));
    }

    @PutMapping(value = "/plans/{planId}/annotations/{annId}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ApiResponse> updateAnnotation(
        @PathVariable String token,
        @PathVariable Long planId,
        @PathVariable Long annId,
        @RequestHeader(value = "X-Guest-Edit-Token", required = false) String editToken,
        @RequestBody TourAnnotationCreateRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success("批注已更新")
            .put("annotation", shareService.updateGuestAnnotation(token, planId, annId, editToken, request, null)));
    }

    @PutMapping(value = "/plans/{planId}/annotations/{annId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse> updateAnnotationWithPhoto(
        @PathVariable String token,
        @PathVariable Long planId,
        @PathVariable Long annId,
        @RequestHeader(value = "X-Guest-Edit-Token", required = false) String editToken,
        @RequestParam("payload") String payloadJson,
        @RequestParam(value = "photo", required = false) MultipartFile photo
    ) {
        TourAnnotationCreateRequest req;
        try {
            req = objectMapper.readValue(payloadJson, TourAnnotationCreateRequest.class);
        } catch (IOException e) {
            throw new TourException(400, "批注数据格式无效");
        }
        return ResponseEntity.ok(ApiResponse.success("批注已更新")
            .put("annotation", shareService.updateGuestAnnotation(token, planId, annId, editToken, req, photo)));
    }

    @DeleteMapping("/plans/{planId}/annotations/{annId}")
    public ResponseEntity<ApiResponse> deleteAnnotation(
        @PathVariable String token,
        @PathVariable Long planId,
        @PathVariable Long annId,
        @RequestHeader(value = "X-Guest-Edit-Token", required = false) String editToken
    ) {
        shareService.deleteGuestAnnotation(token, planId, annId, editToken);
        return ResponseEntity.ok(ApiResponse.success("批注已删除"));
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
            .cacheControl(CacheControl.noStore().cachePrivate())
            .header("X-Content-Type-Options", "nosniff")
            .body(new FileSystemResource(photo.path()));
    }
}
