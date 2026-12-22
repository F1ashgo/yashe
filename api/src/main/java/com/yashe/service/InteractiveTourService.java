package com.yashe.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yashe.config.AuthenticatedUser;
import com.yashe.dto.TourAssetView;
import com.yashe.dto.TourDetailView;
import com.yashe.dto.TourSummaryView;
import com.yashe.dto.TourUpsertRequest;
import com.yashe.entity.InteractiveTour;
import com.yashe.entity.TourAsset;
import com.yashe.mapper.InteractiveTourMapper;
import com.yashe.mapper.TourAssetMapper;
import com.yashe.mapper.UserMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
@org.springframework.context.annotation.Import(TourVersions.class)
@org.springframework.transaction.annotation.Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
public class InteractiveTourService {
    private static final Logger LOG = LoggerFactory.getLogger(InteractiveTourService.class);

    public static final long MAX_IMAGE_BYTES = 15L * 1024 * 1024;
    public static final long MAX_MODEL_BYTES = 50L * 1024 * 1024;
    public static final String TYPE_IMAGE = "image";
    public static final String TYPE_MODEL = "model";
    private static final Pattern ASSET_KEY = Pattern.compile("^[A-Za-z0-9._-]{1,120}$");
    private static final Set<String> IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp");
    private static final Set<String> SCENE_TYPES = Set.of("glb", "procedural", "hybrid");

    private final InteractiveTourMapper tourMapper;
    private final TourAssetMapper assetMapper;
    private final UserMapper userMapper;
    private final TourConfigValidator configValidator;
    private final TourFileInspector fileInspector;
    private final ObjectMapper objectMapper;
    private final Path storageRoot;
    private final TourVersions versions;
    TourVersions versions() { return versions; }

    public record StoredAsset(Path path, String contentType, long size, String assetKey) {}

    public InteractiveTourService(
        TourVersions versions, InteractiveTourMapper tourMapper,
        TourAssetMapper assetMapper,
        UserMapper userMapper,
        TourConfigValidator configValidator,
        TourFileInspector fileInspector,
        ObjectMapper objectMapper,
        @Value("${app.tour-storage-dir:./private-tours}") String storageDir
    ) {
        this.versions = versions;
        this.tourMapper = tourMapper;
        this.assetMapper = assetMapper;
        this.userMapper = userMapper;
        this.configValidator = configValidator;
        this.fileInspector = fileInspector;
        this.objectMapper = objectMapper;
        this.storageRoot = Paths.get(storageDir).toAbsolutePath().normalize();
    }

    // =====================================================================
    // 会员 / 查看器
    // =====================================================================

    public List<TourSummaryView> listMine(Long userId) {
        return tourMapper.findPublishedByUserId(userId).stream()
            .map(t -> {
                var v=published(t.getId(),null);
                t.setTitle(v.title()); t.setSubtitle(v.subtitle()); t.setBadge(v.badge());
                t.setCoverAssetKey(v.coverAssetKey()); t.setSceneType(v.sceneType());
                return toSummary(t);
            }).toList();
    }

    /** 会员可查看自己已发布的方案；管理员可查看所有方案（含草稿）。其他情况一律 404。 */
    public InteractiveTour requireViewable(Long tourId, AuthenticatedUser principal) {
        InteractiveTour tour = tourId == null ? null : tourMapper.findById(tourId);
        if (tour == null || principal == null) throw TourException.notFound();
        boolean admin = "admin".equalsIgnoreCase(principal.role());
        if (!admin && (!tour.getUserId().equals(principal.userId()) || !Integer.valueOf(1).equals(tour.getStatus()))) {
            throw TourException.notFound();
        }
        return tour;
    }

    public TourDetailView getViewable(Long tourId, AuthenticatedUser principal) {
        InteractiveTour t = requireViewable(tourId, principal);
        return "admin".equalsIgnoreCase(principal.role()) ? toDetail(t) : published(tourId, null);
    }

    public TourDetailView published(Long id,Integer rev) {
        var t=versions.read(id,rev==null?versions.latest(id):rev);
        // Listing visibility belongs to the plan, including plans first archived by a share.
        var status=requireTour(id).getStatus();
        if (status.equals(t.status())) return t;
        return new TourDetailView(id,t.userId(),t.userName(),t.userEmail(),t.title(),t.subtitle(),t.badge(),
            t.coverAssetKey(),t.sceneType(),t.modelAssetKey(),status,t.sceneConfig(),t.assets(),t.createdAt(),
            t.updatedAt(),t.revision(),t.versions(),null);
    }

    public void baseline(Long id,Long admin) {
        versions.lock(id);
        if (versions.latest(id)==0) versions.snapshot(getAdminDetail(id),admin,"首次存档");
    }

    public StoredAsset archivedAsset(Long id,Integer rev,String key) {
        int version=rev==null?versions.latest(id):rev;
        var meta=versions.read(id,version).assets().stream().filter(a->a.assetKey().equals(key))
            .findFirst().orElseThrow(TourException::notFound);
        Path file=resolveStored(id,versions.stored(id,version,key));
        if (file==null || !Files.isRegularFile(file)) throw TourException.notFound();
        return new StoredAsset(file,meta.contentType(),meta.fileSize(),key);
    }

    public StoredAsset loadAsset(Long tourId, String assetKey, AuthenticatedUser principal) {
        InteractiveTour tour = requireViewable(tourId, principal);
        return "admin".equalsIgnoreCase(principal.role()) ? loadAssetByTourId(tour.getId(), assetKey) : archivedAsset(tourId,null,assetKey);
    }

    StoredAsset loadAssetByTourId(Long tourId, String assetKey) {
        if (assetKey == null || !ASSET_KEY.matcher(assetKey).matches()) throw TourException.notFound();
        TourAsset asset = assetMapper.findByTourIdAndKey(tourId, assetKey);
        if (asset == null) throw TourException.notFound();
        Path path = resolveStored(tourId, asset.getStoredName());
        if (path == null || !Files.isRegularFile(path)) {
            LOG.warn("Tour asset file missing: tour={} key={}", tourId, assetKey);
            throw TourException.notFound();
        }
        try {
            return new StoredAsset(path, asset.getContentType(), Files.size(path), asset.getAssetKey());
        } catch (IOException e) {
            throw TourException.notFound();
        }
    }

    // =====================================================================
    // 后台
    // =====================================================================

    public Map<String, Object> listAdmin(Long userId, Integer status, String keyword, int page, int size) {
        if (page < 1 || size < 1 || size > 100) throw new TourException(400, "分页参数无效");
        if (status != null && status != 0 && status != 1) throw new TourException(400, "状态值无效");
        String kw = keyword == null ? null : keyword.trim();
        long offset = (long) (page - 1) * size;
        if (offset > Integer.MAX_VALUE) throw new TourException(400, "分页范围过大");
        List<TourSummaryView> list = tourMapper.findAdminList(userId, status, kw, (int) offset, size).stream()
            .map(this::toSummary).toList();
        Map<String, Object> data = new HashMap<>();
        data.put("list", list);
        data.put("total", tourMapper.countAdminList(userId, status, kw));
        data.put("page", page);
        data.put("size", size);
        return data;
    }

    public TourDetailView getAdminDetail(Long tourId) {
        return toDetail(requireTour(tourId));
    }

    public record Release(long id,int base,String draftKey,String summary) {}

    public List<TourDetailView> publishVersions(List<Release> releases,Long admin) {
        if (releases==null || releases.isEmpty()) throw new TourException(400,"请选择修订方案");
        var results=new ArrayList<TourDetailView>();
        for (var release: releases.stream().sorted(Comparator.comparingLong(Release::id)).toList()) {
            Long id=release.id();
            checkDraft(id,release.base(),release.draftKey());
            var errors=publishErrors(requireTour(id));
            if (!errors.isEmpty()) throw new TourException(400,String.join("；",errors));
            var t=getAdminDetail(id);
            for (var a:t.assets()) {
                if (loadAssetByTourId(id,a.assetKey()).size()!=a.fileSize())
                    throw new TourException(409,"素材不完整："+a.assetKey());
            }
            String summary=blankToNull(release.summary());
            if (summary==null || summary.length()>240) throw new TourException(400,"请填写修订说明（最多240字）");
            versions.snapshot(t,admin,summary);
            results.add(published(id,null));
        }
        return results;
    }

    void checkDraft(Long id,int base,String key) {
        versions.lock(id);
        if (base<1 || versions.latest(id)!=base || !getAdminDetail(id).draftKey().equals(key))
            throw new TourException(409,"方案或批注已更新，请重新载入并核对后再发布");
    }

    void clearDraftPins(Long id) {
        versions.db.update("DELETE FROM tour_pin_locations WHERE rev=? AND annotation_id IN (SELECT id FROM tour_annotations WHERE tour_id=?)",
            versions.latest(id)+1,id);
    }

    public TourDetailView restore(Long id,int source,Release expected) {
        checkDraft(id,expected.base(),expected.draftKey());
        var saved=published(id,source);
        var t=requireTour(id);
        t.setTitle(saved.title()); t.setSubtitle(saved.subtitle()); t.setBadge(saved.badge());
        t.setSceneType(saved.sceneType()); t.setSceneConfig(versions.encode(saved.sceneConfig()));
        t.setCoverAssetKey(saved.coverAssetKey()); t.setModelAssetKey(saved.modelAssetKey());
        tourMapper.update(t);
        clearDraftAssets(id);
        for (var meta:saved.assets()) {
            var asset=new TourAsset();
            asset.setTourId(id); asset.setAssetKey(meta.assetKey()); asset.setOriginalName(meta.originalName());
            asset.setFileSize(meta.fileSize()); asset.setAssetType(meta.assetType()); asset.setContentType(meta.contentType());
            asset.setStoredName(versions.stored(id,source,meta.assetKey()));
            assetMapper.insert(asset);
        }
        clearDraftPins(id);
        versions.db.update("""
            INSERT INTO tour_pin_locations(annotation_id,rev,coordinates)
            SELECT p.annotation_id,?,p.coordinates FROM tour_pin_locations p JOIN tour_annotations a ON a.id=p.annotation_id
            WHERE a.tour_id=? AND p.rev=?
            """,expected.base()+1,id,source);
        // Pins first posted on the source revision live on the original annotation.
        versions.db.update("""
            INSERT INTO tour_pin_locations(annotation_id,rev,coordinates)
            SELECT a.id,?,CONCAT('[',a.pos_x,',',a.pos_y,',',a.pos_z,']')
            FROM tour_annotations a LEFT JOIN tour_comment_origins o ON o.annotation_id=a.id
            WHERE a.tour_id=? AND COALESCE(o.rev,1)=?
            """,expected.base()+1,id,source);
        return getAdminDetail(id);
    }

    public record Pin(int base,double[] pos) {}
    public TourDetailView place(Long id,Long ann,Pin pin) {
        versions.lock(id);
        if (pin.base()<1 || pin.base()!=versions.latest(id)) throw new TourException(409,"请刷新版本");
        if (versions.db.queryForObject("SELECT COUNT(*) FROM tour_annotations WHERE id=? AND tour_id=?",Integer.class,ann,id)!=1)
            throw TourException.notFound();
        if (pin.pos()!=null && (pin.pos().length!=3 || java.util.Arrays.stream(pin.pos()).anyMatch(n->!Double.isFinite(n))))
            throw new TourException(400,"坐标无效");
        versions.db.update("DELETE FROM tour_pin_locations WHERE annotation_id=? AND rev=?",ann,pin.base()+1);
        versions.db.update("INSERT INTO tour_pin_locations(annotation_id,rev,coordinates) VALUES(?,?,?)",
            ann,pin.base()+1,versions.encode(pin.pos()));
        return getAdminDetail(id);
    }

    public TourDetailView create(TourUpsertRequest request, Long adminId) {
        InteractiveTour tour = new InteractiveTour();
        apply(tour, request);
        tour.setStatus(0);
        tour.setCreatedBy(adminId);
        tourMapper.insert(tour);
        return getAdminDetail(tour.getId());
    }

    public TourDetailView update(Long tourId, TourUpsertRequest request) {
        versions.lock(tourId);
        InteractiveTour tour = requireTour(tourId);
        if (request.getDraftKey()!=null && !request.getDraftKey().equals(getAdminDetail(tourId).draftKey()))
            throw new TourException(409,"草稿或批注已更新，请先刷新并核对");
        if (!tour.getUserId().equals(request.getUserId()) && versions.latest(tourId)>0)
            throw new TourException(409,"已存档的方案不可更换会员");
        apply(tour, request);
        if (Integer.valueOf(1).equals(tour.getStatus())) {
            List<String> errors = publishErrors(tour);
            if (!errors.isEmpty()) {
                throw new TourException(400, "已发布方案需满足发布条件：" + String.join("；", errors));
            }
        }
        tourMapper.update(tour);
        return getAdminDetail(tourId);
    }

    public void updateStatus(Long tourId, Integer status) {
        if (status == null || (status != 0 && status != 1)) throw new TourException(400, "状态值无效");
        versions.lock(tourId);
        InteractiveTour tour = requireTour(tourId);
        if (status == 1) {
            List<String> errors = publishErrors(tour);
            if (!errors.isEmpty()) throw new TourException(400, "无法发布：" + String.join("；", errors));
        }
        tourMapper.updateStatus(tourId, status);
        if (status==1) baseline(tourId,tour.getCreatedBy());
    }

    public void delete(Long tourId) {
        versions.lock(tourId);
        if (versions.latest(tourId)>0) throw new TourException(409,"已存档方案请使用下架及撤销分享");
        requireTour(tourId);
        tourMapper.deleteById(tourId); // tour_assets 级联删除
        deleteDirectoryQuietly(tourDir(tourId));
    }

    public TourAssetView uploadAsset(Long tourId, MultipartFile file, String requestedKey) {
        versions.lock(tourId);
        InteractiveTour tour = requireTour(tourId);
        if (file == null || file.isEmpty()) throw new TourException(400, "未选择文件");

        String originalName = baseName(file.getOriginalFilename());
        String ext = extension(originalName);
        String assetType;
        if ("glb".equals(ext)) {
            assetType = TYPE_MODEL;
            if (file.getSize() > MAX_MODEL_BYTES) throw new TourException(413, "模型文件不能超过 50MB");
        } else if (IMAGE_EXTENSIONS.contains(ext)) {
            assetType = TYPE_IMAGE;
            if (file.getSize() > MAX_IMAGE_BYTES) throw new TourException(413, "图片不能超过 15MB");
        } else {
            throw new TourException(400, "仅支持 jpg / png / webp 图片或 .glb 模型");
        }
        String assetKey = resolveAssetKey(requestedKey, originalName, assetType, ext);

        Path dir = tourDir(tour.getId());
        Path temp = null;
        Path finalPath = null;
        try {
            Files.createDirectories(dir);
            temp = Files.createTempFile(dir, "upload-", ".tmp");
            file.transferTo(temp);

            String contentType;
            String storedExt;
            if (TYPE_MODEL.equals(assetType)) {
                fileInspector.validateGlb(temp);
                contentType = "model/gltf-binary";
                storedExt = "glb";
            } else {
                contentType = fileInspector.detectImageContentType(temp);
                storedExt = switch (contentType) {
                    case "image/png" -> "png";
                    case "image/webp" -> "webp";
                    default -> "jpg";
                };
            }
            String storedName = UUID.randomUUID() + "." + storedExt;
            finalPath = dir.resolve(storedName);
            Files.move(temp, finalPath, StandardCopyOption.ATOMIC_MOVE);
            temp = null;

            TourAsset asset = new TourAsset();
            asset.setTourId(tour.getId());
            asset.setAssetKey(assetKey);
            asset.setOriginalName(truncate(originalName.isEmpty() ? assetKey : originalName, 255));
            asset.setStoredName(storedName);
            asset.setAssetType(assetType);
            asset.setContentType(contentType);
            asset.setFileSize(Files.size(finalPath));

            TourAsset existing = assetMapper.findByTourIdAndKey(tour.getId(), assetKey);
            if (existing != null) {
                if (Integer.valueOf(1).equals(tour.getStatus()) && !existing.getAssetType().equals(assetType)
                    && isReferenced(tour, assetKey)) {
                    throw new TourException(409, "已发布方案正在使用该素材，不能更换素材类型");
                }
                asset.setId(existing.getId());
                assetMapper.updateFile(asset);
                deleteStoredQuietly(tour.getId(), existing.getStoredName());
            } else {
                assetMapper.insert(asset);
            }
            return TourAssetView.of(assetMapper.findByTourIdAndKey(tour.getId(), assetKey));
        } catch (RuntimeException e) {
            deleteQuietly(finalPath);
            throw e;
        } catch (IOException e) {
            deleteQuietly(finalPath);
            LOG.error("Tour asset upload failed: tour={}", tour.getId(), e);
            throw new TourException(500, "上传失败");
        } finally {
            deleteQuietly(temp);
        }
    }

    public void deleteAsset(Long tourId, Long assetId) {
        versions.lock(tourId);
        InteractiveTour tour = requireTour(tourId);
        TourAsset asset = assetMapper.findById(assetId);
        if (asset == null || !asset.getTourId().equals(tour.getId())) throw new TourException(404, "素材不存在");
        if (Integer.valueOf(1).equals(tour.getStatus()) && isReferenced(tour, asset.getAssetKey())) {
            throw new TourException(409, "已发布方案正在使用该素材，请先下架方案或修改配置");
        }
        assetMapper.deleteById(assetId);
        deleteStoredQuietly(tour.getId(), asset.getStoredName());
    }

    // =====================================================================
    // 内部
    // =====================================================================

    private InteractiveTour requireTour(Long tourId) {
        InteractiveTour tour = tourId == null ? null : tourMapper.findById(tourId);
        if (tour == null) throw new TourException(404, "方案不存在");
        return tour;
    }

    private void apply(InteractiveTour tour, TourUpsertRequest request) {
        if (request.getUserId() == null || userMapper.findById(request.getUserId()) == null) {
            throw new TourException(400, "所属会员不存在");
        }
        String sceneType = blankToNull(request.getSceneType());
        sceneType = sceneType == null ? "glb" : sceneType.toLowerCase(Locale.ROOT);
        if (!SCENE_TYPES.contains(sceneType)) throw new TourException(400, "场景类型仅支持 glb / procedural / hybrid");

        String coverKey = blankToNull(request.getCoverAssetKey());
        String modelKey = blankToNull(request.getModelAssetKey());
        for (String key : new String[]{coverKey, modelKey}) {
            if (key != null && !ASSET_KEY.matcher(key).matches()) throw new TourException(400, "素材名无效：" + key);
        }

        String config = request.getSceneConfig();
        if (config == null || config.isBlank()) throw new TourException(400, "场景配置不能为空");
        if (config.getBytes(StandardCharsets.UTF_8).length > TourConfigValidator.MAX_CONFIG_BYTES) {
            throw new TourException(400, "场景配置不能超过 2MB");
        }
        JsonNode root;
        try {
            root = objectMapper.readTree(config);
        } catch (JsonProcessingException e) {
            throw new TourException(400, "场景配置不是有效的 JSON");
        }
        List<String> errors = configValidator.validateStructure(root);
        if (!errors.isEmpty()) throw new TourException(400, "场景配置有误：" + String.join("；", errors));

        tour.setUserId(request.getUserId());
        tour.setTitle(request.getTitle().trim());
        tour.setSubtitle(blankToNull(request.getSubtitle()));
        tour.setBadge(blankToNull(request.getBadge()));
        tour.setCoverAssetKey(coverKey);
        tour.setModelAssetKey(modelKey);
        tour.setSceneType(sceneType);
        try {
            tour.setSceneConfig(objectMapper.writeValueAsString(root)); // 规范化存储
        } catch (JsonProcessingException e) {
            throw new TourException(400, "场景配置不是有效的 JSON");
        }
    }

    /** 发布条件：结构合法 + 模型/封面/配置引用的素材全部存在且类型正确。 */
    List<String> publishErrors(InteractiveTour tour) {
        List<String> errors = new ArrayList<>();
        JsonNode root = parseQuietly(tour.getSceneConfig());
        if (root == null) {
            errors.add("场景配置不是有效的 JSON");
            return errors;
        }
        errors.addAll(configValidator.validateStructure(root));
        Map<String, String> assetTypes = assetMapper.findByTourId(tour.getId()).stream()
            .collect(Collectors.toMap(TourAsset::getAssetKey, TourAsset::getAssetType, (a, b) -> a));

        boolean needsGlb = "glb".equals(tour.getSceneType()) || "hybrid".equals(tour.getSceneType());
        boolean needsProcedural = "procedural".equals(tour.getSceneType()) || "hybrid".equals(tour.getSceneType());
        if (needsGlb) {
            if (tour.getModelAssetKey() == null) errors.add("请设置 3D 模型（.glb）");
            else if (!TYPE_MODEL.equals(assetTypes.get(tour.getModelAssetKey()))) {
                errors.add("模型素材不存在：" + tour.getModelAssetKey());
            }
        }
        if (needsProcedural && !configValidator.hasProceduralGeometry(root)) {
            errors.add("程序化场景缺少 geometry.shared 几何定义");
        }
        if (tour.getCoverAssetKey() == null) errors.add("请设置封面图片");
        else if (!TYPE_IMAGE.equals(assetTypes.get(tour.getCoverAssetKey()))) {
            errors.add("封面素材不存在：" + tour.getCoverAssetKey());
        }
        for (String key : configValidator.collectImageAssetKeys(root)) {
            if (!TYPE_IMAGE.equals(assetTypes.get(key))) errors.add("配置引用的图片不存在：" + key);
        }
        for (String key : configValidator.collectModelAssetKeys(root)) {
            if (!TYPE_MODEL.equals(assetTypes.get(key))) errors.add("配置引用的家具模型不存在：" + key);
        }
        return errors;
    }

    private boolean isReferenced(InteractiveTour tour, String assetKey) {
        if (assetKey.equals(tour.getModelAssetKey()) || assetKey.equals(tour.getCoverAssetKey())) return true;
        JsonNode root = parseQuietly(tour.getSceneConfig());
        return configValidator.collectImageAssetKeys(root).contains(assetKey)
            || configValidator.collectModelAssetKeys(root).contains(assetKey);
    }

    private String resolveAssetKey(String requestedKey, String originalName, String assetType, String ext) {
        String requested = blankToNull(requestedKey);
        if (requested != null) {
            if (!ASSET_KEY.matcher(requested).matches()) {
                throw new TourException(400, "素材名只能包含字母、数字、点、下划线和连字符（最多120字符）");
            }
            return requested;
        }
        String sanitized = originalName.replaceAll("[^A-Za-z0-9._-]", "_").replaceAll("^\\.+", "");
        if (sanitized.equals(originalName) && !sanitized.isEmpty() && sanitized.length() <= 120) {
            return sanitized;
        }
        // 原文件名含中文等字符时生成唯一名，避免不同文件被清洗成同一个 key 而互相覆盖
        String prefix = TYPE_MODEL.equals(assetType) ? "model" : "img";
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "." + ext;
    }

    private TourSummaryView toSummary(InteractiveTour t) {
        return new TourSummaryView(
            t.getId(), t.getUserId(), t.getUserName(), t.getUserEmail(), t.getTitle(), t.getSubtitle(),
            t.getBadge(), t.getCoverAssetKey(), t.getSceneType(), t.getStatus(), t.getUpdatedAt(),
            t.getOpenAnnotationCount() == null ? 0 : t.getOpenAnnotationCount(),
            t.getRepliedAnnotationCount() == null ? 0 : t.getRepliedAnnotationCount()
        );
    }

    private TourDetailView toDetail(InteractiveTour t) {
        List<TourAssetView> assets = assetMapper.findByTourId(t.getId()).stream().map(TourAssetView::of).toList();
        return new TourDetailView(
            t.getId(), t.getUserId(), t.getUserName(), t.getUserEmail(), t.getTitle(), t.getSubtitle(),
            t.getBadge(), t.getCoverAssetKey(), t.getSceneType(), t.getModelAssetKey(), t.getStatus(),
            parseQuietly(t.getSceneConfig()), assets, t.getCreatedAt(), t.getUpdatedAt(),
            versions.latest(t.getId()),versions.history(t.getId()),versions.key(t.getId(),java.util.Arrays.asList(
                t.getSceneConfig(),t.getTitle(),t.getCoverAssetKey(),t.getSubtitle(),t.getBadge(),t.getModelAssetKey(),t.getSceneType()))
        );
    }

    private JsonNode parseQuietly(String json) {
        if (json == null) return null;
        try {
            return objectMapper.readTree(json);
        } catch (JsonProcessingException e) {
            return null;
        }
    }

    Path tourDir(Long tourId) {
        return storageRoot.resolve(String.valueOf(tourId)).normalize();
    }

    private Path resolveStored(Long tourId, String storedName) {
        if (storedName == null || storedName.isBlank()) return null;
        Path dir = tourDir(tourId);
        Path path = dir.resolve(storedName).normalize();
        return path.startsWith(dir) && dir.startsWith(storageRoot) ? path : null;
    }

    void clearDraftAssets(Long id) {
        for (var asset : assetMapper.findByTourId(id)) deleteStoredQuietly(id, asset.getStoredName());
        versions.db.update("DELETE FROM tour_assets WHERE tour_id=?",id);
    }

    private void deleteStoredQuietly(Long tourId, String storedName) {
        if (versions.retained(tourId,storedName)) return;
        var file = resolveStored(tourId,storedName);
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
            new org.springframework.transaction.support.TransactionSynchronization() {
                @Override public void afterCommit() { deleteQuietly(file); }
            });
    }

    private static void deleteQuietly(Path path) {
        if (path == null) return;
        try {
            Files.deleteIfExists(path);
        } catch (IOException e) {
            LOG.warn("Failed to delete file {}", path, e);
        }
    }

    private void deleteDirectoryQuietly(Path dir) {
        if (!dir.startsWith(storageRoot) || dir.equals(storageRoot) || !Files.exists(dir)) return;
        try (Stream<Path> walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(InteractiveTourService::deleteQuietly);
        } catch (IOException e) {
            LOG.warn("Failed to delete tour directory {}", dir, e);
        }
    }

    private static String baseName(String filename) {
        if (filename == null) return "";
        String name = filename.replace('\\', '/');
        return name.substring(name.lastIndexOf('/') + 1).trim();
    }

    private static String extension(String filename) {
        int dot = filename.lastIndexOf('.');
        return dot < 0 ? "" : filename.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String truncate(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }
}
