package com.yashe.controller;

import com.yashe.config.AuthenticatedUser;
import com.yashe.dto.ApiResponse;
import com.yashe.dto.TourDetailView;
import com.yashe.dto.TourUpsertRequest;
import com.yashe.dto.TourZipImportReport;
import com.yashe.service.InteractiveTourService;
import com.yashe.service.TourZipImportService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** 后台 3D 方案管理（/api/admin/** 已限制为 ADMIN）。素材读取复用 /api/tours/{id}/assets/{key}。 */
@RestController
@RequestMapping("/api/admin/tours")
public class AdminTourController {
    private final InteractiveTourService tourService;
    private final TourZipImportService zipImportService;

    public AdminTourController(InteractiveTourService tourService, TourZipImportService zipImportService) {
        this.tourService = tourService;
        this.zipImportService = zipImportService;
    }

    @PostMapping("/revisions/stage")
    public ApiResponse stage(@RequestParam MultipartFile file,@RequestParam Long userId,
            @RequestParam boolean dryRun,@RequestParam String mapping,@AuthenticationPrincipal AuthenticatedUser principal)
            throws java.io.IOException {
        java.util.Map<String,InteractiveTourService.Release> targets=new com.fasterxml.jackson.databind.ObjectMapper()
            .readValue(mapping,new com.fasterxml.jackson.core.type.TypeReference<>() {});
        if (!dryRun && (targets==null || targets.isEmpty())) throw new com.yashe.service.TourException(400,"请选择原方案");
        return ApiResponse.success("OK").put("report",zipImportService.stage(file,userId,dryRun,principal.userId(),targets));
    }

    @PostMapping("/revisions/publish")
    public ApiResponse publish(@RequestBody java.util.List<InteractiveTourService.Release> body,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return ApiResponse.success("已发布").put("tours",tourService.publishVersions(body,principal.userId()));
    }

    @PostMapping("/{id}/versions/{rev}/restore")
    public ApiResponse restore(@PathVariable Long id,@PathVariable int rev,@RequestBody InteractiveTourService.Release body) {
        return ApiResponse.success("已恢复至草稿").put("tour",tourService.restore(id,rev,body));
    }

    @PutMapping("/{id}/pins/{ann}")
    public ApiResponse place(@PathVariable Long id,@PathVariable Long ann,@RequestBody InteractiveTourService.Pin body) {
        return ApiResponse.success("已保存位置").put("tour",tourService.place(id,ann,body));
    }

    @GetMapping
    public ResponseEntity<ApiResponse> list(
        @RequestParam(required = false) Long userId,
        @RequestParam(required = false) Integer status,
        @RequestParam(defaultValue = "") String keyword,
        @RequestParam(defaultValue = "1") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(ApiResponse.success("OK")
            .put("data", tourService.listAdmin(userId, status, keyword, page, size)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse> detail(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success("OK").put("tour", tourService.getAdminDetail(id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse> create(
        @Valid @RequestBody TourUpsertRequest request,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        TourDetailView tour = tourService.create(request, principal == null ? null : principal.userId());
        return ResponseEntity.ok(ApiResponse.success("草稿已创建").put("tour", tour));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse> update(@PathVariable Long id, @Valid @RequestBody TourUpsertRequest request) {
        return ResponseEntity.ok(ApiResponse.success("已保存").put("tour", tourService.update(id, request)));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<ApiResponse> updateStatus(@PathVariable Long id, @RequestParam Integer status) {
        tourService.updateStatus(id, status);
        return ResponseEntity.ok(ApiResponse.success(status == 1 ? "已发布" : "已下架"));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse> delete(@PathVariable Long id) {
        tourService.delete(id);
        return ResponseEntity.ok(ApiResponse.success("删除成功"));
    }

    @PostMapping("/{id}/assets")
    public ResponseEntity<ApiResponse> uploadAsset(
        @PathVariable Long id,
        @RequestParam("file") MultipartFile file,
        @RequestParam(value = "assetKey", required = false) String assetKey
    ) {
        return ResponseEntity.ok(ApiResponse.success("上传成功").put("asset", tourService.uploadAsset(id, file, assetKey)));
    }

    @DeleteMapping("/{id}/assets/{assetId}")
    public ResponseEntity<ApiResponse> deleteAsset(@PathVariable Long id, @PathVariable Long assetId) {
        tourService.deleteAsset(id, assetId);
        return ResponseEntity.ok(ApiResponse.success("素材已删除"));
    }

    @PostMapping("/import-zip")
    public ResponseEntity<ApiResponse> importZip(
        @RequestParam("file") MultipartFile file,
        @RequestParam("userId") Long userId,
        @RequestParam(value = "dryRun", defaultValue = "false") boolean dryRun,
        @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        TourZipImportReport report = zipImportService.importZip(
            file, userId, dryRun, principal == null ? null : principal.userId()
        );
        String msg = dryRun
            ? (report.valid() ? "预检通过，可开始导入" : "预检发现问题，请先修正 ZIP 包")
            : (report.valid() ? "已成功导入 " + report.createdTours().size() + " 套草稿方案" : "导入校验未通过");
        return ResponseEntity.ok(ApiResponse.success(msg).put("report", report));
    }
}
