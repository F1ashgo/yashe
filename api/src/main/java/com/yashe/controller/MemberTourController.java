package com.yashe.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.yashe.config.AuthenticatedUser;
import com.yashe.dto.ApiResponse;
import com.yashe.dto.TourAnnotationCreateRequest;
import com.yashe.service.InteractiveTourService;
import com.yashe.service.InteractiveTourService.StoredAsset;
import com.yashe.service.TourAnnotationService;
import com.yashe.service.TourException;
import java.io.IOException;
import java.util.concurrent.TimeUnit;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * 会员查看 3D 方案。会员仅能访问自己已发布的方案；管理员可访问全部（用于后台预览草稿）。
 * 无权限与不存在统一返回 404，避免泄露方案是否存在。
 */
@RestController
@RequestMapping("/api/tours")
public class MemberTourController {
    private final InteractiveTourService tourService;
    private final TourAnnotationService annotationService;
    private final ObjectMapper objectMapper;

    public MemberTourController(
        InteractiveTourService tourService,
        TourAnnotationService annotationService,
        ObjectMapper objectMapper
    ) {
        this.tourService = tourService;
        this.annotationService = annotationService;
        this.objectMapper = objectMapper;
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

    @GetMapping("/{id}/versions/{rev}")
    public ResponseEntity<ApiResponse> version(@PathVariable Long id,@PathVariable int rev,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        tourService.requireViewable(id,principal);
        return ResponseEntity.ok(ApiResponse.success("OK").put("tour",tourService.published(id,rev)));
    }

    @GetMapping("/{id}/assets/{assetKey:.+}")
    public ResponseEntity<Resource> asset(
        @PathVariable Long id,
        @PathVariable String assetKey, @RequestParam(required=false) Integer revision,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        if (revision!=null) tourService.requireViewable(id,principal);
        StoredAsset asset = revision==null ? tourService.loadAsset(id,assetKey,principal)
            : tourService.archivedAsset(id,revision,assetKey);
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(asset.contentType()))
            .contentLength(asset.size())
            .cacheControl(CacheControl.noStore().cachePrivate())
            .header("X-Content-Type-Options", "nosniff")
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(asset.assetKey()).build().toString())
            .body(new FileSystemResource(asset.path()));
    }

    // ---------- 3D 空间批注 ----------

    @GetMapping("/{id}/annotations")
    public ResponseEntity<ApiResponse> listAnnotations(
        @PathVariable Long id,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return ResponseEntity.ok(ApiResponse.success("OK")
            .put("list", annotationService.listForTour(id, principal)));
    }

    @PostMapping("/{id}/annotations")
    public ResponseEntity<ApiResponse> createAnnotation(
        @PathVariable Long id,
        @RequestParam("payload") String payloadJson,
        @RequestParam(value = "photo", required = false) MultipartFile photo,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        TourAnnotationCreateRequest req;
        try {
            req = objectMapper.readValue(payloadJson, TourAnnotationCreateRequest.class);
        } catch (IOException e) {
            throw new TourException(400, "批注数据格式无效");
        }
        return ResponseEntity.ok(ApiResponse.success("批注已提交")
            .put("annotation", annotationService.create(id, req, photo, principal)));
    }

    @PutMapping(value = "/{id}/annotations/{annId}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ApiResponse> updateAnnotation(
        @PathVariable Long id,
        @PathVariable Long annId,
        @RequestBody TourAnnotationCreateRequest request,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return ResponseEntity.ok(ApiResponse.success("批注已更新")
            .put("annotation", annotationService.updateOwn(id, annId, request, principal)));
    }

    @PutMapping(value = "/{id}/annotations/{annId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse> updateAnnotationWithPhoto(
        @PathVariable Long id,
        @PathVariable Long annId,
        @RequestParam("payload") String payloadJson,
        @RequestParam(value = "photo", required = false) MultipartFile photo,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        TourAnnotationCreateRequest req;
        try {
            req = objectMapper.readValue(payloadJson, TourAnnotationCreateRequest.class);
        } catch (IOException e) {
            throw new TourException(400, "批注数据格式无效");
        }
        return ResponseEntity.ok(ApiResponse.success("批注已更新")
            .put("annotation", annotationService.updateOwn(id, annId, req, photo, principal)));
    }

    @DeleteMapping("/{id}/annotations/{annId}")
    public ResponseEntity<ApiResponse> deleteAnnotation(
        @PathVariable Long id,
        @PathVariable Long annId,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        annotationService.deleteOwn(id, annId, principal);
        return ResponseEntity.ok(ApiResponse.success("批注已删除"));
    }

    @GetMapping("/{id}/annotations/{annId}/photo")
    public ResponseEntity<Resource> annotationPhoto(
        @PathVariable Long id,
        @PathVariable Long annId,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        StoredAsset photo = annotationService.loadPhoto(id, annId, principal);
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(photo.contentType()))
            .contentLength(photo.size())
            .cacheControl(CacheControl.noStore().cachePrivate())
            .header("X-Content-Type-Options", "nosniff")
            .body(new FileSystemResource(photo.path()));
    }
}
