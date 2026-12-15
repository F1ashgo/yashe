package com.yashe.service;

import com.yashe.dto.MemberPromoView;
import com.yashe.dto.PromoCodeRequest;
import com.yashe.dto.PromoRedemptionView;
import com.yashe.dto.RedeemPromoRequest;
import com.yashe.entity.PromoCode;
import com.yashe.entity.User;
import com.yashe.entity.UserPromo;
import com.yashe.mapper.PromoCodeMapper;
import com.yashe.mapper.UserMapper;
import com.yashe.mapper.UserPromoMapper;
import com.yashe.util.PhoneNormalizer;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class PromoService {
    private static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");
    private static final Pattern CODE_PATTERN = Pattern.compile("^[A-Z0-9_-]{3,50}$");

    private final PromoCodeMapper promoCodeMapper;
    private final UserPromoMapper userPromoMapper;
    private final UserMapper userMapper;

    public PromoService(
        PromoCodeMapper promoCodeMapper,
        UserPromoMapper userPromoMapper,
        UserMapper userMapper
    ) {
        this.promoCodeMapper = promoCodeMapper;
        this.userPromoMapper = userPromoMapper;
        this.userMapper = userMapper;
    }

    public List<MemberPromoView> getMemberPromos(Long userId) {
        User user = userMapper.findById(userId);
        if (user == null) {
            throw new PromoException(404, "用户不存在");
        }
        String phoneNormalized = PhoneNormalizer.normalize(user.getPhone());
        List<PromoCode> visible = promoCodeMapper.findVisibleForMember(userId);
        Map<Long, UserPromo> activeByPromo = indexActiveByPromo(userId, phoneNormalized);
        LocalDate today = LocalDate.now(SHANGHAI);

        return visible.stream()
            .map(promo -> toMemberPromoView(promo, activeByPromo.get(promo.getId()), userId, today, false))
            .toList();
    }

    public Map<String, Object> getAdminMemberPromoOverview(Long userId) {
        User user = userMapper.findById(userId);
        if (user == null) {
            throw new PromoException(404, "会员不存在");
        }
        String phoneNormalized = PhoneNormalizer.normalize(user.getPhone());
        List<PromoCode> allPromos = promoCodeMapper.findAll();
        Map<Long, UserPromo> activeByPromo = indexActiveByPromo(userId, phoneNormalized);
        LocalDate today = LocalDate.now(SHANGHAI);

        List<MemberPromoView> promos = allPromos.stream()
            .map(promo -> toMemberPromoView(promo, activeByPromo.get(promo.getId()), userId, today, true))
            .toList();
        List<PromoRedemptionView> history = userPromoMapper.findRedemptionsByUserId(userId);

        Map<String, Object> result = new HashMap<>();
        result.put("promos", promos);
        result.put("history", history);
        return result;
    }

    public List<PromoCode> listAllPromoCodes() {
        return promoCodeMapper.findAll();
    }

    public PromoCode createPromoCode(PromoCodeRequest req) {
        String code = normalizeCode(req.getCode());
        if (code == null || !CODE_PATTERN.matcher(code).matches()) {
            throw new PromoException(400, "优惠码格式无效（需 3-50 位字母、数字、下划线或短横线）");
        }
        if (promoCodeMapper.findByCode(code) != null) {
            throw new PromoException(409, "该优惠码已存在");
        }

        PromoCode promo = new PromoCode();
        promo.setCode(code);
        promo.setUsedCount(0);
        applyAndValidatePromoFields(promo, req, true);

        try {
            promoCodeMapper.insert(promo);
        } catch (DataIntegrityViolationException ex) {
            throw new PromoException(409, "该优惠码已存在");
        }
        return promoCodeMapper.findById(promo.getId());
    }

    public PromoCode updatePromoCode(Long id, PromoCodeRequest req) {
        PromoCode existing = promoCodeMapper.findById(id);
        if (existing == null) {
            throw new PromoException(404, "优惠码不存在");
        }
        applyAndValidatePromoFields(existing, req, false);
        promoCodeMapper.update(existing);
        return promoCodeMapper.findById(id);
    }

    public PromoCode updateStatus(Long id, Integer status) {
        if (status == null || (status != 0 && status != 1)) {
            throw new PromoException(400, "状态值无效");
        }
        if (promoCodeMapper.updateStatus(id, status) == 0) {
            throw new PromoException(404, "优惠码不存在");
        }
        return promoCodeMapper.findById(id);
    }

    public PromoCode updateVisibility(Long id, Integer isPublic) {
        if (isPublic == null || (isPublic != 0 && isPublic != 1)) {
            throw new PromoException(400, "可见性参数无效");
        }
        if (promoCodeMapper.updateVisibility(id, isPublic) == 0) {
            throw new PromoException(404, "优惠码不存在");
        }
        return promoCodeMapper.findById(id);
    }

    @Transactional
    public PromoRedemptionView redeem(RedeemPromoRequest req, Long adminId) {
        if (req.getUserId() == null) {
            throw new PromoException(400, "请选择要核销的会员");
        }
        User member = userMapper.findById(req.getUserId());
        if (member == null) {
            throw new PromoException(404, "会员不存在");
        }

        PromoCode promo = resolvePromo(req);
        if (promo == null) {
            throw new PromoException(404, "优惠码不存在");
        }

        LocalDate today = LocalDate.now(SHANGHAI);
        validatePromoEligibilityForRedeem(promo, today);

        if (userPromoMapper.findActiveByUserAndPromo(member.getId(), promo.getId()) != null) {
            throw new PromoException(409, "该会员已使用过此优惠码，每人限用一次");
        }

        String phoneNormalized = PhoneNormalizer.normalize(member.getPhone());
        if (phoneNormalized != null
            && userPromoMapper.findActiveByPhoneAndPromo(phoneNormalized, promo.getId()) != null) {
            throw new PromoException(409, "该手机号对应的账号已使用过此优惠码，每人限用一次");
        }

        int incremented = promoCodeMapper.incrementUsedCountIfEligible(promo.getId(), today);
        if (incremented == 0) {
            PromoCode latest = promoCodeMapper.findById(promo.getId());
            if (latest == null) {
                throw new PromoException(404, "优惠码不存在");
            }
            validatePromoEligibilityForRedeem(latest, today);
            throw new PromoException(409, "优惠码核销失败，请刷新后重试");
        }

        UserPromo record = new UserPromo();
        record.setUserId(member.getId());
        record.setPromoId(promo.getId());
        record.setStatus(UserPromo.STATUS_USED);
        record.setActiveLock(1);
        record.setPhoneNormalized(phoneNormalized);
        record.setRedeemedBy(adminId);
        record.setNote(blankToNull(req.getNote()));
        record.setUsedAt(LocalDateTime.now(SHANGHAI));

        try {
            userPromoMapper.insert(record);
        } catch (DataIntegrityViolationException ex) {
            throw new PromoException(409, "该会员或同手机号账号已使用过此优惠码，每人限用一次");
        }

        return userPromoMapper.findRedemptionViewById(record.getId());
    }

    @Transactional
    public PromoRedemptionView revoke(Long redemptionId, String reason, Long adminId) {
        UserPromo existing = userPromoMapper.findById(redemptionId);
        if (existing == null) {
            throw new PromoException(404, "核销记录不存在");
        }
        if (!UserPromo.STATUS_USED.equals(existing.getStatus()) || existing.getActiveLock() == null) {
            throw new PromoException(409, "该核销记录已撤销，无需重复操作");
        }

        int updated = userPromoMapper.revokeActive(
            redemptionId,
            adminId,
            LocalDateTime.now(SHANGHAI),
            blankToNull(reason)
        );
        if (updated == 0) {
            throw new PromoException(409, "该核销记录已撤销，无需重复操作");
        }
        promoCodeMapper.decrementUsedCount(existing.getPromoId());
        return userPromoMapper.findRedemptionViewById(redemptionId);
    }

    public Map<String, Object> listRedemptions(Long promoId, String status, String keyword, int page, int size) {
        if (page < 1 || size < 1 || size > 100) {
            throw new PromoException(400, "分页参数无效");
        }
        String safeStatus = blankToNull(status);
        if (safeStatus != null
            && !UserPromo.STATUS_USED.equals(safeStatus)
            && !UserPromo.STATUS_REVOKED.equals(safeStatus)) {
            throw new PromoException(400, "状态筛选参数无效");
        }
        String safeKeyword = blankToNull(keyword);
        long rawOffset = (long) (page - 1) * size;
        if (rawOffset > Integer.MAX_VALUE) {
            throw new PromoException(400, "分页范围过大");
        }
        int offset = (int) rawOffset;

        List<PromoRedemptionView> list = userPromoMapper.findRedemptions(promoId, safeStatus, safeKeyword, offset, size);
        int total = userPromoMapper.countRedemptions(promoId, safeStatus, safeKeyword);

        Map<String, Object> data = new HashMap<>();
        data.put("list", list);
        data.put("total", total);
        data.put("page", page);
        data.put("size", size);
        return data;
    }

    private PromoCode resolvePromo(RedeemPromoRequest req) {
        if (req.getPromoId() != null) {
            return promoCodeMapper.findById(req.getPromoId());
        }
        String code = normalizeCode(req.getPromoCode());
        if (code == null) {
            throw new PromoException(400, "请选择优惠码");
        }
        return promoCodeMapper.findByCode(code);
    }

    private void validatePromoEligibilityForRedeem(PromoCode promo, LocalDate today) {
        if (promo.getStatus() == null || promo.getStatus() != 1) {
            throw new PromoException(400, "该优惠码已停用");
        }
        if (promo.getValidFrom() != null && today.isBefore(promo.getValidFrom())) {
            throw new PromoException(400, "该优惠码尚未生效");
        }
        if (promo.getValidUntil() != null && today.isAfter(promo.getValidUntil())) {
            throw new PromoException(400, "该优惠码已过期");
        }
        int used = promo.getUsedCount() == null ? 0 : promo.getUsedCount();
        if (promo.getMaxUses() != null && used >= promo.getMaxUses()) {
            throw new PromoException(409, "该优惠码已达到最大使用次数");
        }
    }

    private void applyAndValidatePromoFields(PromoCode promo, PromoCodeRequest req, boolean isCreate) {
        BigDecimal discount = req.getDiscount();
        BigDecimal amount = req.getAmount();
        boolean hasDiscount = discount != null;
        boolean hasAmount = amount != null;
        if (hasDiscount == hasAmount) {
            throw new PromoException(400, "折扣比例与抵扣金额必须且只能填写其中一项");
        }
        if (hasDiscount) {
            if (discount.compareTo(BigDecimal.ZERO) <= 0 || discount.compareTo(BigDecimal.ONE) >= 0) {
                throw new PromoException(400, "折扣比例需在 0 到 1 之间（如 0.90 表示 9 折）");
            }
        }
        if (hasAmount && amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new PromoException(400, "抵扣金额必须大于 0");
        }
        if (req.getValidFrom() != null && req.getValidUntil() != null
            && req.getValidFrom().isAfter(req.getValidUntil())) {
            throw new PromoException(400, "生效日期不能晚于失效日期");
        }
        if (req.getMaxUses() != null) {
            if (req.getMaxUses() < 1) {
                throw new PromoException(400, "最大使用次数必须大于等于 1");
            }
            int currentUsed = promo.getUsedCount() == null ? 0 : promo.getUsedCount();
            if (!isCreate && req.getMaxUses() < currentUsed) {
                throw new PromoException(400, "最大使用次数不能小于已使用次数（" + currentUsed + "）");
            }
        }

        Integer isPublic = req.getIsPublic() != null ? req.getIsPublic() : (isCreate ? 1 : promo.getIsPublic());
        if (isPublic == null || (isPublic != 0 && isPublic != 1)) {
            throw new PromoException(400, "可见性参数无效");
        }
        Integer status = req.getStatus() != null ? req.getStatus() : (isCreate ? 1 : promo.getStatus());
        if (status == null || (status != 0 && status != 1)) {
            throw new PromoException(400, "状态值无效");
        }

        promo.setLabel(blankToNull(req.getLabel()));
        promo.setDiscount(discount);
        promo.setAmount(amount);
        promo.setMaxUses(req.getMaxUses());
        promo.setValidFrom(req.getValidFrom());
        promo.setValidUntil(req.getValidUntil());
        promo.setIsPublic(isPublic);
        promo.setStatus(status);
    }

    private Map<Long, UserPromo> indexActiveByPromo(Long userId, String phoneNormalized) {
        List<UserPromo> activeList = userPromoMapper.findActiveByUserOrPhone(userId, phoneNormalized);
        Map<Long, UserPromo> byPromo = new HashMap<>();
        for (UserPromo up : activeList) {
            UserPromo existing = byPromo.get(up.getPromoId());
            if (existing == null || userId.equals(up.getUserId())) {
                byPromo.put(up.getPromoId(), up);
            }
        }
        return byPromo;
    }

    private MemberPromoView toMemberPromoView(
        PromoCode promo,
        UserPromo active,
        Long userId,
        LocalDate today,
        boolean includeAuditDetails
    ) {
        MemberPromoView view = new MemberPromoView();
        view.setId(promo.getId());
        view.setCode(promo.getCode());
        view.setLabel(promo.getLabel());
        view.setDiscount(promo.getDiscount());
        view.setAmount(promo.getAmount());
        view.setMaxUses(promo.getMaxUses());
        view.setUsedCount(promo.getUsedCount());
        view.setValidFrom(promo.getValidFrom());
        view.setValidUntil(promo.getValidUntil());
        view.setIsPublic(promo.getIsPublic());
        view.setStatus(promo.getStatus());

        if (active != null) {
            boolean sameUser = userId.equals(active.getUserId());
            view.setMemberStatus("USED");
            view.setUsedBySamePhone(!sameUser);
            view.setUsedAt(active.getUsedAt());
            if (sameUser || includeAuditDetails) {
                view.setRedemptionId(active.getId());
                view.setNote(active.getNote());
            }
            return view;
        }

        if (promo.getStatus() == null || promo.getStatus() != 1) {
            view.setMemberStatus("DISABLED");
        } else if (promo.getValidUntil() != null && today.isAfter(promo.getValidUntil())) {
            view.setMemberStatus("EXPIRED");
        } else if (promo.getValidFrom() != null && today.isBefore(promo.getValidFrom())) {
            view.setMemberStatus("UPCOMING");
        } else if (promo.getMaxUses() != null
            && (promo.getUsedCount() == null ? 0 : promo.getUsedCount()) >= promo.getMaxUses()) {
            view.setMemberStatus("EXHAUSTED");
        } else {
            view.setMemberStatus("AVAILABLE");
        }
        return view;
    }

    private String normalizeCode(String raw) {
        String trimmed = blankToNull(raw);
        return trimmed == null ? null : trimmed.toUpperCase(Locale.ROOT);
    }

    private String blankToNull(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
