package com.yashe.util;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PhoneNormalizerTest {

    @Test
    void normalizesSpacingHyphensAndChinaPrefix() {
        assertThat(PhoneNormalizer.normalize("138-0013-8000")).isEqualTo("13800138000");
        assertThat(PhoneNormalizer.normalize(" +86 138 0013 8000 ")).isEqualTo("13800138000");
        assertThat(PhoneNormalizer.normalize("0086-13800138000")).isEqualTo("13800138000");
        assertThat(PhoneNormalizer.normalize("(138)00138000")).isEqualTo("13800138000");
    }

    @Test
    void returnsNullForNullOrBlank() {
        assertThat(PhoneNormalizer.normalize(null)).isNull();
        assertThat(PhoneNormalizer.normalize("   ")).isNull();
        assertThat(PhoneNormalizer.normalize("---")).isNull();
    }
}
