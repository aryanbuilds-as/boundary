/**
 * Normalizes a mobile number to E.164-like international format.
 * Examples:
 *   "+91 98765-43210" -> "+919876543210"
 *   "00919876543210"  -> "+919876543210"
 *   "9876543210"      -> "+919876543210" (defaultCountryCode = '+91')
 */
export function normalizePhone(rawPhone, defaultCountryCode = '+91') {
  if (typeof rawPhone !== 'string') return '';
  const trimmed = rawPhone.trim();
  if (!trimmed) return '';

  // Remove spaces, dashes, parentheses, dots
  let cleaned = trimmed.replace(/[\s\-().]/g, '');

  if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.slice(2);
  }

  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1).replace(/\D/g, '');
    return digits ? `+${digits}` : '';
  }

  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';

  // Local 10-digit number -> prepend default country code
  if (digits.length === 10 && defaultCountryCode) {
    const cc = defaultCountryCode.startsWith('+') ? defaultCountryCode : `+${defaultCountryCode}`;
    return `${cc}${digits}`;
  }

  // Already includes country code without '+'
  if (digits.length >= 11 && digits.length <= 15) {
    return `+${digits}`;
  }

  return `+${digits}`;
}

export function isValidNormalizedPhone(phone) {
  return /^\+[1-9]\d{6,14}$/.test(phone || '');
}
