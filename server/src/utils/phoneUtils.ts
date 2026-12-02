/**
 * Ethiopian Phone Number Utilities
 *
 * Ethio Telecom: starts with 9 (e.g. 0911223344)
 * Safaricom Ethiopia: starts with 7 (e.g. 0712345678)
 */

/**
 * Normalizes any Ethiopian phone number input into standardized E.164 format:
 * Example: '0911223344' -> '+251911223344'
 * Example: '0712345678' -> '+251712345678'
 * Example: '+251 911-223-344' -> '+251911223344'
 * 
 * Returns normalized string or null if invalid.
 */
export function normalizeEthiopianPhone(input?: string | null): string | null {
    if (!input) return null;

    // Remove all whitespace, dashes, brackets, etc.
    let cleaned = input.trim().replace(/[\s\-\(\)\.]/g, '');

    // Handle leading '+'
    if (cleaned.startsWith('+')) {
        cleaned = cleaned.substring(1);
    }

    // Now format should be either:
    // '2519XXXXXXXX' or '2517XXXXXXXX' (12 digits)
    // '09XXXXXXXX' or '07XXXXXXXX' (10 digits)
    // '9XXXXXXXX' or '7XXXXXXXX' (9 digits)

    if (cleaned.startsWith('251')) {
        const localPart = cleaned.substring(3);
        if (/^[79]\d{8}$/.test(localPart)) {
            return `+251${localPart}`;
        }
        return null;
    }

    if (cleaned.startsWith('0')) {
        const localPart = cleaned.substring(1);
        if (/^[79]\d{8}$/.test(localPart)) {
            return `+251${localPart}`;
        }
        return null;
    }

    if (/^[79]\d{8}$/.test(cleaned)) {
        return `+251${cleaned}`;
    }

    return null;
}

/**
 * Masks a phone number for public feeds:
 * Example: '+251911223344' -> '+251 91 •••• 44'
 */
export function maskPhoneNumber(phone?: string | null): string {
    if (!phone) return '••••••••••••';
    const normalized = normalizeEthiopianPhone(phone);
    if (!normalized || normalized.length < 13) {
        return '••••••••••••';
    }
    // +251 91 •••• 44
    return `${normalized.slice(0, 4)} ${normalized.slice(4, 6)} •••• ${normalized.slice(-2)}`;
}
