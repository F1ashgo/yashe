package com.yashe.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.yashe.config.AuthenticatedUser;
import com.yashe.dto.TourAssetView;
import com.yashe.dto.TourDetailView;
import com.yashe.dto.TourUpsertRequest;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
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
@Import({InteractiveTourService.class, TourConfigValidator.class, TourFileInspector.class, JacksonAutoConfiguration.class})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@TestPropertySource(properties = {
    "spring.datasource.url=jdbc:h2:mem:yashe_tour_test;MODE=MySQL;DB_CLOSE_DELAY=-1",
    "spring.sql.init.mode=always",
    "spring.sql.init.schema-locations=classpath:schema-test.sql"
})
class InteractiveTourServiceIntegrationTest {

    @TempDir
    static Path storage;

    @DynamicPropertySource
    static void storageDir(DynamicPropertyRegistry registry) {
        registry.add("app.tour-storage-dir", () -> storage.toString());
    }

    @Autowired
    private InteractiveTourService service;

    @Autowired
    private JdbcTemplate jdbc;

    private Long adminId;
    private Long memberAId;
    private Long memberBId;
    private AuthenticatedUser admin;
    private AuthenticatedUser memberA;
    private AuthenticatedUser memberB;

    @BeforeEach
    void setUp() {
        jdbc.execute("DELETE FROM tour_assets");
        jdbc.execute("DELETE FROM interactive_tours");
        jdbc.execute("DELETE FROM user_promos");
        jdbc.execute("DELETE FROM users");
        adminId = insertUser("管理员", "admin@yashe.test", "admin");
        memberAId = insertUser("会员A", "a@yashe.test", "member");
        memberBId = insertUser("会员B", "b@yashe.test", "member");
        admin = new AuthenticatedUser(adminId, "admin@yashe.test", "admin", 0);
        memberA = new AuthenticatedUser(memberAId, "a@yashe.test", "member", 0);
        memberB = new AuthenticatedUser(memberBId, "b@yashe.test", "member", 0);
    }

    private Long insertUser(String name, String email, String role) {
        jdbc.update("INSERT INTO users (name, email, password, role, status, token_version) VALUES (?, ?, 'hash', ?, 1, 0)",
            name, email, role);
        return jdbc.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, email);
    }

    private TourUpsertRequest request(Long userId, String config) {
        TourUpsertRequest r = new TourUpsertRequest();
        r.setUserId(userId);
        r.setTitle("Unit 13 测试方案");
        r.setSubtitle("方案 A");
        r.setSceneConfig(config);
        return r;
    }

    private TourDetailView draftForA() {
        return service.create(request(memberAId, TourTestFiles.MINIMAL_CONFIG), adminId);
    }

    private TourAssetView upload(Long tourId, String name, byte[] bytes, String key) {
        return service.uploadAsset(tourId, new MockMultipartFile("file", name, "application/octet-stream", bytes), key);
    }

    private void makePublishable(TourDetailView tour) {
        upload(tour.id(), "model.glb", TourTestFiles.validGlb(), null);
        upload(tour.id(), "cover.png", TourTestFiles.png(), null);
        TourUpsertRequest r = request(memberAId, TourTestFiles.MINIMAL_CONFIG);
        r.setModelAssetKey("model.glb");
        r.setCoverAssetKey("cover.png");
        service.update(tour.id(), r);
    }

    @Test
    void createRejectsInvalidConfigAndUnknownUser() {
        assertThatThrownBy(() -> service.create(request(memberAId, "{not json"), adminId))
            .isInstanceOf(TourException.class).hasMessageContaining("JSON");
        assertThatThrownBy(() -> service.create(request(memberAId, "{\"version\":1}"), adminId))
            .isInstanceOf(TourException.class).hasMessageContaining("rooms");
        assertThatThrownBy(() -> service.create(request(999_999L, TourTestFiles.MINIMAL_CONFIG), adminId))
            .isInstanceOf(TourException.class).hasMessageContaining("会员不存在");
    }

    @Test
    void draftIsHiddenFromOwnerButVisibleToAdmin() {
        TourDetailView tour = draftForA();
        assertThat(tour.status()).isEqualTo(0);
        assertThat(service.listMine(memberAId)).isEmpty();
        assertThatThrownBy(() -> service.getViewable(tour.id(), memberA))
            .isInstanceOf(TourException.class).extracting("status").isEqualTo(404);
        assertThat(service.getViewable(tour.id(), admin).title()).isEqualTo("Unit 13 测试方案");
    }

    @Test
    void publishRequiresModelCoverAndReferencedPhotos() {
        TourDetailView tour = service.create(request(memberAId, TourTestFiles.CONFIG_WITH_PHOTO), adminId);
        assertThatThrownBy(() -> service.updateStatus(tour.id(), 1))
            .isInstanceOf(TourException.class)
            .hasMessageContaining("3D 模型")
            .hasMessageContaining("封面")
            .hasMessageContaining("living.png");

        upload(tour.id(), "model.glb", TourTestFiles.validGlb(), null);
        upload(tour.id(), "cover.png", TourTestFiles.png(), null);
        upload(tour.id(), "photo.png", TourTestFiles.png(), "living.png");
        TourUpsertRequest r = request(memberAId, TourTestFiles.CONFIG_WITH_PHOTO);
        r.setModelAssetKey("model.glb");
        r.setCoverAssetKey("cover.png");
        service.update(tour.id(), r);

        service.updateStatus(tour.id(), 1);
        assertThat(service.listMine(memberAId)).hasSize(1);
    }

    @Test
    void publishedTourIsVisibleOnlyToOwner() {
        TourDetailView tour = draftForA();
        makePublishable(tour);
        service.updateStatus(tour.id(), 1);

        assertThat(service.getViewable(tour.id(), memberA).id()).isEqualTo(tour.id());
        assertThat(service.loadAsset(tour.id(), "model.glb", memberA).contentType()).isEqualTo("model/gltf-binary");
        assertThatThrownBy(() -> service.getViewable(tour.id(), memberB))
            .isInstanceOf(TourException.class).extracting("status").isEqualTo(404);
        assertThatThrownBy(() -> service.loadAsset(tour.id(), "model.glb", memberB))
            .isInstanceOf(TourException.class).extracting("status").isEqualTo(404);
        assertThat(service.listMine(memberBId)).isEmpty();
    }

    @Test
    void imagesAreStoredByteForByte() throws Exception {
        TourDetailView tour = draftForA();
        byte[] png = TourTestFiles.png();
        upload(tour.id(), "render.png", png, null);
        Path stored = service.loadAsset(tour.id(), "render.png", admin).path();
        assertThat(Files.readAllBytes(stored)).isEqualTo(png);
    }

    @Test
    void uploadRejectsBadFilesAndKeys() {
        TourDetailView tour = draftForA();
        assertThatThrownBy(() -> upload(tour.id(), "evil.html", "<script>".getBytes(), null))
            .isInstanceOf(TourException.class).extracting("status").isEqualTo(400);
        assertThatThrownBy(() -> upload(tour.id(), "fake.glb", "not a model at all!".getBytes(), null))
            .isInstanceOf(TourException.class).extracting("status").isEqualTo(400);
        assertThatThrownBy(() -> upload(tour.id(), "a.png", TourTestFiles.png(), "../../etc/passwd"))
            .isInstanceOf(TourException.class).extracting("status").isEqualTo(400);
        byte[] big = Arrays.copyOf(TourTestFiles.png(), (int) InteractiveTourService.MAX_IMAGE_BYTES + 1);
        assertThatThrownBy(() -> upload(tour.id(), "big.png", big, null))
            .isInstanceOf(TourException.class).extracting("status").isEqualTo(413);
        // 失败的上传不会在目录中残留文件
        assertThat(service.getAdminDetail(tour.id()).assets()).isEmpty();
    }

    @Test
    void nonAsciiFilenamesGetUniqueKeys() {
        TourDetailView tour = draftForA();
        TourAssetView a = upload(tour.id(), "客厅.png", TourTestFiles.png(), null);
        TourAssetView b = upload(tour.id(), "卧室.png", TourTestFiles.png(), null);
        assertThat(a.assetKey()).startsWith("img-").endsWith(".png");
        assertThat(a.assetKey()).isNotEqualTo(b.assetKey());
    }

    @Test
    void replacingAssetKeyRemovesOldFile() throws Exception {
        TourDetailView tour = draftForA();
        upload(tour.id(), "render.png", TourTestFiles.png(), null);
        Path first = service.loadAsset(tour.id(), "render.png", admin).path();
        upload(tour.id(), "render.png", TourTestFiles.png(), null);
        Path second = service.loadAsset(tour.id(), "render.png", admin).path();
        assertThat(second).isNotEqualTo(first);
        assertThat(Files.exists(first)).isFalse();
        assertThat(service.getAdminDetail(tour.id()).assets()).hasSize(1);
    }

    @Test
    void cannotDeleteAssetInUseByPublishedTour() {
        TourDetailView tour = draftForA();
        makePublishable(tour);
        service.updateStatus(tour.id(), 1);
        Long modelId = service.getAdminDetail(tour.id()).assets().stream()
            .filter(a -> a.assetKey().equals("model.glb")).findFirst().orElseThrow().id();
        assertThatThrownBy(() -> service.deleteAsset(tour.id(), modelId))
            .isInstanceOf(TourException.class).extracting("status").isEqualTo(409);

        service.updateStatus(tour.id(), 0);
        service.deleteAsset(tour.id(), modelId);
        assertThat(service.getAdminDetail(tour.id()).assets()).hasSize(1);
    }

    @Test
    void deleteRemovesRowsAndDirectory() {
        TourDetailView tour = draftForA();
        upload(tour.id(), "render.png", TourTestFiles.png(), null);
        Path dir = service.tourDir(tour.id());
        assertThat(Files.isDirectory(dir)).isTrue();

        service.delete(tour.id());

        assertThat(Files.exists(dir)).isFalse();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM tour_assets", Integer.class)).isZero();
        assertThatThrownBy(() -> service.getAdminDetail(tour.id())).isInstanceOf(TourException.class);
    }

    @Test
    void adminListFiltersByUserAndStatus() {
        draftForA();
        service.create(request(memberBId, TourTestFiles.MINIMAL_CONFIG), adminId);
        assertThat(service.listAdmin(memberAId, null, "", 1, 20).get("total")).isEqualTo(1);
        assertThat(service.listAdmin(null, 0, "", 1, 20).get("total")).isEqualTo(2);
        assertThat(service.listAdmin(null, 1, "", 1, 20).get("total")).isEqualTo(0);
        assertThat(service.listAdmin(null, null, "b@yashe", 1, 20).get("total")).isEqualTo(1);
    }

    @Test
    void proceduralTourPublishesWithoutGlbModel() {
        String proceduralConfig = """
            {"version":1,
             "rooms":[{"key":"overview","label":"全景"}],
             "povs":{"overview":[{"id":"bird","name":"鸟瞰","pos":[5,9,12],"target":[1,0,3],"isBird":true}]},
             "geometry":{"units":"mm","shared":[{"type":"box","bounds":[0,0,2000,2000,-180,0],"mat":"floorTile"}]}}
            """;
        TourUpsertRequest req = request(memberAId, proceduralConfig);
        req.setSceneType("procedural");
        TourDetailView tour = service.create(req, adminId);

        // 缺少封面时不能发布，但不需要 .glb
        assertThatThrownBy(() -> service.updateStatus(tour.id(), 1))
            .isInstanceOf(TourException.class)
            .hasMessageContaining("封面")
            .hasMessageNotContaining("3D 模型");

        upload(tour.id(), "cover.png", TourTestFiles.png(), null);
        req.setCoverAssetKey("cover.png");
        service.update(tour.id(), req);
        service.updateStatus(tour.id(), 1);
        assertThat(service.listMine(memberAId)).hasSize(1);
    }

    @Test
    void proceduralTourWithoutGeometryCannotPublish() {
        TourUpsertRequest req = request(memberAId, TourTestFiles.MINIMAL_CONFIG);
        req.setSceneType("procedural");
        TourDetailView tour = service.create(req, adminId);
        upload(tour.id(), "cover.png", TourTestFiles.png(), null);
        req.setCoverAssetKey("cover.png");
        service.update(tour.id(), req);

        assertThatThrownBy(() -> service.updateStatus(tour.id(), 1))
            .isInstanceOf(TourException.class)
            .hasMessageContaining("geometry.shared");
    }
}
