package com.yashe.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.yashe.dto.TourDetailView;
import com.yashe.dto.TourZipImportReport;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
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
    TourZipImportService.class,
    InteractiveTourService.class,
    TourConfigValidator.class,
    TourFileInspector.class,
    JacksonAutoConfiguration.class
})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@TestPropertySource(properties = {
    "spring.datasource.url=jdbc:h2:mem:yashe_zip_import_test;MODE=MySQL;DB_CLOSE_DELAY=-1",
    "spring.sql.init.mode=always",
    "spring.sql.init.schema-locations=classpath:schema-test.sql"
})
class TourZipImportServiceIntegrationTest {

    @TempDir
    static Path storage;

    @DynamicPropertySource
    static void storageDir(DynamicPropertyRegistry registry) {
        registry.add("app.tour-storage-dir", () -> storage.toString());
    }

    @Autowired
    private TourZipImportService zipImportService;

    @Autowired
    private InteractiveTourService tourService;

    @Autowired
    private JdbcTemplate jdbc;

    private Long adminId;
    private Long memberId;

    private static final String PROCEDURAL_PLAN = """
        {"version":1,
         "rooms":[{"key":"overview","label":"全景"}],
         "povs":{"overview":[{"id":"bird","name":"鸟瞰","pos":[5,9,12],"target":[1,0,3],"isBird":true}]},
         "roomPhotos":[{"assetKey":"living.png","label":"客厅实景","room":"overview"}],
         "geometry":{"units":"mm","shared":[{"type":"box","bounds":[0,0,1000,1000,0,100],"mat":"floor"}],
                     "furnishings":[{"model":"custom_sofa.glb","position":[500,0,500]}]}}
        """;

    @BeforeEach
    void setUp() {
        jdbc.execute("DELETE FROM tour_assets");
        jdbc.execute("DELETE FROM interactive_tours");
        jdbc.execute("DELETE FROM user_promos");
        jdbc.execute("DELETE FROM users");
        adminId = insertUser("管理员", "admin@yashe.test", "admin");
        memberId = insertUser("会员", "member@yashe.test", "member");
    }

    private Long insertUser(String name, String email, String role) {
        jdbc.update("INSERT INTO users (name, email, password, role, status, token_version) VALUES (?, ?, 'hash', ?, 1, 0)",
            name, email, role);
        return jdbc.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, email);
    }

    private static MockMultipartFile zipOf(Map<String, byte[]> files) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {
            for (Map.Entry<String, byte[]> e : files.entrySet()) {
                zos.putNextEntry(new ZipEntry(e.getKey()));
                zos.write(e.getValue());
                zos.closeEntry();
            }
        }
        return new MockMultipartFile("file", "project.zip", "application/zip", baos.toByteArray());
    }

    @Test
    void dryRunAndImportThreePlansWithSharedAssetsAndCrossLinks() throws Exception {
        String manifest = """
            {"version":1,"projectName":"Unit 13","plans":[
              {"key":"planA","file":"plans/a.json","title":"方案 A","badge":"A","sceneType":"procedural","cover":"images/living.png"},
              {"key":"planB","file":"plans/b.json","title":"方案 B","badge":"B","sceneType":"procedural","cover":"images/living.png"},
              {"key":"planC","file":"plans/c.json","title":"方案 C","badge":"C","sceneType":"procedural","cover":"images/living.png"}
            ]}
            """;
        Map<String, byte[]> files = new LinkedHashMap<>();
        // Wrapped in a single top-level folder (macOS Finder style) to verify prefix stripping
        files.put("Unit13/manifest.json", manifest.getBytes(StandardCharsets.UTF_8));
        files.put("Unit13/plans/a.json", PROCEDURAL_PLAN.getBytes(StandardCharsets.UTF_8));
        files.put("Unit13/plans/b.json", PROCEDURAL_PLAN.getBytes(StandardCharsets.UTF_8));
        files.put("Unit13/plans/c.json", PROCEDURAL_PLAN.getBytes(StandardCharsets.UTF_8));
        files.put("Unit13/images/living.png", TourTestFiles.png());
        files.put("Unit13/models/custom_sofa.glb", TourTestFiles.validGlb());
        MockMultipartFile zip = zipOf(files);

        // 1. Dry-run validates without creating DB rows
        TourZipImportReport dry = zipImportService.importZip(zip, memberId, true, adminId);
        assertThat(dry.valid()).isTrue();
        assertThat(dry.dryRun()).isTrue();
        assertThat(dry.projectName()).isEqualTo("Unit 13");
        assertThat(dry.plans()).hasSize(3);
        assertThat(dry.createdTours()).isEmpty();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM interactive_tours", Integer.class)).isZero();

        // 2. Real import creates 3 drafts, stores assets, and cross-links comparisonTourIds
        TourZipImportReport imported = zipImportService.importZip(zip, memberId, false, adminId);
        assertThat(imported.valid()).isTrue();
        assertThat(imported.createdTours()).hasSize(3);

        List<Long> ids = imported.createdTours().stream().map(TourDetailView::id).toList();
        for (TourDetailView detail : imported.createdTours()) {
            assertThat(detail.status()).isEqualTo(0);
            assertThat(detail.assets()).hasSize(2);
            JsonNode cmpIds = detail.sceneConfig().path("comparisonTourIds");
            assertThat(cmpIds.isArray()).isTrue();
            assertThat(cmpIds).hasSize(2);
            List<Long> expectedSiblings = ids.stream().filter(id -> !id.equals(detail.id())).toList();
            assertThat(List.of(cmpIds.get(0).asLong(), cmpIds.get(1).asLong())).containsExactlyElementsOf(expectedSiblings);
            // Each draft should also pass publish validation immediately
            tourService.updateStatus(detail.id(), 1);
        }
        var mapping = new LinkedHashMap<String, InteractiveTourService.Release>();
        for (int i=0; i<ids.size(); i++) {
            var detail = tourService.getAdminDetail(ids.get(i));
            mapping.put("plan"+"ABC".charAt(i), new InteractiveTourService.Release(detail.id(),1,detail.draftKey(),"update"));
        }
        var staged = zipImportService.stage(zip,memberId,false,adminId,mapping);
        assertThat(staged.valid()).isTrue();
        assertThat(staged.createdTours()).hasSize(3);
        var batch = ids.stream().map(id -> new InteractiveTourService.Release(id,1,
            tourService.getAdminDetail(id).draftKey(),"update")).toList();
        var stale = new InteractiveTourService.Release(ids.get(2),1,"stale","update");
        assertThatThrownBy(() -> tourService.publishVersions(List.of(batch.get(0),batch.get(1),stale),adminId))
            .isInstanceOf(TourException.class);
        assertThat(jdbc.queryForObject("SELECT MAX(rev) FROM tour_revisions",Integer.class)).isOne();
        tourService.publishVersions(batch,adminId);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM tour_revisions WHERE rev=2",Integer.class)).isEqualTo(3);
        assertThat(jdbc.queryForObject("""
            SELECT COUNT(*) FROM tour_revision_assets a JOIN tour_revision_assets b
            ON a.tour_id=b.tour_id AND a.asset_key=b.asset_key
            WHERE a.rev=1 AND b.rev=2 AND a.stored_name<>b.stored_name
            """,Integer.class)).isEqualTo(6);
    }

    @Test
    void missingAssetReportsErrorAndDoesNotPersist() throws Exception {
        String manifest = """
            {"version":1,"projectName":"Broken","plans":[
              {"key":"planA","file":"plans/a.json","title":"方案 A","sceneType":"procedural","cover":"images/missing.png"}
            ]}
            """;
        Map<String, byte[]> files = new LinkedHashMap<>();
        files.put("manifest.json", manifest.getBytes(StandardCharsets.UTF_8));
        files.put("plans/a.json", PROCEDURAL_PLAN.getBytes(StandardCharsets.UTF_8));

        TourZipImportReport report = zipImportService.importZip(zipOf(files), memberId, false, adminId);
        assertThat(report.valid()).isFalse();
        assertThat(report.plans().get(0).errors()).anyMatch(e -> e.contains("missing.png"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM interactive_tours", Integer.class)).isZero();
    }

    @Test
    void zipSlipEntryIsRejected() throws Exception {
        Map<String, byte[]> files = new LinkedHashMap<>();
        files.put("../evil.txt", "boom".getBytes(StandardCharsets.UTF_8));
        MockMultipartFile zip = zipOf(files);
        assertThatThrownBy(() -> zipImportService.importZip(zip, memberId, true, adminId))
            .isInstanceOf(TourException.class)
            .hasMessageContaining("非法路径");
    }
}
