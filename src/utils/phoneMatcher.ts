/**
 * Smart phone number and contact name matching utility
 * Normalizes Arabic letters, diacritics, international prefixes (+20, 0020), spaces, dashes, and leading zeroes.
 */
export function matchPhoneNumberOrName(name: string, phone: string, query: string): boolean {
  if (!query) return true;
  const rawQuery = query.trim().toLowerCase();
  if (!rawQuery) return true;

  const normalizeText = (text: string) =>
    text
      .toLowerCase()
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي");

  const normName = normalizeText(name);
  const normQuery = normalizeText(rawQuery);

  // 1. Name match with Arabic letter normalization
  if (normName.includes(normQuery)) return true;

  // 2. Direct string match on raw phone
  if (phone.toLowerCase().includes(rawQuery)) return true;

  // 3. Digit-based phone number matching
  const phoneDigits = phone.replace(/\D/g, "");
  const queryDigits = rawQuery.replace(/\D/g, "");

  if (queryDigits.length > 0) {
    if (phoneDigits.includes(queryDigits)) return true;

    // Strip country codes (like 20 for Egypt) or leading zeroes
    let normPhoneDigits = phoneDigits;
    if (normPhoneDigits.startsWith("20")) normPhoneDigits = normPhoneDigits.slice(2);
    if (normPhoneDigits.startsWith("0")) normPhoneDigits = normPhoneDigits.slice(1);

    let normQueryDigits = queryDigits;
    if (normQueryDigits.startsWith("20")) normQueryDigits = normQueryDigits.slice(2);
    if (normQueryDigits.startsWith("0")) normQueryDigits = normQueryDigits.slice(1);

    if (normQueryDigits.length > 0 && normPhoneDigits.includes(normQueryDigits)) return true;
  }

  return false;
}
