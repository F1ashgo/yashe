package com.yashe.mapper;

import com.yashe.entity.TourAnnotation;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface TourAnnotationMapper {
    int insert(TourAnnotation annotation);

    int updateContent(TourAnnotation annotation);

    int updateReview(TourAnnotation annotation);

    int deleteById(@Param("id") Long id);

    TourAnnotation findById(@Param("id") Long id);

    List<TourAnnotation> findByTourId(@Param("tourId") Long tourId);

    List<TourAnnotation> findAdminList(
        @Param("status") String status,
        @Param("tourId") Long tourId,
        @Param("userId") Long userId,
        @Param("keyword") String keyword,
        @Param("offset") int offset,
        @Param("limit") int limit
    );

    int countAdminList(
        @Param("status") String status,
        @Param("tourId") Long tourId,
        @Param("userId") Long userId,
        @Param("keyword") String keyword
    );

    int countByStatus(@Param("status") String status);
}
