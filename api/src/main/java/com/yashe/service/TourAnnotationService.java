package com.yashe.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yashe.config.AuthenticatedUser;
import com.yashe.dto.TourAnnotationCreateRequest;
import com.yashe.dto.TourAnnotationReviewRequest;
import com.yashe.dto.TourAnnotationView;
import com.yashe.entity.InteractiveTour;
import com.yashe.entity.TourAnnotation;
import com.yashe.mapper.TourAnnotationMapper;
import com.yashe.service.InteractiveTourService.StoredAsset;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/** 3D 方案客户空间批注与设计师后台审阅服务。 */
@Service
@org.springframework.transaction.annotation.Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
public class TourAnnotationService {
    private static final Logger LOG = LoggerFactory.getLogger(TourAnnotationService.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    public record GuestCreatedAnnotation(TourAnnotationView annotation, String editToken) {}

    public static final long MAX_PHOTO_BYTES = 10L * 1024 * 1024;
    public static final int MAX_CONTENT_LEN = 1000;
    public static final Set<String> CATEGORIES = Set.of("material", "size", "layout", "lighting", "other");
    public static final Set<String> STATUSES = Set.of("open", "in_progress", "resolved");
    private static final Set<String> LIGHTING = Set.of("day", "dusk", "night");

    private final TourVersions versions;
    private final TourAnnotationMapper annotationMapper;
    private final InteractiveTourService tourService;
    private final TourFileInspector fileInspector;
    private final ObjectMapper objectMapper;

    public TourAnnotationService(
        TourAnnotationMapper annotationMapper,
        InteractiveTourService tourService,
        TourFileInspector fileInspector,
        ObjectMapper objectMapper
    ) {
        this.versions = tourService.versions();
        this.annotationMapper = annotationMapper;
        this.tourService = tourService;
        this.fileInspector = fileInspector;
        this.objectMapper = objectMapper;
    }

    // =====================================================================
    // 会员 & 3D 查看器
    // =====================================================================

    public List<TourAnnotationView> listForTour(Long tourId, AuthenticatedUser principal) {
        InteractiveTour tour = tourService.requireViewable(tourId, principal);
        return "admin".equalsIgnoreCase(principal.role())
            ? annotationMapper.findByTourId(tourId).stream().map(a->toView(a,true)).toList()
            : listByTourId(tour.getId());
    }

    List<TourAnnotationView> listByTourId(Long tourId) {
        return annotationMapper.findByTourId(tourId).stream().map(this::toView).toList();
    }

    public TourAnnotationView create(
        Long tourId,
        TourAnnotationCreateRequest req,
        MultipartFile photo,
        AuthenticatedUser principal
    ) {
        InteractiveTour tour = tourService.requireViewable(tourId, principal);
        return createInternal(tour.getId(), principal.userId(), null, req, photo);
    }

    GuestCreatedAnnotation createForGuest(Long tourId, TourAnnotationCreateRequest req, MultipartFile photo) {
        String editToken = generateGuestEditToken();
        TourAnnotationView created = createInternal(tourId, null, editToken, req, photo);
        return new GuestCreatedAnnotation(created, editToken);
    }

    private TourAnnotationView createInternal(
        Long tourId,
        Long userId,
        String guestEditToken,
        TourAnnotationCreateRequest req,
        MultipartFile photo
    ) {
        if (req == null) throw new TourException(400, "批注参数不能为空");

        String content = cleanText(req.getContent(), MAX_CONTENT_LEN);
        if (content == null) throw new TourException(400, "请填写批注内容（最多 1000 字）");

        String category = normalizeCategory(req.getCategory());
        versions.checkWrite(tourId,null,req.getRevision());
        double[] pos = requireVec3(req.getPos(), "标注点坐标");
        double[] camPos = requireVec3(req.getCameraPos(), "镜头位置");
        double[] camTarget = requireVec3(req.getCameraTarget(), "镜头朝向");

        String lighting = req.getLighting() == null ? "day" : req.getLighting().trim().toLowerCase(Locale.ROOT);
        if (!LIGHTING.contains(lighting)) lighting = "day";

        String storedName = null;
        String contentType = null;
        Path savedPhoto = null;
        try {
            if (photo != null && !photo.isEmpty()) {
                SavedPhoto saved = savePhoto(tourId, photo);
                storedName = saved.storedName();
                contentType = saved.contentType();
                savedPhoto = saved.path();
            }

            TourAnnotation entity = new TourAnnotation();
            entity.setTourId(tourId);
            entity.setUserId(userId);
            entity.setCategory(category);
            entity.setContent(content);
            entity.setPosX(pos[0]);
            entity.setPosY(pos[1]);
            entity.setPosZ(pos[2]);
            entity.setCameraPosJson(objectMapper.writeValueAsString(camPos));
            entity.setCameraTargetJson(objectMapper.writeValueAsString(camTarget));
            entity.setRoomKey(truncate(req.getRoomKey(), 60));
            entity.setPovId(truncate(req.getPovId(), 80));
            entity.setIsBird(Boolean.TRUE.equals(req.getIsBird()) ? 1 : 0);
            entity.setLighting(lighting);
            entity.setPhotoStoredName(storedName);
            entity.setPhotoContentType(contentType);
            entity.setGuestEditToken(guestEditToken);
            entity.setStatus("open");
            annotationMapper.insert(entity);
            versions.db.update("INSERT INTO tour_comment_origins(annotation_id,rev) VALUES(?,?)",entity.getId(),req.getRevision());
            return toView(annotationMapper.findById(entity.getId()));
        } catch (TourException e) {
            deleteQuietly(savedPhoto);
            throw e;
        } catch (IOException e) {
            deleteQuietly(savedPhoto);
            LOG.error("Failed to save annotation photo for tour {}", tourId, e);
            throw new TourException(500, "保存批注参考图失败");
        }
    }

    public TourAnnotationView updateOwn(
        Long tourId,
        Long annotationId,
        TourAnnotationCreateRequest req,
        AuthenticatedUser principal
    ) {
        return updateOwn(tourId, annotationId, req, null, principal);
    }

    public TourAnnotationView updateOwn(
        Long tourId,
        Long annotationId,
        TourAnnotationCreateRequest req,
        MultipartFile photo,
        AuthenticatedUser principal
    ) {
        InteractiveTour tour = tourService.requireViewable(tourId, principal);
        TourAnnotation existing = requireForTour(tour.getId(), annotationId);
        boolean admin = "admin".equalsIgnoreCase(principal.role());
        if (!admin && !principal.userId().equals(existing.getUserId())) {
            throw TourException.notFound();
        }
        if (!admin && !"open".equals(existing.getStatus())) {
            throw new TourException(409, "设计师已开始处理该批注，无法再修改");
        }
        versions.checkWrite(tourId,annotationId,req.getRevision());
        return applyContentUpdate(tour.getId(), existing, req, photo);
    }

    TourAnnotationView updateForGuest(
        Long tourId,
        Long annotationId,
        String editToken,
        TourAnnotationCreateRequest req,
        MultipartFile photo
    ) {
        TourAnnotation existing = requireGuestOwned(tourId, annotationId, editToken);
        if (!"open".equals(existing.getStatus())) {
            throw new TourException(409, "设计师已开始处理该批注，无法再修改");
        }
        versions.checkWrite(tourId,annotationId,req.getRevision());
        return applyContentUpdate(tourId, existing, req, photo);
    }

    private TourAnnotationView applyContentUpdate(
        Long tourId,
        TourAnnotation existing,
        TourAnnotationCreateRequest req,
        MultipartFile photo
    ) {
        String content = cleanText(req == null ? null : req.getContent(), MAX_CONTENT_LEN);
        if (content == null) throw new TourException(400, "请填写批注内容（最多 1000 字）");
        existing.setContent(content);
        if (req != null && req.getCategory() != null) {
            existing.setCategory(normalizeCategory(req.getCategory()));
        }

        String oldPhotoName = existing.getPhotoStoredName();
        Path newPhotoPath = null;
        boolean deleteOld = false;
        try {
            if (photo != null && !photo.isEmpty()) {
                SavedPhoto saved = savePhoto(tourId, photo);
                existing.setPhotoStoredName(saved.storedName());
                existing.setPhotoContentType(saved.contentType());
                newPhotoPath = saved.path();
                deleteOld = oldPhotoName != null && !oldPhotoName.isBlank();
            } else if (req != null && Boolean.TRUE.equals(req.getRemovePhoto())) {
                existing.setPhotoStoredName(null);
                existing.setPhotoContentType(null);
                deleteOld = oldPhotoName != null && !oldPhotoName.isBlank();
            }
            annotationMapper.updateContent(existing);
            if (deleteOld) deletePhotoQuietly(tourId, oldPhotoName);
            return toView(annotationMapper.findById(existing.getId()));
        } catch (TourException e) {
            deleteQuietly(newPhotoPath);
            throw e;
        } catch (IOException e) {
            deleteQuietly(newPhotoPath);
            LOG.error("Failed to update annotation photo for tour {}", tourId, e);
            throw new TourException(500, "更新批注参考图失败");
        }
    }

    private record SavedPhoto(String storedName, String contentType, Path path) {}

    private SavedPhoto savePhoto(Long tourId, MultipartFile photo) throws IOException {
        if (photo.getSize() > MAX_PHOTO_BYTES) {
            throw new TourException(413, "批注参考图不能超过 10MB");
        }
        Path dir = annotationDir(tourId);
        Files.createDirectories(dir);
        Path temp = Files.createTempFile(dir, "ann-", ".tmp");
        try {
            photo.transferTo(temp);
            String contentType = fileInspector.detectImageContentType(temp);
            String ext = switch (contentType) {
                case "image/png" -> "png";
                case "image/webp" -> "webp";
                default -> "jpg";
            };
            String storedName = UUID.randomUUID() + "." + ext;
            Path savedPhoto = dir.resolve(storedName);
            Files.move(temp, savedPhoto, StandardCopyOption.ATOMIC_MOVE);
            return new SavedPhoto(storedName, contentType, savedPhoto);
        } catch (RuntimeException | IOException e) {
            deleteQuietly(temp);
            throw e;
        }
    }

    public void deleteOwn(Long tourId, Long annotationId, AuthenticatedUser principal) {
        InteractiveTour tour = tourService.requireViewable(tourId, principal);
        TourAnnotation existing = requireForTour(tour.getId(), annotationId);
        boolean admin = "admin".equalsIgnoreCase(principal.role());
        if (!admin && !principal.userId().equals(existing.getUserId())) {
            throw TourException.notFound();
        }
        if (!admin && !"open".equals(existing.getStatus())) {
            throw new TourException(409, "设计师已开始处理该批注，无法删除");
        }
        versions.checkWrite(existing.getTourId(),annotationId,versions.origin(annotationId));
        annotationMapper.deleteById(existing.getId());
        deletePhotoQuietly(existing.getTourId(), existing.getPhotoStoredName());
    }

    void deleteForGuest(Long tourId, Long annotationId, String editToken) {
        TourAnnotation existing = requireGuestOwned(tourId, annotationId, editToken);
        if (!"open".equals(existing.getStatus())) {
            throw new TourException(409, "设计师已开始处理该批注，无法删除");
        }
        versions.checkWrite(existing.getTourId(),annotationId,versions.origin(annotationId));
        annotationMapper.deleteById(existing.getId());
        deletePhotoQuietly(existing.getTourId(), existing.getPhotoStoredName());
    }

    private TourAnnotation requireGuestOwned(Long tourId, Long annotationId, String editToken) {
        TourAnnotation existing = requireForTour(tourId, annotationId);
        String expected = existing.getGuestEditToken();
        if (existing.getUserId() != null || expected == null || expected.isBlank()
            || editToken == null || editToken.isBlank()) {
            throw new TourException(403, "仅原提交浏览器可修改或删除该访客批注");
        }
        boolean matched = MessageDigest.isEqual(
            expected.getBytes(StandardCharsets.UTF_8),
            editToken.trim().getBytes(StandardCharsets.UTF_8)
        );
        if (!matched) {
            throw new TourException(403, "仅原提交浏览器可修改或删除该访客批注");
        }
        return existing;
    }

    private static String generateGuestEditToken() {
        byte[] bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public StoredAsset loadPhoto(Long tourId, Long annotationId, AuthenticatedUser principal) {
        InteractiveTour tour = tourService.requireViewable(tourId, principal);
        return loadPhotoForTour(tour.getId(), annotationId);
    }

    StoredAsset loadPhotoForTour(Long tourId, Long annotationId) {
        TourAnnotation existing = requireForTour(tourId, annotationId);
        if (existing.getPhotoStoredName() == null || existing.getPhotoStoredName().isBlank()) {
            throw TourException.notFound();
        }
        Path path = resolvePhoto(tourId, existing.getPhotoStoredName());
        if (path == null || !Files.isRegularFile(path)) {
            throw TourException.notFound();
        }
        try {
            return new StoredAsset(path, existing.getPhotoContentType(), Files.size(path), existing.getPhotoStoredName());
        } catch (IOException e) {
            throw TourException.notFound();
        }
    }

    // =====================================================================
    // 后台审阅
    // =====================================================================

    public Map<String, Object> listAdmin(String status, Long tourId, Long userId, String keyword, int page, int size) {
        if (page < 1 || size < 1 || size > 100) throw new TourException(400, "分页参数无效");
        String st = status == null || status.isBlank() ? null : status.trim().toLowerCase(Locale.ROOT);
        if (st != null && !STATUSES.contains(st)) throw new TourException(400, "状态筛选无效");
        String kw = keyword == null ? null : keyword.trim();
        long offset = (long) (page - 1) * size;
        if (offset > Integer.MAX_VALUE) throw new TourException(400, "分页范围过大");

        List<TourAnnotationView> list = annotationMapper.findAdminList(st, tourId, userId, kw, (int) offset, size)
            .stream().map(this::toView).toList();
        Map<String, Object> data = new HashMap<>();
        data.put("list", list);
        data.put("total", annotationMapper.countAdminList(st, tourId, userId, kw));
        data.put("openCount", annotationMapper.countByStatus("open"));
        data.put("inProgressCount", annotationMapper.countByStatus("in_progress"));
        data.put("page", page);
        data.put("size", size);
        return data;
    }

    public TourAnnotationView review(Long annotationId, TourAnnotationReviewRequest req, Long adminId) {
        TourAnnotation existing = annotationId == null ? null : annotationMapper.findById(annotationId);
        if (existing == null) throw new TourException(404, "批注不存在");
        if (req == null) throw new TourException(400, "审阅参数不能为空");

        String nextStatus = req.getStatus() == null || req.getStatus().isBlank()
            ? existing.getStatus()
            : req.getStatus().trim().toLowerCase(Locale.ROOT);
        if (!STATUSES.contains(nextStatus)) throw new TourException(400, "状态仅支持 open / in_progress / resolved");

        String reply = req.getAdminReply() == null ? existing.getAdminReply() : cleanOptional(req.getAdminReply(), MAX_CONTENT_LEN);
        existing.setStatus(nextStatus);
        existing.setAdminReply(reply);
        existing.setReviewedBy(adminId);
        existing.setReviewedAt(LocalDateTime.now());
        versions.lock(existing.getTourId());
        versions.db.update("INSERT INTO tour_review_events(annotation_id,rev,reviewer,status,reply) VALUES(?,?,?,?,?)",
            annotationId,Math.max(1,versions.latest(existing.getTourId())),adminId,nextStatus,reply);
        annotationMapper.updateReview(existing);
        return toView(annotationMapper.findById(existing.getId()));
    }

    public void deleteAdmin(Long annotationId) {
        TourAnnotation existing = annotationId == null ? null : annotationMapper.findById(annotationId);
        if (existing == null) throw new TourException(404, "批注不存在");
        versions.checkWrite(existing.getTourId(),annotationId,versions.origin(annotationId));
        annotationMapper.deleteById(existing.getId());
        deletePhotoQuietly(existing.getTourId(), existing.getPhotoStoredName());
    }

    // =====================================================================
    // 内部工具
    // =====================================================================

    private TourAnnotation requireForTour(Long tourId, Long annotationId) {
        TourAnnotation a = annotationId == null ? null : annotationMapper.findById(annotationId);
        if (a == null || !tourId.equals(a.getTourId())) throw TourException.notFound();
        return a;
    }

    private TourAnnotationView toView(TourAnnotation a) {
        return toView(a,false);
    }

    private TourAnnotationView toView(TourAnnotation a,boolean draft) {
        String displayUser = a.getUserId() == null ? "访客" : a.getUserName();
        return new TourAnnotationView(
            a.getId(),
            a.getTourId(),
            a.getTourTitle(),
            a.getTourBadge(),
            a.getUserId(),
            displayUser,
            a.getUserEmail(),
            a.getCategory(),
            a.getContent(),
            new double[]{a.getPosX(), a.getPosY(), a.getPosZ()},
            parseVec3(a.getCameraPosJson()),
            parseVec3(a.getCameraTargetJson()),
            a.getRoomKey(),
            a.getPovId(),
            Integer.valueOf(1).equals(a.getIsBird()),
            a.getLighting(),
            a.getPhotoStoredName() != null && !a.getPhotoStoredName().isBlank(),
            a.getStatus(),
            a.getAdminReply(),
            a.getReviewerName(),
            a.getReviewedAt(),
            a.getCreatedAt(),
            a.getUpdatedAt(), versions.origin(a.getId()), versions.placements(a.getTourId(),a.getId(),draft),
            versions.reviews(a.getId())
        );
    }

    private double[] parseVec3(String json) {
        if (json == null || json.isBlank()) return new double[]{0, 0, 0};
        try {
            double[] arr = objectMapper.readValue(json, double[].class);
            return arr != null && arr.length == 3 ? arr : new double[]{0, 0, 0};
        } catch (JsonProcessingException e) {
            return new double[]{0, 0, 0};
        }
    }

    private Path annotationDir(Long tourId) {
        return tourService.tourDir(tourId).resolve("annotations").normalize();
    }

    private Path resolvePhoto(Long tourId, String storedName) {
        if (storedName == null || storedName.isBlank()) return null;
        Path dir = annotationDir(tourId);
        Path p = dir.resolve(storedName).normalize();
        return p.startsWith(dir) ? p : null;
    }

    private void deletePhotoQuietly(Long tourId, String storedName) {
        deleteQuietly(resolvePhoto(tourId, storedName));
    }

    private static void deleteQuietly(Path path) {
        if (path == null) return;
        try { Files.deleteIfExists(path); } catch (IOException ignored) { }
    }

    private static String normalizeCategory(String raw) {
        if (raw == null || raw.isBlank()) return "other";
        String c = raw.trim().toLowerCase(Locale.ROOT);
        if (!CATEGORIES.contains(c)) throw new TourException(400, "批注分类无效");
        return c;
    }

    private static double[] requireVec3(double[] v, String label) {
        if (v == null || v.length != 3) throw new TourException(400, label + " 必须是 3 个数字");
        for (double n : v) {
            if (!Double.isFinite(n)) throw new TourException(400, label + " 包含无效数值");
        }
        return v;
    }

    private static String cleanText(String raw, int max) {
        if (raw == null) return null;
        String s = raw.trim();
        if (s.isEmpty() || s.length() > max) return null;
        return s;
    }

    private static String cleanOptional(String raw, int max) {
        String s = raw.trim();
        if (s.isEmpty()) return null;
        if (s.length() > max) throw new TourException(400, "回复内容不能超过 " + max + " 字");
        return s;
    }

    private static String truncate(String raw, int max) {
        if (raw == null || raw.isBlank()) return null;
        String s = raw.trim();
        return s.length() <= max ? s : s.substring(0, max);
    }
}
