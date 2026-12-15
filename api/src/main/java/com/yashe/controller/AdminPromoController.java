package com.yashe.controller;

import com.yashe.config.AuthenticatedUser;
import com.yashe.dto.ApiResponse;
import com.yashe.dto.PromoCodeRequest;
import com.yashe.dto.PromoRedemptionView;
import com.yashe.dto.RedeemPromoRequest;
import com.yashe.dto.RevokePromoRequest;
import com.yashe.entity.PromoCode;
import com.yashe.service.PromoService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/promos")
public class AdminPromoController {
    private final PromoService promoService;

    public AdminPromoController(PromoService promoService) {
        this.promoService = promoService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse> list() {
        List<PromoCode> list = promoService.listAllPromoCodes();
        return ResponseEntity.ok(ApiResponse.success("OK").put("list", list));
    }

    @PostMapping
    public ResponseEntity<ApiResponse> create(@Valid @RequestBody PromoCodeRequest req) {
        PromoCode created = promoService.createPromoCode(req);
        return ResponseEntity.ok(ApiResponse.success("优惠码已创建").put("promo", created));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse> update(
        @PathVariable Long id,
        @Valid @RequestBody PromoCodeRequest req
    ) {
        PromoCode updated = promoService.updatePromoCode(id, req);
        return ResponseEntity.ok(ApiResponse.success("优惠码已更新").put("promo", updated));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<ApiResponse> updateStatus(
        @PathVariable Long id,
        @RequestParam Integer status
    ) {
        PromoCode updated = promoService.updateStatus(id, status);
        return ResponseEntity.ok(ApiResponse.success("状态已更新").put("promo", updated));
    }

    @PatchMapping("/{id}/visibility")
    public ResponseEntity<ApiResponse> updateVisibility(
        @PathVariable Long id,
        @RequestParam Integer isPublic
    ) {
        PromoCode updated = promoService.updateVisibility(id, isPublic);
        return ResponseEntity.ok(ApiResponse.success("可见性已更新").put("promo", updated));
    }

    @GetMapping("/members/{userId}")
    public ResponseEntity<ApiResponse> memberOverview(@PathVariable Long userId) {
        Map<String, Object> overview = promoService.getAdminMemberPromoOverview(userId);
        return ResponseEntity.ok(
            ApiResponse.success("OK")
                .put("promos", overview.get("promos"))
                .put("history", overview.get("history"))
        );
    }

    @PostMapping("/redeem")
    public ResponseEntity<ApiResponse> redeem(
        @Valid @RequestBody RedeemPromoRequest req,
        @AuthenticationPrincipal AuthenticatedUser admin
    ) {
        PromoRedemptionView redemption = promoService.redeem(req, admin.userId());
        return ResponseEntity.ok(ApiResponse.success("核销成功").put("redemption", redemption));
    }

    @PostMapping("/redemptions/{id}/revoke")
    public ResponseEntity<ApiResponse> revoke(
        @PathVariable Long id,
        @Valid @RequestBody(required = false) RevokePromoRequest req,
        @AuthenticationPrincipal AuthenticatedUser admin
    ) {
        String reason = req == null ? null : req.getReason();
        PromoRedemptionView redemption = promoService.revoke(id, reason, admin.userId());
        return ResponseEntity.ok(ApiResponse.success("已撤销核销").put("redemption", redemption));
    }

    @GetMapping("/redemptions")
    public ResponseEntity<ApiResponse> listRedemptions(
        @RequestParam(required = false) Long promoId,
        @RequestParam(defaultValue = "") String status,
        @RequestParam(defaultValue = "") String keyword,
        @RequestParam(defaultValue = "1") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        Map<String, Object> data = promoService.listRedemptions(promoId, status, keyword, page, size);
        return ResponseEntity.ok(
            ApiResponse.success("OK")
                .put("list", data.get("list"))
                .put("total", data.get("total"))
                .put("page", data.get("page"))
                .put("size", data.get("size"))
        );
    }
}
