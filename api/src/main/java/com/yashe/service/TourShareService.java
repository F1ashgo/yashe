package com.yashe.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.yashe.dto.TourAnnotationCreateRequest;
import com.yashe.dto.TourAnnotationView;
import com.yashe.dto.TourDetailView;
import com.yashe.dto.TourShareLinkRequest;
import com.yashe.dto.TourShareLinkView;
import com.yashe.entity.InteractiveTour;
import com.yashe.entity.TourShareLink;
import com.yashe.mapper.InteractiveTourMapper;
import com.yashe.mapper.TourShareLinkMapper;
import com.yashe.service.InteractiveTourService.StoredAsset;
import com.yashe.service.TourAnnotationService.GuestCreatedAnnotation;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/** 3D 方案公开免登录分享链接服务。 */
@Service
public class TourShareService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int MAX_EXPIRY_DAYS = 3650;

    private final TourShareLinkMapper shareLinkMapper;
    private final InteractiveTourMapper tourMapper;
    private final InteractiveTourService tourService;
    private final TourAnnotationService annotationService;

    public record SharedTourBundle(
        TourDetailView tour,
        List<TourDetailView> siblings,
        boolean allowComments,
        LocalDateTime expiresAt
    ) {}

    public TourShareService(
        TourShareLinkMapper shareLinkMapper,
        InteractiveTourMapper tourMapper,
        InteractiveTourService tourService,
        TourAnnotationService annotationService
    ) {
        this.shareLinkMapper = shareLinkMapper;
        this.tourMapper = tourMapper;
        this.tourService = tourService;
        this.annotationService = annotationService;
    }

    // =====================================================================
    // 后台管理
    // =====================================================================

    public TourShareLinkView getShareLink(Long tourId) {
        requireTour(tourId);
        TourShareLink link = shareLinkMapper.findByTourId(tourId);
        return link == null ? null : toView(link);
    }

    @org.springframework.transaction.annotation.Transactional
    public TourShareLinkView upsertShareLink(Long tourId, TourShareLinkRequest req, Long adminId) {
        requireTour(tourId);
        boolean allowComments = req == null || req.getAllowComments() == null || req.getAllowComments();
        Integer expiryDays = req == null ? null : req.getExpiryDays();
        LocalDateTime expiresAt = null;
        if (expiryDays != null) {
            if (expiryDays < 1 || expiryDays > MAX_EXPIRY_DAYS) {
                throw new TourException(400, "有效期天数须在 1 到 " + MAX_EXPIRY_DAYS + " 天之间");
            }
            expiresAt = LocalDateTime.now().plusDays(expiryDays);
        }

        TourShareLink existing = shareLinkMapper.findByTourId(tourId);
        if (existing != null) {
            if (req != null && Boolean.TRUE.equals(req.getRegenerate())) {
                existing.setShareToken(generateToken());
            }
            existing.setAllowComments(allowComments ? 1 : 0);
            existing.setExpiresAt(expiresAt);
            shareLinkMapper.update(existing);
        } else {
            TourShareLink created = new TourShareLink();
            created.setTourId(tourId);
            created.setShareToken(generateToken());
            created.setAllowComments(allowComments ? 1 : 0);
            created.setExpiresAt(expiresAt);
            created.setCreatedBy(adminId);
            shareLinkMapper.insert(created);
        }
        archiveShared(tourId,adminId);
        return toView(shareLinkMapper.findByTourId(tourId));
    }

    public void archiveShared(Long id,Long author) {
        tourService.baseline(id,author);
        var primary=tourService.published(id,null);
        for (Long other:collectSiblingIds(primary)) {
            var candidate=tourMapper.findById(other);
            if (candidate!=null && primary.userId().equals(candidate.getUserId()))
                tourService.baseline(other,author);
        }
    }

    public Long allowed(String token,Long id) {
        return requireAllowedPlanId(requireActiveLink(token),id);
    }

    private TourDetailView guestView(TourDetailView t) {
        return new TourDetailView(t.id(),null,null,null,t.title(),t.subtitle(),t.badge(),
            t.coverAssetKey(),t.sceneType(),t.modelAssetKey(),t.status(),t.sceneConfig(),t.assets(),
            t.createdAt(),t.updatedAt(),t.revision(),t.versions(),null);
    }

    public TourDetailView version(String token,Long id,int rev) {
        return guestView(tourService.published(allowed(token,id),rev));
    }

    public StoredAsset versionAsset(String token,Long id,int rev,String key) {
        return tourService.archivedAsset(allowed(token,id),rev,key);
    }

    public void revokeShareLink(Long tourId) {
        requireTour(tourId);
        shareLinkMapper.deleteByTourId(tourId);
    }

    // =====================================================================
    // 公开访客访问
    // =====================================================================

    public SharedTourBundle getSharedBundle(String token) {
        TourShareLink link = requireActiveLink(token);
        TourDetailView primary = loadPrimaryOrNotFound(link.getTourId());
        List<TourDetailView> siblings = new ArrayList<>();
        for (Long siblingId : collectSiblingIds(primary)) {
            InteractiveTour candidate = tourMapper.findById(siblingId);
            if (candidate != null && tourService.versions().latest(siblingId)>0 && Objects.equals(candidate.getUserId(), primary.userId())) {
                siblings.add(guestView(tourService.published(siblingId,null)));
            }
        }
        return new SharedTourBundle(guestView(primary), siblings, isAllowComments(link), link.getExpiresAt());
    }

    public StoredAsset loadSharedAsset(String token, Long planId, String assetKey) {
        TourShareLink link = requireActiveLink(token);
        Long validPlanId = requireAllowedPlanId(link, planId);
        return tourService.archivedAsset(validPlanId,null,assetKey);
    }

    public List<TourAnnotationView> listSharedAnnotations(String token, Long planId) {
        TourShareLink link = requireActiveLink(token);
        Long validPlanId = requireAllowedPlanId(link, planId);
        return annotationService.listByTourId(validPlanId).stream().map(a -> new TourAnnotationView(
            a.id(),a.tourId(),a.tourTitle(),a.tourBadge(),null,a.userId()==null?"访客":"客户",null,
            a.category(),a.content(),a.pos(),a.cameraPos(),a.cameraTarget(),a.roomKey(),a.povId(),a.isBird(),
            a.lighting(),a.hasPhoto(),a.status(),a.adminReply(),a.reviewerName(),a.reviewedAt(),a.createdAt(),
            a.updatedAt(),a.originRevision(),a.placements(),a.reviews())).toList();
    }

    public GuestCreatedAnnotation createGuestAnnotation(
        String token,
        Long planId,
        TourAnnotationCreateRequest req,
        MultipartFile photo
    ) {
        TourShareLink link = requireActiveLink(token);
        if (!isAllowComments(link)) {
            throw new TourException(403, "该分享链接仅支持浏览，暂未开放批注");
        }
        Long validPlanId = requireAllowedPlanId(link, planId);
        return annotationService.createForGuest(validPlanId, req, photo);
    }

    public TourAnnotationView updateGuestAnnotation(
        String token,
        Long planId,
        Long annotationId,
        String editToken,
        TourAnnotationCreateRequest req,
        MultipartFile photo
    ) {
        TourShareLink link = requireActiveLink(token);
        if (!isAllowComments(link)) {
            throw new TourException(403, "该分享链接仅支持浏览，暂未开放批注");
        }
        Long validPlanId = requireAllowedPlanId(link, planId);
        return annotationService.updateForGuest(validPlanId, annotationId, editToken, req, photo);
    }

    public void deleteGuestAnnotation(String token, Long planId, Long annotationId, String editToken) {
        TourShareLink link = requireActiveLink(token);
        if (!isAllowComments(link)) {
            throw new TourException(403, "该分享链接仅支持浏览，暂未开放批注");
        }
        Long validPlanId = requireAllowedPlanId(link, planId);
        annotationService.deleteForGuest(validPlanId, annotationId, editToken);
    }

    public StoredAsset loadSharedAnnotationPhoto(String token, Long planId, Long annotationId) {
        TourShareLink link = requireActiveLink(token);
        Long validPlanId = requireAllowedPlanId(link, planId);
        return annotationService.loadPhotoForTour(validPlanId, annotationId);
    }

    // =====================================================================
    // 内部工具
    // =====================================================================

    private InteractiveTour requireTour(Long tourId) {
        InteractiveTour tour = tourId == null ? null : tourMapper.findById(tourId);
        if (tour == null) throw new TourException(404, "方案不存在");
        return tour;
    }

    private TourShareLink requireActiveLink(String token) {
        if (token == null || token.isBlank()) throw TourException.notFound();
        TourShareLink link = shareLinkMapper.findByToken(token.trim());
        if (link == null || isExpired(link)) throw TourException.notFound();
        return link;
    }

    private TourDetailView loadPrimaryOrNotFound(Long tourId) {
        if (tourId == null || tourMapper.findById(tourId) == null) {
            throw TourException.notFound();
        }
        return tourService.published(tourId,null);
    }

    private Long requireAllowedPlanId(TourShareLink link, Long planId) {
        if (planId == null) throw TourException.notFound();
        TourDetailView primary = loadPrimaryOrNotFound(link.getTourId());
        if (planId.equals(primary.id())) return planId;
        Set<Long> siblingIds = collectSiblingIds(primary);
        if (!siblingIds.contains(planId)) throw TourException.notFound();
        InteractiveTour sibling = tourMapper.findById(planId);
        if (sibling == null || tourService.versions().latest(planId)==0 || !Objects.equals(sibling.getUserId(), primary.userId())) {
            throw TourException.notFound();
        }
        return planId;
    }

    private Set<Long> collectSiblingIds(TourDetailView primary) {
        Set<Long> ids = new LinkedHashSet<>();
        JsonNode cfg = primary.sceneConfig();
        if (cfg == null || !cfg.isObject()) return ids;

        JsonNode arr = cfg.get("comparisonTourIds");
        if (arr != null && arr.isArray()) {
            for (JsonNode item : arr) {
                if (item != null && item.isIntegralNumber()) {
                    long id = item.asLong();
                    if (id > 0 && !Objects.equals(id, primary.id())) {
                        ids.add(id);
                    }
                }
            }
        }
        JsonNode single = cfg.get("comparisonTourId");
        if (single != null && single.isIntegralNumber()) {
            long id = single.asLong();
            if (id > 0 && !Objects.equals(id, primary.id())) {
                ids.add(id);
            }
        }
        return ids;
    }

    private static boolean isAllowComments(TourShareLink link) {
        return !Integer.valueOf(0).equals(link.getAllowComments());
    }

    private static boolean isExpired(TourShareLink link) {
        return link.getExpiresAt() != null && link.getExpiresAt().isBefore(LocalDateTime.now());
    }

    private static TourShareLinkView toView(TourShareLink link) {
        return new TourShareLinkView(
            link.getTourId(),
            link.getShareToken(),
            isAllowComments(link),
            link.getExpiresAt(),
            isExpired(link),
            link.getCreatedAt(),
            link.getUpdatedAt()
        );
    }

    private static String generateToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
