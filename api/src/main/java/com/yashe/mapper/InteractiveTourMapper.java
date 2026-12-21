package com.yashe.mapper;

import com.yashe.entity.InteractiveTour;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface InteractiveTourMapper {
    int insert(InteractiveTour tour);
    int update(InteractiveTour tour);
    int updateStatus(@Param("id") Long id, @Param("status") Integer status);
    int deleteById(@Param("id") Long id);
    InteractiveTour findById(@Param("id") Long id);

    /** 会员已发布方案（含 scene_config，用于提取方案名称）。 */
    List<InteractiveTour> findPublishedByUserId(@Param("userId") Long userId);

    /** 后台列表（不含 scene_config）。 */
    List<InteractiveTour> findAdminList(
        @Param("userId") Long userId,
        @Param("status") Integer status,
        @Param("keyword") String keyword,
        @Param("offset") int offset,
        @Param("limit") int limit
    );

    int countAdminList(
        @Param("userId") Long userId,
        @Param("status") Integer status,
        @Param("keyword") String keyword
    );
}
