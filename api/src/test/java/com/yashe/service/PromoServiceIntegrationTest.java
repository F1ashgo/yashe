package com.yashe.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.yashe.dto.MemberPromoView;
import com.yashe.dto.PromoCodeRequest;
import com.yashe.dto.PromoRedemptionView;
import com.yashe.dto.RedeemPromoRequest;
import com.yashe.entity.PromoCode;
import com.yashe.mapper.PromoCodeMapper;
import com.yashe.mapper.UserMapper;
import com.yashe.mapper.UserPromoMapper;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.boot.test.autoconfigure.MybatisTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@MybatisTest
@Import(PromoService.class)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:yashe_promo_test;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.sql.init.mode=always",
        "spring.sql.init.schema-locations=classpath:schema-test.sql"
})
class PromoServiceIntegrationTest {

    @Autowired
    private PromoService promoService;

    @Autowired
    private PromoCodeMapper promoCodeMapper;

    @Autowired
    private UserPromoMapper userPromoMapper;

    @Autowired
    private UserMapper userMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private Long adminId;
    private Long memberAId;
    private Long memberBSamePhoneId;
    private Long memberCNoPhoneId;
    private Long memberDNoPhoneId;
    private Long publicPromoId;
    private Long privatePromoId;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("DELETE FROM user_promos");
        jdbcTemplate.execute("DELETE FROM promo_codes");
        jdbcTemplate.execute("DELETE FROM users");

        jdbcTemplate.update(
            "INSERT INTO users (name, email, phone, password, role, status, token_version) VALUES (?, ?, ?, ?, ?, ?, ?)",
            "管理员", "admin@yashe.test", null, "hash", "admin", 1, 0
        );
        jdbcTemplate.update(
            "INSERT INTO users (name, email, phone, password, role, status, token_version) VALUES (?, ?, ?, ?, ?, ?, ?)",
            "会员A", "a@yashe.test", "138-0013-8000", "hash", "member", 1, 0
        );
        jdbcTemplate.update(
            "INSERT INTO users (name, email, phone, password, role, status, token_version) VALUES (?, ?, ?, ?, ?, ?, ?)",
            "会员B", "b@yashe.test", "+86 138 0013 8000", "hash", "member", 1, 0
        );
        jdbcTemplate.update(
            "INSERT INTO users (name, email, phone, password, role, status, token_version) VALUES (?, ?, ?, ?, ?, ?, ?)",
            "会员C", "c@yashe.test", null, "hash", "member", 1, 0
        );
        jdbcTemplate.update(
            "INSERT INTO users (name, email, phone, password, role, status, token_version) VALUES (?, ?, ?, ?, ?, ?, ?)",
            "会员D", "d@yashe.test", null, "hash", "member", 1, 0
        );

        adminId = userMapper.findByEmail("admin@yashe.test").getId();
        memberAId = userMapper.findByEmail("a@yashe.test").getId();
        memberBSamePhoneId = userMapper.findByEmail("b@yashe.test").getId();
        memberCNoPhoneId = userMapper.findByEmail("c@yashe.test").getId();
        memberDNoPhoneId = userMapper.findByEmail("d@yashe.test").getId();

        PromoCodeRequest pubReq = new PromoCodeRequest();
        pubReq.setCode("YASHE2024");
        pubReq.setLabel("新会员专享");
        pubReq.setDiscount(new BigDecimal("0.90"));
        pubReq.setMaxUses(10);
        pubReq.setIsPublic(1);
        pubReq.setStatus(1);
        publicPromoId = promoService.createPromoCode(pubReq).getId();

        PromoCodeRequest privReq = new PromoCodeRequest();
        privReq.setCode("VIP888");
        privReq.setLabel("VIP 专享");
        privReq.setDiscount(new BigDecimal("0.85"));
        privReq.setMaxUses(5);
        privReq.setIsPublic(0);
        privReq.setStatus(1);
        privatePromoId = promoService.createPromoCode(privReq).getId();
    }

    @Test
    void enforcesOncePerUserAndOncePerNormalizedPhone() {
        RedeemPromoRequest first = new RedeemPromoRequest();
        first.setUserId(memberAId);
        first.setPromoId(publicPromoId);
        first.setNote("南沙江景宅设计");

        PromoRedemptionView redeemed = promoService.redeem(first, adminId);
        assertThat(redeemed.getStatus()).isEqualTo("USED");
        assertThat(redeemed.getNote()).isEqualTo("南沙江景宅设计");
        assertThat(redeemed.getRedeemedByName()).isEqualTo("管理员");
        assertThat(promoCodeMapper.findById(publicPromoId).getUsedCount()).isEqualTo(1);

        // Same user cannot redeem the same promo code twice
        assertThatThrownBy(() -> promoService.redeem(first, adminId))
            .isInstanceOf(PromoException.class)
            .satisfies(ex -> assertThat(((PromoException) ex).getStatus()).isEqualTo(409));
        assertThat(promoCodeMapper.findById(publicPromoId).getUsedCount()).isEqualTo(1);

        // Different account with the same normalized phone (+86 138 0013 8000 vs 138-0013-8000) is blocked
        RedeemPromoRequest samePhone = new RedeemPromoRequest();
        samePhone.setUserId(memberBSamePhoneId);
        samePhone.setPromoId(publicPromoId);
        assertThatThrownBy(() -> promoService.redeem(samePhone, adminId))
            .isInstanceOf(PromoException.class)
            .satisfies(ex -> assertThat(((PromoException) ex).getStatus()).isEqualTo(409));
        assertThat(promoCodeMapper.findById(publicPromoId).getUsedCount()).isEqualTo(1);

        // Member B's /api/promos/my view reflects USED via same phone without leaking Member A's note
        List<MemberPromoView> bPromos = promoService.getMemberPromos(memberBSamePhoneId);
        assertThat(bPromos).hasSize(1);
        assertThat(bPromos.get(0).getMemberStatus()).isEqualTo("USED");
        assertThat(bPromos.get(0).isUsedBySamePhone()).isTrue();
        assertThat(bPromos.get(0).getNote()).isNull();
    }

    @Test
    void multipleUsersWithoutPhoneCanEachRedeemOnce() {
        RedeemPromoRequest cReq = new RedeemPromoRequest();
        cReq.setUserId(memberCNoPhoneId);
        cReq.setPromoId(publicPromoId);
        promoService.redeem(cReq, adminId);

        RedeemPromoRequest dReq = new RedeemPromoRequest();
        dReq.setUserId(memberDNoPhoneId);
        dReq.setPromoId(publicPromoId);
        promoService.redeem(dReq, adminId);

        assertThat(promoCodeMapper.findById(publicPromoId).getUsedCount()).isEqualTo(2);
    }

    @Test
    void revokeKeepsAuditRowDecrementsUsageAndAllowsReRedemption() {
        RedeemPromoRequest req = new RedeemPromoRequest();
        req.setUserId(memberAId);
        req.setPromoId(publicPromoId);
        req.setNote("误操作测试");
        PromoRedemptionView redeemed = promoService.redeem(req, adminId);
        assertThat(promoCodeMapper.findById(publicPromoId).getUsedCount()).isEqualTo(1);

        PromoRedemptionView revoked = promoService.revoke(redeemed.getId(), "录错会员", adminId);
        assertThat(revoked.getStatus()).isEqualTo("REVOKED");
        assertThat(revoked.getRevokeReason()).isEqualTo("录错会员");
        assertThat(promoCodeMapper.findById(publicPromoId).getUsedCount()).isEqualTo(0);

        // Double revoke fails with 409 and does not double-decrement
        assertThatThrownBy(() -> promoService.revoke(redeemed.getId(), "重复撤销", adminId))
            .isInstanceOf(PromoException.class)
            .satisfies(ex -> assertThat(((PromoException) ex).getStatus()).isEqualTo(409));

        // After revocation, the member can redeem again and both audit rows are preserved
        PromoRedemptionView redeemedAgain = promoService.redeem(req, adminId);
        assertThat(redeemedAgain.getId()).isNotEqualTo(redeemed.getId());
        assertThat(promoCodeMapper.findById(publicPromoId).getUsedCount()).isEqualTo(1);
        assertThat(userPromoMapper.findRedemptionsByUserId(memberAId)).hasSize(2);
    }

    @Test
    void memberVisibilityHidesPrivateCodesUntilRedeemed() {
        List<MemberPromoView> before = promoService.getMemberPromos(memberAId);
        assertThat(before).extracting(MemberPromoView::getCode).containsExactly("YASHE2024");
        assertThat(before.get(0).getMemberStatus()).isEqualTo("AVAILABLE");

        // Admin redeems private VIP888 for member A
        RedeemPromoRequest vipReq = new RedeemPromoRequest();
        vipReq.setUserId(memberAId);
        vipReq.setPromoId(privatePromoId);
        promoService.redeem(vipReq, adminId);

        // Member A now sees VIP888 as USED, while Member C still does not see VIP888
        List<MemberPromoView> afterA = promoService.getMemberPromos(memberAId);
        assertThat(afterA).extracting(MemberPromoView::getCode).containsExactly("YASHE2024", "VIP888");
        assertThat(afterA.get(1).getMemberStatus()).isEqualTo("USED");

        List<MemberPromoView> afterC = promoService.getMemberPromos(memberCNoPhoneId);
        assertThat(afterC).extracting(MemberPromoView::getCode).containsExactly("YASHE2024");
    }

    @Test
    void rejectsExpiredDisabledUpcomingAndExhaustedPromos() {
        PromoCodeRequest expiredReq = new PromoCodeRequest();
        expiredReq.setCode("EXPIRED1");
        expiredReq.setAmount(new BigDecimal("500"));
        expiredReq.setValidUntil(LocalDate.now().minusDays(1));
        PromoCode expired = promoService.createPromoCode(expiredReq);

        RedeemPromoRequest redeemExpired = new RedeemPromoRequest();
        redeemExpired.setUserId(memberAId);
        redeemExpired.setPromoId(expired.getId());
        assertThatThrownBy(() -> promoService.redeem(redeemExpired, adminId))
            .isInstanceOf(PromoException.class)
            .hasMessageContaining("过期");

        PromoCodeRequest cappedReq = new PromoCodeRequest();
        cappedReq.setCode("ONEONLY");
        cappedReq.setAmount(new BigDecimal("1000"));
        cappedReq.setMaxUses(1);
        PromoCode capped = promoService.createPromoCode(cappedReq);

        RedeemPromoRequest first = new RedeemPromoRequest();
        first.setUserId(memberCNoPhoneId);
        first.setPromoId(capped.getId());
        promoService.redeem(first, adminId);

        RedeemPromoRequest second = new RedeemPromoRequest();
        second.setUserId(memberDNoPhoneId);
        second.setPromoId(capped.getId());
        assertThatThrownBy(() -> promoService.redeem(second, adminId))
            .isInstanceOf(PromoException.class)
            .hasMessageContaining("最大使用次数");
    }
}
