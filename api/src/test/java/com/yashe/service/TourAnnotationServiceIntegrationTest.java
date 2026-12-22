package com.yashe.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.yashe.config.AuthenticatedUser;
import com.yashe.dto.TourAnnotationCreateRequest;
import com.yashe.dto.TourAnnotationReviewRequest;
import com.yashe.dto.TourAnnotationView;
import com.yashe.dto.TourDetailView;
import com.yashe.dto.TourUpsertRequest;
import com.yashe.service.InteractiveTourService.StoredAsset;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mybatis.spring.boot.test.autoconfigure.MybatisTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.jackson.JacksonAutoConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@MybatisTest
@Import({
    TourAnnotationService.class,
    InteractiveTourService.class,
    TourConfigValidator.class,
    TourFileInspector.class,
    JacksonAutoConfiguration.class
})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@TestPropertySource(properties = {
    "spring.datasource.url=jdbc:h2:mem:yashe_ann_test;MODE=MySQL;DB_CLOSE_DELAY=-1",
    "spring.sql.init.mode=always",
    "spring.sql.init.schema-locations=classpath:schema-test.sql"
})
class TourAnnotationServiceIntegrationTest {

    @TempDir
    static Path storage;

    @DynamicPropertySource
    static void storageDir(DynamicPropertyRegistry registry) {
        registry.add("app.tour-storage-dir", () -> storage.toString());
    }

    @Autowired
    private TourAnnotationService annotationService;

    @Autowired
    private InteractiveTourService tourService;

    @Autowired
    private JdbcTemplate jdbc;

    private AuthenticatedUser admin;
    private AuthenticatedUser memberA;
    private AuthenticatedUser memberB;
    private Long publishedTourId;

    @BeforeEach
    void setUp() {
        jdbc.execute("DELETE FROM tour_annotations");
        jdbc.execute("DELETE FROM tour_assets");
        jdbc.execute("DELETE FROM interactive_tours");
        jdbc.execute("DELETE FROM user_promos");
        jdbc.execute("DELETE FROM users");

        Long adminId = insertUser("管理员", "admin@yashe.test", "admin");
        Long memberAId = insertUser("会员A", "a@yashe.test", "member");
        Long memberBId = insertUser("会员B", "b@yashe.test", "member");
        admin = new AuthenticatedUser(adminId, "admin@yashe.test", "admin", 0);
        memberA = new AuthenticatedUser(memberAId, "a@yashe.test", "member", 0);
        memberB = new AuthenticatedUser(memberBId, "b@yashe.test", "member", 0);

        TourUpsertRequest req = new TourUpsertRequest();
        req.setUserId(memberAId);
        req.setTitle("Unit 13 方案 A");
        req.setBadge("A");
        req.setSceneType("glb");
        req.setCoverAssetKey("cover.png");
        req.setModelAssetKey("scene.glb");
        req.setSceneConfig(TourTestFiles.MINIMAL_CONFIG);
        TourDetailView created = tourService.create(req, adminId);
        tourService.uploadAsset(created.id(), new MockMultipartFile("file", "cover.png", "image/png", TourTestFiles.png()), "cover.png");
        tourService.uploadAsset(created.id(), new MockMultipartFile("file", "scene.glb", "model/gltf-binary", TourTestFiles.validGlb()), "scene.glb");
        tourService.updateStatus(created.id(), 1);
        publishedTourId = created.id();
    }

    private Long insertUser(String name, String email, String role) {
        jdbc.update("INSERT INTO users (name, email, password, role, status, token_version) VALUES (?, ?, 'hash', ?, 1, 0)",
            name, email, role);
        return jdbc.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, email);
    }

    private static TourAnnotationCreateRequest sampleReq(String content) {
        TourAnnotationCreateRequest r = new TourAnnotationCreateRequest();
        r.setCategory("material");
        r.setContent(content);
        r.setPos(new double[]{1.25, 1.1, 2.4});
        r.setCameraPos(new double[]{2.0, 1.6, 3.8});
        r.setCameraTarget(new double[]{1.25, 1.1, 2.4});
        r.setRoomKey("living");
        r.setPovId("sofa");
        r.setIsBird(false);
        r.setLighting("dusk");
        return r;
    }

    @Test
    void clientAnnotationLifecycleWithPhotoPrivacyAndAdminReview() {
        MockMultipartFile photo = new MockMultipartFile("photo", "ref.png", "image/png", TourTestFiles.png());
        TourAnnotationView created = annotationService.create(publishedTourId, sampleReq("胡桃木色希望更浅一点"), photo, memberA);

        assertThat(created.id()).isNotNull();
        assertThat(created.status()).isEqualTo("open");
        assertThat(created.hasPhoto()).isTrue();
        assertThat(created.pos()).containsExactly(1.25, 1.1, 2.4);

        // Another member cannot list or access photo (404)
        assertThatThrownBy(() -> annotationService.listForTour(publishedTourId, memberB))
            .isInstanceOf(TourException.class)
            .extracting(e -> ((TourException) e).getStatus()).isEqualTo(404);
        assertThatThrownBy(() -> annotationService.loadPhoto(publishedTourId, created.id(), memberB))
            .isInstanceOf(TourException.class)
            .extracting(e -> ((TourException) e).getStatus()).isEqualTo(404);

        // Owner and admin can read photo
        StoredAsset stored = annotationService.loadPhoto(publishedTourId, created.id(), memberA);
        assertThat(Files.isRegularFile(stored.path())).isTrue();
        assertThat(stored.contentType()).isEqualTo("image/png");

        // Owner can edit while status is open
        TourAnnotationView edited = annotationService.updateOwn(publishedTourId, created.id(), sampleReq("胡桃木改浅橡木色"), memberA);
        assertThat(edited.content()).isEqualTo("胡桃木改浅橡木色");

        // Admin inbox lists it and reports openCount = 1
        Map<String, Object> inbox = annotationService.listAdmin("open", publishedTourId, null, "橡木", 1, 20);
        assertThat(inbox.get("openCount")).isEqualTo(1);
        assertThat((List<?>) inbox.get("list")).hasSize(1);

        // Admin replies and marks resolved
        TourAnnotationReviewRequest rev = new TourAnnotationReviewRequest();
        rev.setStatus("resolved");
        rev.setAdminReply("已替换为浅色白橡木贴面，请刷新确认");
        TourAnnotationView reviewed = annotationService.review(created.id(), rev, admin.userId());
        assertThat(reviewed.status()).isEqualTo("resolved");
        assertThat(reviewed.adminReply()).contains("白橡木");
        assertThat(reviewed.reviewerName()).isEqualTo("管理员");

        // Client can no longer edit or delete after admin started/resolved review (409)
        assertThatThrownBy(() -> annotationService.updateOwn(publishedTourId, created.id(), sampleReq("再改一次"), memberA))
            .isInstanceOf(TourException.class)
            .extracting(e -> ((TourException) e).getStatus()).isEqualTo(409);
        assertThatThrownBy(() -> annotationService.deleteOwn(publishedTourId, created.id(), memberA))
            .isInstanceOf(TourException.class)
            .extracting(e -> ((TourException) e).getStatus()).isEqualTo(409);

        // Published history must survive accidental deletion.
        assertThatThrownBy(() -> tourService.delete(publishedTourId)).isInstanceOf(TourException.class);
        assertThat(Files.exists(stored.path())).isTrue();
        assertThat(annotationService.listForTour(publishedTourId,memberA)).hasSize(1);
    }

    @Test
    void clientCanDeleteOwnOpenAnnotationAndRemovesPhoto() {
        MockMultipartFile photo = new MockMultipartFile("photo", "ref.png", "image/png", TourTestFiles.png());
        TourAnnotationView created = annotationService.create(publishedTourId, sampleReq("临时批注"), photo, memberA);
        StoredAsset stored = annotationService.loadPhoto(publishedTourId, created.id(), memberA);
        assertThat(Files.exists(stored.path())).isTrue();

        annotationService.deleteOwn(publishedTourId, created.id(), memberA);
        assertThat(Files.exists(stored.path())).isFalse();
        assertThat(annotationService.listForTour(publishedTourId, memberA)).isEmpty();
    }

    @Test
    void clientCanAddReplaceAndRemovePhotoWhenEditingOpenAnnotation() {
        TourAnnotationView created = annotationService.create(publishedTourId, sampleReq("初始无图"), null, memberA);
        assertThat(created.hasPhoto()).isFalse();

        // Add photo during edit
        MockMultipartFile firstPhoto = new MockMultipartFile("photo", "p1.png", "image/png", TourTestFiles.png());
        TourAnnotationView withPhoto = annotationService.updateOwn(publishedTourId, created.id(), sampleReq("加上参考图"), firstPhoto, memberA);
        assertThat(withPhoto.hasPhoto()).isTrue();
        Path firstPath = annotationService.loadPhoto(publishedTourId, created.id(), memberA).path();
        assertThat(Files.exists(firstPath)).isTrue();

        // Replace photo during edit (old file cleaned up)
        MockMultipartFile secondPhoto = new MockMultipartFile("photo", "p2.png", "image/png", TourTestFiles.png());
        TourAnnotationView replaced = annotationService.updateOwn(publishedTourId, created.id(), sampleReq("换一张参考图"), secondPhoto, memberA);
        assertThat(replaced.hasPhoto()).isTrue();
        Path secondPath = annotationService.loadPhoto(publishedTourId, created.id(), memberA).path();
        assertThat(secondPath).isNotEqualTo(firstPath);
        assertThat(Files.exists(firstPath)).isFalse();
        assertThat(Files.exists(secondPath)).isTrue();

        // Remove photo during edit
        TourAnnotationCreateRequest removeReq = sampleReq("移除参考图");
        removeReq.setRemovePhoto(true);
        TourAnnotationView removed = annotationService.updateOwn(publishedTourId, created.id(), removeReq, null, memberA);
        assertThat(removed.hasPhoto()).isFalse();
        assertThat(Files.exists(secondPath)).isFalse();
    }
}
