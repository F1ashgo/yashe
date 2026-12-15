package com.yashe.controller;

import com.yashe.config.AuthenticatedUser;
import com.yashe.dto.ApiResponse;
import com.yashe.dto.MemberPromoView;
import com.yashe.service.PromoService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/promos")
public class PromoController {
    private final PromoService promoService;

    public PromoController(PromoService promoService) {
        this.promoService = promoService;
    }

    @GetMapping("/my")
    public ResponseEntity<ApiResponse> myPromos(@AuthenticationPrincipal AuthenticatedUser principal) {
        List<MemberPromoView> list = promoService.getMemberPromos(principal.userId());
        return ResponseEntity.ok(ApiResponse.success("OK").put("list", list));
    }
}
