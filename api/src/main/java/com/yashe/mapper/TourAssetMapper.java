package com.yashe.mapper;

import com.yashe.entity.TourAsset;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface TourAssetMapper {
    int insert(TourAsset asset);
    int updateFile(TourAsset asset);
    int deleteById(@Param("id") Long id);
    TourAsset findById(@Param("id") Long id);
    TourAsset findByTourIdAndKey(@Param("tourId") Long tourId, @Param("assetKey") String assetKey);
    List<TourAsset> findByTourId(@Param("tourId") Long tourId);
}
