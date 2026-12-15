package com.yashe.mapper;

import com.yashe.dto.PromoRedemptionView;
import com.yashe.entity.UserPromo;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface UserPromoMapper {
    UserPromo findById(@Param("id") Long id);
    UserPromo findActiveByUserAndPromo(@Param("userId") Long userId, @Param("promoId") Long promoId);
    UserPromo findActiveByPhoneAndPromo(@Param("phoneNormalized") String phoneNormalized, @Param("promoId") Long promoId);
    List<UserPromo> findActiveByUserOrPhone(@Param("userId") Long userId, @Param("phoneNormalized") String phoneNormalized);
    int insert(UserPromo userPromo);
    int revokeActive(
        @Param("id") Long id,
        @Param("revokedBy") Long revokedBy,
        @Param("revokedAt") LocalDateTime revokedAt,
        @Param("revokeReason") String revokeReason
    );
    PromoRedemptionView findRedemptionViewById(@Param("id") Long id);
    List<PromoRedemptionView> findRedemptionsByUserId(@Param("userId") Long userId);
    List<PromoRedemptionView> findRedemptions(
        @Param("promoId") Long promoId,
        @Param("status") String status,
        @Param("keyword") String keyword,
        @Param("offset") int offset,
        @Param("limit") int limit
    );
    int countRedemptions(
        @Param("promoId") Long promoId,
        @Param("status") String status,
        @Param("keyword") String keyword
    );
}
