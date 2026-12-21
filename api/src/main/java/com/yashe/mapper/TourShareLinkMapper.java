package com.yashe.mapper;

import com.yashe.entity.TourShareLink;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface TourShareLinkMapper {
    int insert(TourShareLink link);

    int update(TourShareLink link);

    int deleteByTourId(@Param("tourId") Long tourId);

    TourShareLink findByTourId(@Param("tourId") Long tourId);

    TourShareLink findByToken(@Param("token") String token);
}
