package com.yashe.mapper;

import com.yashe.entity.PromoCode;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDate;
import java.util.List;

@Mapper
public interface PromoCodeMapper {
    List<PromoCode> findAll();
    PromoCode findById(@Param("id") Long id);
    PromoCode findByCode(@Param("code") String code);
    List<PromoCode> findVisibleForMember(@Param("userId") Long userId);
    int insert(PromoCode promoCode);
    int update(PromoCode promoCode);
    int updateStatus(@Param("id") Long id, @Param("status") Integer status);
    int updateVisibility(@Param("id") Long id, @Param("isPublic") Integer isPublic);
    int incrementUsedCountIfEligible(@Param("id") Long id, @Param("today") LocalDate today);
    int decrementUsedCount(@Param("id") Long id);
}
