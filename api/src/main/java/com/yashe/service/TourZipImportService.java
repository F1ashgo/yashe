package com.yashe.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.yashe.dto.TourDetailView;
import com.yashe.dto.TourZipImportReport;
import com.yashe.dto.TourZipImportReport.PlanReport;
import com.yashe.entity.InteractiveTour;
import com.yashe.entity.TourAsset;
import com.yashe.mapper.InteractiveTourMapper;
import com.yashe.mapper.TourAssetMapper;
import com.yashe.mapper.UserMapper;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * 后台 3D 方案 ZIP 导入服务：一次上传一个项目包，支持任意数量方案（1..N），
 * 自动校验 manifest / 场景 JSON / 图片与 GLB 模型、创建草稿并互相关联多方案对比。
 */
@Service
public class TourZipImportService {
    private static final Logger LOG = LoggerFactory.getLogger(TourZipImportService.class);

    public static final long MAX_ZIP_BYTES = 150L * 1024 * 1024;
    public static final long MAX_UNCOMPRESSED_BYTES = 250L * 1024 * 1024;
    public static final int MAX_ENTRIES = 200;
    public static final int MAX_PLANS = 20;

    private static final Pattern ASSET_KEY = Pattern.compile("^[A-Za-z0-9._-]{1,120}$");
    private static final Set<String> IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp");
    private static final Set<String> SCENE_TYPES = Set.of("glb", "procedural", "hybrid");

    private final InteractiveTourMapper tourMapper;
    private final TourAssetMapper assetMapper;
    private final UserMapper userMapper;
    private final TourConfigValidator configValidator;
    private final TourFileInspector fileInspector;
    private final InteractiveTourService tourService;
    private final ObjectMapper objectMapper;
    private final Path storageRoot;

    public TourZipImportService(
        InteractiveTourMapper tourMapper,
        TourAssetMapper assetMapper,
        UserMapper userMapper,
        TourConfigValidator configValidator,
        TourFileInspector fileInspector,
        InteractiveTourService tourService,
        ObjectMapper objectMapper,
        @Value("${app.tour-storage-dir:./private-tours}") String storageDir
    ) {
        this.tourMapper = tourMapper;
        this.assetMapper = assetMapper;
        this.userMapper = userMapper;
        this.configValidator = configValidator;
        this.fileInspector = fileInspector;
        this.tourService = tourService;
        this.objectMapper = objectMapper;
        this.storageRoot = Paths.get(storageDir).toAbsolutePath().normalize();
    }

    private record ValidatedAsset(
        String assetKey,
        String originalName,
        String assetType,
        String contentType,
        String storedExt,
        Path sourcePath,
        long size
    ) {}

    private record PreparedPlan(
        String key,
        String file,
        String title,
        String subtitle,
        String badge,
        String sceneType,
        String coverAssetKey,
        String modelAssetKey,
        ObjectNode sceneConfig,
        Map<String, ValidatedAsset> assets,
        List<String> errors,
        List<String> warnings
    ) {}

    /**
     * 校验或导入 ZIP 方案包。
     * dryRun=true 时只校验不写库/磁盘；dryRun=false 时在事务中创建全部草稿并关联多方案对比。
     */
    @Transactional
    public TourZipImportReport importZip(MultipartFile file, Long userId, boolean dryRun, Long adminId) {
        return stage(file,userId,dryRun,adminId,Map.of());
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public TourZipImportReport stage(MultipartFile file, Long userId, boolean dryRun, Long adminId,
            Map<String,InteractiveTourService.Release> targets) {
        if (file == null || file.isEmpty()) throw new TourException(400, "请选择要上传的 ZIP 方案包");
        if (file.getSize() > MAX_ZIP_BYTES) throw new TourException(413, "ZIP 方案包不能超过 150MB");
        if (userId == null || userMapper.findById(userId) == null) {
            throw new TourException(400, "所属会员不存在");
        }

        Path tempDir = null;
        List<Path> createdDirs = new ArrayList<>();
        try {
            Files.createDirectories(storageRoot);
            tempDir = Files.createTempDirectory(storageRoot, ".zip-import-");

            Map<String, Path> entries = extractZipSafely(file, tempDir);
            entries = stripSingleRootFolder(entries);

            List<String> globalErrors = new ArrayList<>();
            List<String> globalWarnings = new ArrayList<>();

            Path manifestPath = entries.get("manifest.json");
            if (manifestPath == null) {
                globalErrors.add("ZIP 缺少根目录 manifest.json");
                return new TourZipImportReport(dryRun, false, null, List.of(), globalErrors, globalWarnings, List.of());
            }

            JsonNode manifest;
            try {
                manifest = objectMapper.readTree(Files.readString(manifestPath, StandardCharsets.UTF_8));
            } catch (IOException e) {
                globalErrors.add("manifest.json 不是有效的 JSON：" + e.getMessage());
                return new TourZipImportReport(dryRun, false, null, List.of(), globalErrors, globalWarnings, List.of());
            }

            if (!manifest.isObject()) {
                globalErrors.add("manifest.json 必须是 JSON 对象");
                return new TourZipImportReport(dryRun, false, null, List.of(), globalErrors, globalWarnings, List.of());
            }
            if (!manifest.path("version").isInt() || manifest.path("version").asInt() != 1) {
                globalErrors.add("manifest.json 的 version 必须为 1");
            }
            String projectName = blankToNull(manifest.path("projectName").asText(null));

            JsonNode plansNode = manifest.path("plans");
            if (!plansNode.isArray() || plansNode.isEmpty()) {
                globalErrors.add("manifest.json 的 plans 必须是非空数组");
                return new TourZipImportReport(dryRun, false, projectName, List.of(), globalErrors, globalWarnings, List.of());
            }
            if (plansNode.size() > MAX_PLANS) {
                globalErrors.add("单个 ZIP 最多支持 " + MAX_PLANS + " 套方案");
                return new TourZipImportReport(dryRun, false, projectName, List.of(), globalErrors, globalWarnings, List.of());
            }

            // Build lookup maps for assets by normalized path and by basename inside images/covers/models
            Map<String, Path> imageByName = new HashMap<>();
            Map<String, Path> modelByName = new HashMap<>();
            for (Map.Entry<String, Path> entry : entries.entrySet()) {
                String rel = entry.getKey();
                String base = baseName(rel);
                String ext = extension(base);
                if (IMAGE_EXTENSIONS.contains(ext)) {
                    imageByName.putIfAbsent(base, entry.getValue());
                } else if ("glb".equals(ext)) {
                    modelByName.putIfAbsent(base, entry.getValue());
                }
            }

            // Cache validated files so shared images/models across multiple plans are only inspected once
            Map<Path, ValidatedAsset> inspectionCache = new HashMap<>();
            List<PreparedPlan> preparedPlans = new ArrayList<>();
            Set<String> seenKeys = new LinkedHashSet<>();

            for (int i = 0; i < plansNode.size(); i++) {
                JsonNode pNode = plansNode.get(i);
                preparedPlans.add(preparePlan(i, pNode, entries, imageByName, modelByName, inspectionCache, seenKeys));
            }

            boolean allValid = globalErrors.isEmpty() && preparedPlans.stream().allMatch(p -> p.errors().isEmpty());

            if (dryRun || !allValid) {
                List<PlanReport> reports = preparedPlans.stream().map(p -> toReport(p, null)).toList();
                return new TourZipImportReport(dryRun, allValid, projectName, reports, globalErrors, globalWarnings, List.of());
            }

            if (!targets.isEmpty()) {
                if (!targets.keySet().equals(seenKeys) || targets.values().stream().map(t->t.id()).distinct().count()!=targets.size())
                    throw new TourException(400,"请为每套方案指定不同的原方案");
                for (var target:targets.values().stream().sorted(Comparator.comparingLong(t->t.id())).toList()) {
                    tourService.checkDraft(target.id(),target.base(),target.draftKey());
                    if (!tourMapper.findById(target.id()).getUserId().equals(userId))
                        throw new TourException(400,"不可跨会员修订");
                }
            }
            // Existing IDs retain ownership, comparison links, share tokens and annotations.
            List<InteractiveTour> createdEntities = new ArrayList<>();
            for (PreparedPlan plan : preparedPlans) {
                InteractiveTour tour = new InteractiveTour();
                tour.setUserId(userId);
                tour.setTitle(plan.title());
                tour.setSubtitle(plan.subtitle());
                tour.setBadge(plan.badge());
                tour.setCoverAssetKey(plan.coverAssetKey());
                tour.setModelAssetKey(plan.modelAssetKey());
                tour.setSceneType(plan.sceneType());
                tour.setSceneConfig(objectMapper.writeValueAsString(plan.sceneConfig()));
                tour.setStatus(0);
                tour.setCreatedBy(adminId);
                if (targets.isEmpty()) tourMapper.insert(tour);
                else {
                    Long id=targets.get(plan.key()).id();
                    tour.setId(id);
                    var previous=objectMapper.readTree(tourMapper.findById(id).getSceneConfig());
                    ObjectNode cfg=plan.sceneConfig().deepCopy();
                    for (String key:List.of("comparisonTourId","comparisonTourIds")) {
                        cfg.remove(key);
                        if (previous.has(key)) cfg.set(key,previous.get(key));
                    }
                    tour.setSceneConfig(objectMapper.writeValueAsString(cfg));
                    tourMapper.update(tour);
                    tourService.clearDraftPins(id);
                    tourService.clearDraftAssets(id);
                }
                createdEntities.add(tour);

                Path tourDir = tourService.tourDir(tour.getId());
                Files.createDirectories(tourDir);
                if (targets.isEmpty()) createdDirs.add(tourDir);

                for (ValidatedAsset asset : plan.assets().values()) {
                    String storedName = UUID.randomUUID() + "." + asset.storedExt();
                    Path target = tourDir.resolve(storedName);
                    if (!targets.isEmpty()) {
                        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                            new org.springframework.transaction.support.TransactionSynchronization() {
                                public void afterCompletion(int status) {
                                    if (status==STATUS_ROLLED_BACK) try { Files.deleteIfExists(target); }
                                    catch (IOException e) { LOG.warn("Failed to remove staged asset",e); }
                                }
                            });
                    }
                    Files.copy(asset.sourcePath(), target);

                    TourAsset entity = new TourAsset();
                    entity.setTourId(tour.getId());
                    entity.setAssetKey(asset.assetKey());
                    entity.setOriginalName(truncate(asset.originalName(), 255));
                    entity.setStoredName(storedName);
                    entity.setAssetType(asset.assetType());
                    entity.setContentType(asset.contentType());
                    entity.setFileSize(asset.size());
                    assetMapper.insert(entity);
                }
            }

            // Cross-link sibling plans when 2+ plans are imported in the same project ZIP
            if (targets.isEmpty() && createdEntities.size() >= 2) {
                List<Long> allIds = createdEntities.stream().map(InteractiveTour::getId).toList();
                for (int i = 0; i < createdEntities.size(); i++) {
                    InteractiveTour tour = createdEntities.get(i);
                    ObjectNode cfg = preparedPlans.get(i).sceneConfig().deepCopy();
                    List<Long> siblings = allIds.stream().filter(id -> !id.equals(tour.getId())).toList();
                    ArrayNode arr = cfg.putArray("comparisonTourIds");
                    for (Long sid : siblings) arr.add(sid);
                    cfg.put("comparisonTourId", siblings.get(0));
                    tour.setSceneConfig(objectMapper.writeValueAsString(cfg));
                    tourMapper.update(tour);
                }
            }

            List<PlanReport> reports = new ArrayList<>();
            List<TourDetailView> details = new ArrayList<>();
            for (int i = 0; i < preparedPlans.size(); i++) {
                Long tourId = createdEntities.get(i).getId();
                reports.add(toReport(preparedPlans.get(i), tourId));
                details.add(tourService.getAdminDetail(tourId));
            }

            return new TourZipImportReport(false, true, projectName, reports, globalErrors, globalWarnings, details);
        } catch (TourException e) {
            cleanupDirs(createdDirs);
            throw e;
        } catch (IOException e) {
            cleanupDirs(createdDirs);
            LOG.error("ZIP import failed", e);
            throw new TourException(400, "无法读取 ZIP 文件：" + e.getMessage());
        } catch (RuntimeException e) {
            cleanupDirs(createdDirs);
            throw e;
        } finally {
            deleteDirectoryQuietly(tempDir);
        }
    }

    private PreparedPlan preparePlan(
        int index,
        JsonNode pNode,
        Map<String, Path> entries,
        Map<String, Path> imageByName,
        Map<String, Path> modelByName,
        Map<Path, ValidatedAsset> cache,
        Set<String> seenKeys
    ) {
        List<String> errors = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        String prefix = "plans[" + index + "]";

        String key = blankToNull(pNode.path("key").asText(null));
        if (key == null) key = "plan-" + (index + 1);
        if (!seenKeys.add(key)) errors.add(prefix + ".key 重复：" + key);

        String fileRef = normalizeZipPath(pNode.path("file").asText(null));
        if (fileRef == null) errors.add(prefix + ".file 不能为空");

        String title = blankToNull(pNode.path("title").asText(null));
        if (title == null) errors.add(prefix + ".title 不能为空");
        else if (title.length() > 120) errors.add(prefix + ".title 不能超过 120 字符");

        String subtitle = blankToNull(pNode.path("subtitle").asText(null));
        if (subtitle != null && subtitle.length() > 255) errors.add(prefix + ".subtitle 不能超过 255 字符");

        String badge = blankToNull(pNode.path("badge").asText(null));
        if (badge != null && badge.length() > 30) errors.add(prefix + ".badge 不能超过 30 字符");

        ObjectNode configNode = null;
        if (fileRef != null) {
            Path jsonPath = entries.get(fileRef);
            if (jsonPath == null) {
                errors.add("找不到方案配置文件：" + fileRef);
            } else {
                try {
                    long len = Files.size(jsonPath);
                    if (len > TourConfigValidator.MAX_CONFIG_BYTES) {
                        errors.add(fileRef + " 超过 2MB 上限");
                    } else {
                        JsonNode parsed = objectMapper.readTree(Files.readString(jsonPath, StandardCharsets.UTF_8));
                        if (!parsed.isObject()) {
                            errors.add(fileRef + " 必须是 JSON 对象");
                        } else {
                            configNode = (ObjectNode) parsed;
                            errors.addAll(configValidator.validateStructure(configNode));
                        }
                    }
                } catch (IOException e) {
                    errors.add(fileRef + " 不是有效的 JSON");
                }
            }
        }

        String sceneType = blankToNull(pNode.path("sceneType").asText(null));
        if (sceneType == null) {
            sceneType = (configNode != null && configValidator.hasProceduralGeometry(configNode)) ? "procedural" : "glb";
        } else {
            sceneType = sceneType.toLowerCase(Locale.ROOT);
            if (!SCENE_TYPES.contains(sceneType)) {
                errors.add(prefix + ".sceneType 仅支持 glb / procedural / hybrid");
            }
        }

        Map<String, ValidatedAsset> planAssets = new LinkedHashMap<>();

        // Resolve cover image
        String coverRef = blankToNull(pNode.path("cover").asText(null));
        String coverAssetKey = null;
        if (coverRef != null) {
            ValidatedAsset coverAsset = resolveAsset(coverRef, InteractiveTourService.TYPE_IMAGE, entries, imageByName, modelByName, cache, errors);
            if (coverAsset != null) {
                coverAssetKey = coverAsset.assetKey();
                planAssets.put(coverAssetKey, coverAsset);
            }
        }

        // Resolve whole-scene GLB model if provided
        String modelRef = blankToNull(pNode.path("model").asText(null));
        String modelAssetKey = null;
        if (modelRef != null) {
            ValidatedAsset modelAsset = resolveAsset(modelRef, InteractiveTourService.TYPE_MODEL, entries, imageByName, modelByName, cache, errors);
            if (modelAsset != null) {
                modelAssetKey = modelAsset.assetKey();
                planAssets.put(modelAssetKey, modelAsset);
            }
        }

        // Resolve all referenced images & custom GLB furniture from sceneConfig
        if (configNode != null) {
            for (String imgKey : configValidator.collectImageAssetKeys(configNode)) {
                ValidatedAsset asset = resolveAsset(imgKey, InteractiveTourService.TYPE_IMAGE, entries, imageByName, modelByName, cache, errors);
                if (asset != null) {
                    planAssets.put(imgKey, asset);
                    if (coverAssetKey == null) coverAssetKey = imgKey;
                }
            }
            for (String mdlKey : configValidator.collectModelAssetKeys(configNode)) {
                ValidatedAsset asset = resolveAsset(mdlKey, InteractiveTourService.TYPE_MODEL, entries, imageByName, modelByName, cache, errors);
                if (asset != null) {
                    planAssets.put(mdlKey, asset);
                }
            }
        }

        boolean needsGlb = "glb".equals(sceneType) || "hybrid".equals(sceneType);
        boolean needsProcedural = "procedural".equals(sceneType) || "hybrid".equals(sceneType);
        if (needsGlb && modelAssetKey == null) {
            errors.add("场景类型 " + sceneType + " 缺少主 3D 模型（model）");
        }
        if (needsProcedural && (configNode == null || !configValidator.hasProceduralGeometry(configNode))) {
            errors.add("程序化场景缺少 geometry.shared 几何定义");
        }
        if (coverAssetKey == null) {
            warnings.add("未指定封面图，发布前请在后台选择封面");
        }

        return new PreparedPlan(
            key, fileRef, title, subtitle, badge, sceneType,
            coverAssetKey, modelAssetKey, configNode, planAssets, errors, warnings
        );
    }

    private ValidatedAsset resolveAsset(
        String ref,
        String expectedType,
        Map<String, Path> entries,
        Map<String, Path> imageByName,
        Map<String, Path> modelByName,
        Map<Path, ValidatedAsset> cache,
        List<String> errors
    ) {
        String normRef = normalizeZipPath(ref);
        String base = baseName(ref);
        Path found = normRef != null ? entries.get(normRef) : null;
        if (found == null) {
            found = InteractiveTourService.TYPE_MODEL.equals(expectedType)
                ? modelByName.get(base)
                : imageByName.get(base);
        }
        if (found == null) {
            errors.add("ZIP 中缺少素材：" + ref);
            return null;
        }
        if (!ASSET_KEY.matcher(base).matches()) {
            errors.add("素材文件名只能包含字母、数字、点、下划线和连字符：" + base);
            return null;
        }

        ValidatedAsset cached = cache.get(found);
        if (cached != null) {
            if (!cached.assetType().equals(expectedType)) {
                errors.add("素材类型不匹配：" + ref);
                return null;
            }
            return cached;
        }

        try {
            long size = Files.size(found);
            String contentType;
            String storedExt;
            if (InteractiveTourService.TYPE_MODEL.equals(expectedType)) {
                if (size > InteractiveTourService.MAX_MODEL_BYTES) {
                    errors.add("模型超过 50MB：" + ref);
                    return null;
                }
                fileInspector.validateGlb(found);
                contentType = "model/gltf-binary";
                storedExt = "glb";
            } else {
                if (size > InteractiveTourService.MAX_IMAGE_BYTES) {
                    errors.add("图片超过 15MB：" + ref);
                    return null;
                }
                contentType = fileInspector.detectImageContentType(found);
                storedExt = switch (contentType) {
                    case "image/png" -> "png";
                    case "image/webp" -> "webp";
                    default -> "jpg";
                };
            }
            ValidatedAsset validated = new ValidatedAsset(base, base, expectedType, contentType, storedExt, found, size);
            cache.put(found, validated);
            return validated;
        } catch (TourException e) {
            errors.add(ref + "：" + e.getMessage());
            return null;
        } catch (IOException e) {
            errors.add("无法读取素材：" + ref);
            return null;
        }
    }

    private Map<String, Path> extractZipSafely(MultipartFile file, Path tempDir) throws IOException {
        Map<String, Path> extracted = new LinkedHashMap<>();
        int count = 0;
        long totalBytes = 0;
        byte[] buf = new byte[16 * 1024];

        try (InputStream raw = file.getInputStream(); ZipInputStream zis = new ZipInputStream(raw, StandardCharsets.UTF_8)) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                if (entry.isDirectory()) {
                    zis.closeEntry();
                    continue;
                }
                String name = entry.getName();
                if (name == null || name.isBlank()) {
                    zis.closeEntry();
                    continue;
                }
                String normalized = normalizeZipPath(name);
                if (normalized == null) {
                    throw new TourException(400, "ZIP 包含非法路径：" + name);
                }
                if (shouldIgnoreEntry(normalized)) {
                    zis.closeEntry();
                    continue;
                }
                if (++count > MAX_ENTRIES) {
                    throw new TourException(400, "ZIP 文件数量超过上限（" + MAX_ENTRIES + "）");
                }

                Path dest = tempDir.resolve(normalized).normalize();
                if (!dest.startsWith(tempDir)) {
                    throw new TourException(400, "ZIP 包含非法路径：" + name);
                }
                Files.createDirectories(dest.getParent());
                try (OutputStream out = Files.newOutputStream(dest)) {
                    int n;
                    while ((n = zis.read(buf)) > 0) {
                        totalBytes += n;
                        if (totalBytes > MAX_UNCOMPRESSED_BYTES) {
                            throw new TourException(413, "ZIP 解压后体积超过 250MB 上限");
                        }
                        out.write(buf, 0, n);
                    }
                }
                extracted.put(normalized, dest);
                zis.closeEntry();
            }
        }
        if (extracted.isEmpty()) {
            throw new TourException(400, "ZIP 方案包为空");
        }
        return extracted;
    }

    /** 如果 ZIP 所有文件都在同一个顶层目录下（例如 macOS 压缩文件夹），自动剥离该顶层前缀。 */
    private static Map<String, Path> stripSingleRootFolder(Map<String, Path> entries) {
        if (entries.containsKey("manifest.json") || entries.isEmpty()) return entries;
        String commonPrefix = null;
        for (String key : entries.keySet()) {
            int slash = key.indexOf('/');
            if (slash <= 0) return entries;
            String top = key.substring(0, slash + 1);
            if (commonPrefix == null) commonPrefix = top;
            else if (!commonPrefix.equals(top)) return entries;
        }
        if (commonPrefix == null) return entries;
        Map<String, Path> stripped = new LinkedHashMap<>();
        for (Map.Entry<String, Path> e : entries.entrySet()) {
            stripped.put(e.getKey().substring(commonPrefix.length()), e.getValue());
        }
        return stripped;
    }

    private static boolean shouldIgnoreEntry(String path) {
        return path.startsWith("__MACOSX/") || path.endsWith("/.DS_Store") || ".DS_Store".equals(path);
    }

    private static String normalizeZipPath(String raw) {
        if (raw == null || raw.isBlank()) return null;
        if (raw.contains("\\") || raw.indexOf('\0') >= 0) return null;
        String trimmed = raw.trim();
        while (trimmed.startsWith("/")) trimmed = trimmed.substring(1);
        while (trimmed.startsWith("./")) trimmed = trimmed.substring(2);
        if (trimmed.isEmpty()) return null;
        String[] parts = trimmed.split("/");
        for (String part : parts) {
            if (part.isEmpty() || ".".equals(part) || "..".equals(part)) return null;
        }
        return trimmed;
    }

    private static PlanReport toReport(PreparedPlan p, Long tourId) {
        int images = (int) p.assets().values().stream().filter(a -> InteractiveTourService.TYPE_IMAGE.equals(a.assetType())).count();
        int models = (int) p.assets().values().stream().filter(a -> InteractiveTourService.TYPE_MODEL.equals(a.assetType())).count();
        return new PlanReport(
            p.key(), p.file(), p.title(), p.subtitle(), p.badge(), p.sceneType(),
            p.coverAssetKey(), p.modelAssetKey(), images, models, tourId, p.errors(), p.warnings()
        );
    }

    private void cleanupDirs(List<Path> dirs) {
        for (Path dir : dirs) deleteDirectoryQuietly(dir);
    }

    private void deleteDirectoryQuietly(Path dir) {
        if (dir == null || !dir.startsWith(storageRoot) || dir.equals(storageRoot) || !Files.exists(dir)) return;
        try (Stream<Path> walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(path -> {
                try { Files.deleteIfExists(path); } catch (IOException ignored) { }
            });
        } catch (IOException e) {
            LOG.warn("Failed to clean up directory {}", dir, e);
        }
    }

    private static String baseName(String path) {
        if (path == null) return "";
        String norm = path.replace('\\', '/');
        return norm.substring(norm.lastIndexOf('/') + 1).trim();
    }

    private static String extension(String name) {
        int dot = name.lastIndexOf('.');
        return dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String truncate(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }
}
