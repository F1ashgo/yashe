package com.yashe.util;

public final class PhoneNormalizer {
    private PhoneNormalizer() {}

    /**
     * Normalizes a user phone number for cross-account deduplication:
     * strips whitespace, hyphens, and parentheses; normalizes Mainland China
     * +86 / 0086 prefixes before an 11-digit mobile number to the 11 digits.
     * Returns null for blank input.
     */
    public static String normalize(String raw) {
        if (raw == null) {
            return null;
        }
        String cleaned = raw.replaceAll("[\\s\\-()（）]", "");
        if (cleaned.isEmpty()) {
            return null;
        }
        if (cleaned.startsWith("+86") && cleaned.length() == 14 && cleaned.substring(3).matches("\\d{11}")) {
            cleaned = cleaned.substring(3);
        } else if (cleaned.startsWith("0086") && cleaned.length() == 15 && cleaned.substring(4).matches("\\d{11}")) {
            cleaned = cleaned.substring(4);
        }
        if (cleaned.length() > 20) {
            return cleaned.substring(0, 20);
        }
        return cleaned;
    }
}
