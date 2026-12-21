package com.yashe.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.yashe.config.AuthenticatedUser;
import com.yashe.config.JwtAuthenticationFilter;
import com.yashe.config.SecurityConfig;
import com.yashe.mapper.UserMapper;
import com.yashe.service.InteractiveTourService;
import com.yashe.service.TourAnnotationService;
import com.yashe.service.TourException;
import com.yashe.service.TourZipImportService;
import com.yashe.util.JwtUtil;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = {MemberTourController.class, AdminTourController.class})
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, GlobalExceptionHandler.class})
class TourControllerSecurityTest {

    @Autowired
    private MockMvc mvc;

    @MockBean
    private InteractiveTourService tourService;

    @MockBean
    private TourZipImportService zipImportService;

    @MockBean
    private TourAnnotationService annotationService;

    @MockBean
    private JwtUtil jwtUtil;

    @MockBean
    private UserMapper userMapper;

    private static UsernamePasswordAuthenticationToken auth(long id, String role) {
        AuthenticatedUser user = new AuthenticatedUser(id, role + "@yashe.test", role, 0);
        return new UsernamePasswordAuthenticationToken(user, null,
            List.of(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase())));
    }

    @Test
    void anonymousGets401OnMemberEndpoints() throws Exception {
        mvc.perform(get("/api/tours/my")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/tours/1")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/tours/1/assets/model.glb")).andExpect(status().isUnauthorized());
    }

    @Test
    void memberGets403OnAdminEndpoints() throws Exception {
        mvc.perform(get("/api/admin/tours").with(authentication(auth(2, "member"))))
            .andExpect(status().isForbidden());
    }

    @Test
    void memberCanListOwnTours() throws Exception {
        when(tourService.listMine(2L)).thenReturn(List.of());
        mvc.perform(get("/api/tours/my").with(authentication(auth(2, "member"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.list").isArray());
    }

    @Test
    void notViewableTourMapsTo404Json() throws Exception {
        when(tourService.getViewable(any(), any())).thenThrow(TourException.notFound());
        mvc.perform(get("/api/tours/5").with(authentication(auth(3, "member"))))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.code").value(404));
    }

    @Test
    void assetResponseIsPrivateAndNoSniff() throws Exception {
        java.nio.file.Path file = java.nio.file.Files.createTempFile("tour", ".png");
        java.nio.file.Files.write(file, new byte[]{1, 2, 3});
        when(tourService.loadAsset(any(), any(), any()))
            .thenReturn(new InteractiveTourService.StoredAsset(file, "image/png", 3, "cover.png"));
        mvc.perform(get("/api/tours/1/assets/cover.png").with(authentication(auth(2, "member"))))
            .andExpect(status().isOk())
            .andExpect(header().string("Content-Type", "image/png"))
            .andExpect(header().string("X-Content-Type-Options", "nosniff"))
            .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("private")));
        java.nio.file.Files.deleteIfExists(file);
    }
}
