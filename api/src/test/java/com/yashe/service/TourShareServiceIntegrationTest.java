package com.yashe.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.yashe.dto.TourAnnotationCreateRequest;
import com.yashe.dto.TourAnnotationReviewRequest;
import com.yashe.dto.TourAnnotationView;
import com.yashe.dto.TourDetailView;
import com.yashe.dto.TourShareLinkRequest;
import com.yashe.dto.TourShareLinkView;
import com.yashe.dto.TourUpsertRequest;
import com.yashe.service.InteractiveTourService.StoredAsset;
import com.yashe.service.TourAnnotationService.GuestCreatedAnnotation;
import com.yashe.service.TourShareService.SharedTourBundle;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.LocalDateTime;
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
    TourShareService.class,
    TourAnnotationService.class,
    InteractiveTourService.class,
    TourConfigValidator.class,
    TourFileInspector.class,
    JacksonAutoConfiguration.class
})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@TestPropertySource(properties = {
    "spring.datasource.url=jdbc:h2:mem:yashe_share_test;MODE=MySQL;DB_CLOSE_DELAY=-1",
    "spring.sql.init.mode=always",
    "spring.sql.init.schema-locations=classpath:schema-test.sql"
})
class TourShareServiceIntegrationTest {

    @TempDir
    static Path storage;

    @DynamicPropertySource
    static void storageDir(DynamicPropertyRegistry registry) {
        registry.add("app.tour-storage-dir", () -> storage.toString());
    }

    @Autowired
    private TourShareService shareService;

    @Autowired
    private TourAnnotationService annotationService;

    @Autowired
    private InteractiveTourService tourService;

    @Autowired
    private JdbcTemplate jdbc;

    private Long adminId;
    private Long primaryDraftId;
    private Long siblingDraftId;
    private Long unrelatedTourId;

    @BeforeEach
    void setUp() {
        jdbc.execute("DELETE FROM tour_share_links");
        jdbc.execute("DELETE FROM tour_annotations");
        jdbc.execute("DELETE FROM tour_assets");
        jdbc.execute("DELETE FROM interactive_tours");
        jdbc.execute("DELETE FROM user_promos");
        jdbc.execute("DELETE FROM users");

        adminId = insertUser("管理员", "admin@yashe.test", "admin");
        Long memberAId = insertUser("会员A", "a@yashe.test", "member");
        Long memberBId = insertUser("会员B", "b@yashe.test", "member");

        // 会员 B 的无关方案（不能被会员 A 的分享链接越权访问）
        unrelatedTourId = createDraftTour(memberBId, "其他客户方案", "X", TourTestFiles.MINIMAL_CONFIG);

        // 会员 A 的关联草稿方案 B
        siblingDraftId = createDraftTour(memberAId, "Unit 13 方案 B", "B", TourTestFiles.MINIMAL_CONFIG);

        // 会员 A 的主草稿方案 A，引用 siblingDraftId 和 unrelatedTourId（后者应被过滤掉）
        String configWithComparison = TourTestFiles.MINIMAL_CONFIG.replaceFirst(
            "\\{",
            "{\"comparisonTourIds\":[" + siblingDraftId + "," + unrelatedTourId + "],"
        );
        primaryDraftId = createDraftTour(memberAId, "Unit 13 方案 A", "A", configWithComparison);
    }

    private Long insertUser(String name, String email, String role) {
        jdbc.update("INSERT INTO users (name, email, password, role, status, token_version) VALUES (?, ?, 'hash', ?, 1, 0)",
            name, email, role);
        return jdbc.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, email);
    }

    private Long createDraftTour(Long userId, String title, String badge, String configJson) {
        TourUpsertRequest req = new TourUpsertRequest();
        req.setUserId(userId);
        req.setTitle(title);
        req.setBadge(badge);
        req.setSceneType("glb");
        req.setCoverAssetKey("cover.png");
        req.setModelAssetKey("scene.glb");
        req.setSceneConfig(configJson);
        TourDetailView created = tourService.create(req, adminId);
        tourService.uploadAsset(created.id(), new MockMultipartFile("file", "cover.png", "image/png", TourTestFiles.png()), "cover.png");
        tourService.uploadAsset(created.id(), new MockMultipartFile("file", "scene.glb", "model/gltf-binary", TourTestFiles.validGlb()), "scene.glb");
        return created.id();
    }

    private static TourAnnotationCreateRequest sampleAnnotation(String content) {
        TourAnnotationCreateRequest r = new TourAnnotationCreateRequest();
        r.setCategory("layout");
        r.setContent(content);
        r.setPos(new double[]{1.0, 1.2, 2.0});
        r.setCameraPos(new double[]{2.5, 1.6, 3.5});
        r.setCameraTarget(new double[]{1.0, 1.2, 2.0});
        r.setRoomKey("living");
        r.setPovId("sofa");
        r.setIsBird(false);
        r.setLighting("day");
        return r;
    }

    @Test
    void onlyAnUnchangedSceneAutomaticallyCarriesOriginalPins() {
        var link=shareService.upsertShareLink(primaryDraftId,new TourShareLinkRequest(),adminId);
        var token=link.shareToken();
        shareService.createGuestAnnotation(token,primaryDraftId,sampleAnnotation("door"),null);
        var v1=tourService.getAdminDetail(primaryDraftId);
        tourService.publishVersions(List.of(new InteractiveTourService.Release(primaryDraftId,1,v1.draftKey(),"same")),adminId);
        assertThat(shareService.version(token,primaryDraftId,1).userEmail()).isNull();
        assertThat(shareService.listSharedAnnotations(token,primaryDraftId).get(0).placements().get(2)).containsExactly(1,1.2,2);
        tourService.uploadAsset(primaryDraftId,new MockMultipartFile("file","scene.glb","model/gltf-binary",
            TourTestFiles.validGlb()),"scene.glb");
        var v2=tourService.getAdminDetail(primaryDraftId);
        tourService.publishVersions(List.of(new InteractiveTourService.Release(primaryDraftId,2,v2.draftKey(),"model")),adminId);
        assertThat(shareService.listSharedAnnotations(token,primaryDraftId).get(0).placements()).doesNotContainKey(3);
    }

    @Test
    void publishedVersionsPreserveGuestFeedbackAndPinHistory() {
        var link=shareService.upsertShareLink(primaryDraftId,new TourShareLinkRequest(),adminId);
        String token=link.shareToken();
        var guest=shareService.createGuestAnnotation(token,primaryDraftId,sampleAnnotation("door"),null);
        Long ann=guest.annotation().id();
        jdbc.update("DELETE FROM tour_revisions");
        jdbc.update("DELETE FROM tour_comment_origins");
        jdbc.update("UPDATE tour_annotations SET admin_reply='Original reply' WHERE id=?",ann);
        var migration=new TourArchiveMigration(tourService,shareService,jdbc);
        migration.run(null);
        migration.run(null);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM tour_review_events WHERE annotation_id=?",Integer.class,ann)).isOne();
        var v1=shareService.getSharedBundle(token).tour();
        assertThat(v1.revision()).isEqualTo(1);
        var draft=tourService.place(primaryDraftId,ann,new InteractiveTourService.Pin(1,new double[]{2,1,3}));
        assertThat(shareService.listSharedAnnotations(token,primaryDraftId).get(0).placements()).isEmpty();
        var release=new InteractiveTourService.Release(primaryDraftId,1,draft.draftKey(),"Door");
        tourService.publishVersions(List.of(release),adminId);
        assertThatThrownBy(()->tourService.publishVersions(List.of(release),adminId)).isInstanceOf(TourException.class);
        var pinned=shareService.listSharedAnnotations(token,primaryDraftId).get(0);
        assertThat(pinned.originRevision()).isEqualTo(1);
        assertThat(pinned.placements().get(2)).containsExactly(2,1,3);
        assertThat(pinned.pos()).containsExactly(1,1.2,2);
        assertThatThrownBy(()->shareService.createGuestAnnotation(token,primaryDraftId,sampleAnnotation("stale"),null))
            .isInstanceOf(TourException.class);
        assertThatThrownBy(()->shareService.deleteGuestAnnotation(token,primaryDraftId,ann,guest.editToken()))
            .isInstanceOf(TourException.class);
        var req=sampleAnnotation("current");
        req.setRevision(2);
        var created=shareService.createGuestAnnotation(token,primaryDraftId,req,null);
        assertThat(created.annotation().originRevision()).isEqualTo(2);
        assertThat(shareService.version(token,primaryDraftId,1).versions()).hasSize(2);
        assertThatThrownBy(()->shareService.version(token,unrelatedTourId,1)).isInstanceOf(TourException.class);
        var key=tourService.getAdminDetail(primaryDraftId).draftKey();
        var restored=tourService.restore(primaryDraftId,1,new InteractiveTourService.Release(primaryDraftId,2,key,"restore"));
        tourService.publishVersions(List.of(new InteractiveTourService.Release(primaryDraftId,2,restored.draftKey(),"restore")),adminId);
        assertThat(shareService.getSharedBundle(token).tour().revision()).isEqualTo(3);
        assertThat(shareService.listSharedAnnotations(token,primaryDraftId).stream()
            .filter(a->a.id().equals(ann)).findFirst().orElseThrow().placements().get(3)).containsExactly(1,1.2,2);
        assertThat(shareService.listSharedAnnotations(token,primaryDraftId)).hasSize(2);
    }

    @Test
    void shareLinkSupportsDraftSiblingsAssetsAndGuestAnnotations() {
        assertThat(shareService.getShareLink(primaryDraftId)).isNull();

        TourShareLinkRequest createReq = new TourShareLinkRequest();
        createReq.setAllowComments(true);
        createReq.setExpiryDays(30);
        TourShareLinkView created = shareService.upsertShareLink(primaryDraftId, createReq, adminId);
        assertThat(created.shareToken()).hasSizeGreaterThanOrEqualTo(40);
        assertThat(created.allowComments()).isTrue();
        assertThat(created.expired()).isFalse();
        assertThat(created.expiresAt()).isAfter(LocalDateTime.now().plusDays(29));

        // 访客获取主方案 + 同客户关联草稿方案（跨客户方案被过滤）
        SharedTourBundle bundle = shareService.getSharedBundle(created.shareToken());
        assertThat(bundle.tour().id()).isEqualTo(primaryDraftId);
        assertThat(bundle.siblings()).extracting(TourDetailView::id).containsExactly(siblingDraftId);
        assertThat(bundle.allowComments()).isTrue();

        // 访客可加载主方案和关联方案素材，不能越权加载无关方案素材
        StoredAsset primaryAsset = shareService.loadSharedAsset(created.shareToken(), primaryDraftId, "cover.png");
        assertThat(Files.isRegularFile(primaryAsset.path())).isTrue();
        StoredAsset siblingAsset = shareService.loadSharedAsset(created.shareToken(), siblingDraftId, "scene.glb");
        assertThat(Files.isRegularFile(siblingAsset.path())).isTrue();
        assertThatThrownBy(() -> shareService.loadSharedAsset(created.shareToken(), unrelatedTourId, "cover.png"))
            .isInstanceOf(TourException.class)
            .extracting("status")
            .isEqualTo(404);

        // 访客在关联方案上提交带图批注，显示为「访客」并出现在后台审阅列表
        MockMultipartFile photo = new MockMultipartFile("photo", "ref.png", "image/png", TourTestFiles.png());
        GuestCreatedAnnotation guestCreated = shareService.createGuestAnnotation(
            created.shareToken(), siblingDraftId, sampleAnnotation("建议这里加一盏壁灯"), photo
        );
        TourAnnotationView guestAnn = guestCreated.annotation();
        String editToken = guestCreated.editToken();
        assertThat(editToken).hasSizeGreaterThanOrEqualTo(30);
        assertThat(guestAnn.userId()).isNull();
        assertThat(guestAnn.userName()).isEqualTo("访客");
        assertThat(guestAnn.hasPhoto()).isTrue();

        List<TourAnnotationView> listed = shareService.listSharedAnnotations(created.shareToken(), siblingDraftId);
        assertThat(listed).hasSize(1);
        assertThat(listed.get(0).userName()).isEqualTo("访客");

        StoredAsset loadedPhoto = shareService.loadSharedAnnotationPhoto(created.shareToken(), siblingDraftId, guestAnn.id());
        assertThat(Files.isRegularFile(loadedPhoto.path())).isTrue();

        // 错误的 editToken 不能编辑或删除
        TourAnnotationCreateRequest editReq = new TourAnnotationCreateRequest();
        editReq.setContent("修改后的批注内容");
        editReq.setCategory("lighting");
        editReq.setRemovePhoto(true);
        assertThatThrownBy(() -> shareService.updateGuestAnnotation(
            created.shareToken(), siblingDraftId, guestAnn.id(), "wrong-token", editReq, null
        ))
            .isInstanceOf(TourException.class)
            .extracting("status")
            .isEqualTo(403);
        assertThatThrownBy(() -> shareService.deleteGuestAnnotation(
            created.shareToken(), siblingDraftId, guestAnn.id(), null
        ))
            .isInstanceOf(TourException.class)
            .extracting("status")
            .isEqualTo(403);

        // 持原 editToken 可修改内容与移除图片
        TourAnnotationView updatedAnn = shareService.updateGuestAnnotation(
            created.shareToken(), siblingDraftId, guestAnn.id(), editToken, editReq, null
        );
        assertThat(updatedAnn.content()).isEqualTo("修改后的批注内容");
        assertThat(updatedAnn.category()).isEqualTo("lighting");
        assertThat(updatedAnn.hasPhoto()).isFalse();

        // 管理员开始处理后，访客无法再修改或删除（409）
        TourAnnotationReviewRequest reviewReq = new TourAnnotationReviewRequest();
        reviewReq.setStatus("in_progress");
        reviewReq.setAdminReply("已收到，正在调整");
        annotationService.review(guestAnn.id(), reviewReq, adminId);
        assertThatThrownBy(() -> shareService.updateGuestAnnotation(
            created.shareToken(), siblingDraftId, guestAnn.id(), editToken, editReq, null
        ))
            .isInstanceOf(TourException.class)
            .extracting("status")
            .isEqualTo(409);
        assertThatThrownBy(() -> shareService.deleteGuestAnnotation(
            created.shareToken(), siblingDraftId, guestAnn.id(), editToken
        ))
            .isInstanceOf(TourException.class)
            .extracting("status")
            .isEqualTo(409);

        // 访客新建一条 open 批注后可持原 editToken 删除
        GuestCreatedAnnotation removable = shareService.createGuestAnnotation(
            created.shareToken(), siblingDraftId, sampleAnnotation("临时批注"), null
        );
        shareService.deleteGuestAnnotation(created.shareToken(), siblingDraftId, removable.annotation().id(), removable.editToken());
        assertThat(shareService.listSharedAnnotations(created.shareToken(), siblingDraftId)).hasSize(1);

        Map<String, Object> adminInbox = annotationService.listAdmin(null, siblingDraftId, null, null, 1, 20);
        @SuppressWarnings("unchecked")
        List<TourAnnotationView> adminList = (List<TourAnnotationView>) adminInbox.get("list");
        assertThat(adminList).hasSize(1);
        assertThat(adminList.get(0).userName()).isEqualTo("访客");
    }

    @Test
    void disallowCommentsRegenerateExpiryAndRevokeEnforced() {
        TourShareLinkRequest req = new TourShareLinkRequest();
        req.setAllowComments(false);
        req.setExpiryDays(null);
        TourShareLinkView link = shareService.upsertShareLink(primaryDraftId, req, adminId);
        assertThat(link.allowComments()).isFalse();
        assertThat(link.expiresAt()).isNull();

        // 禁止批注时提交返回 403
        assertThatThrownBy(() -> shareService.createGuestAnnotation(
            link.shareToken(), primaryDraftId, sampleAnnotation("尝试留言"), null
        ))
            .isInstanceOf(TourException.class)
            .extracting("status")
            .isEqualTo(403);

        // 重置链接后旧 token 失效、新 token 有效
        String oldToken = link.shareToken();
        TourShareLinkRequest regen = new TourShareLinkRequest();
        regen.setAllowComments(true);
        regen.setExpiryDays(7);
        regen.setRegenerate(true);
        TourShareLinkView updated = shareService.upsertShareLink(primaryDraftId, regen, adminId);
        assertThat(updated.shareToken()).isNotEqualTo(oldToken);

        assertThatThrownBy(() -> shareService.getSharedBundle(oldToken))
            .isInstanceOf(TourException.class)
            .extracting("status")
            .isEqualTo(404);
        assertThat(shareService.getSharedBundle(updated.shareToken()).tour().id()).isEqualTo(primaryDraftId);

        // 过期后返回 404
        jdbc.update("UPDATE tour_share_links SET expires_at = ? WHERE tour_id = ?",
            Timestamp.valueOf(LocalDateTime.now().minusMinutes(5)), primaryDraftId);
        assertThat(shareService.getShareLink(primaryDraftId).expired()).isTrue();
        assertThatThrownBy(() -> shareService.getSharedBundle(updated.shareToken()))
            .isInstanceOf(TourException.class)
            .extracting("status")
            .isEqualTo(404);

        // 撤销后删除记录
        shareService.revokeShareLink(primaryDraftId);
        assertThat(shareService.getShareLink(primaryDraftId)).isNull();
    }
}
