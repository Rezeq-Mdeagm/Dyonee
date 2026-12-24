import { daysAgo } from "./api.ts";
import { t } from "./i18n/index.ts";
import { latinDigits } from "./text.ts";
import type { Locale } from "./types.ts";

/**
 * Turn a phone number, however it was typed, into international digits: 050-123-4567, ٠٥٠١٢٣٤٥٦٧, 501234567 (Excel drops
 * the first 0) and +972 (0)50 123 4567 all become 972501234567. Null when it can't be a phone number.
 */
export function toInternational(phone: string, countryCode = "972"): string | null {
  const typed = latinDigits(phone).replace(/[^\d+]/g, "");
  let digits = typed.replace(/\D/g, "");
  const international = typed.startsWith("+") || typed.startsWith("00") || (digits.startsWith(countryCode) && digits.length > 9);
  if (international) {
    digits = digits.replace(/^00/, "");
    // "+972 050..." and "+972 (0)50...": the 0 is only for calls inside the country.
    if (digits.startsWith(countryCode + "0")) digits = countryCode + digits.slice(countryCode.length + 1);
  } else if (digits.startsWith("0")) digits = countryCode + digits.slice(1);
  else if (/^5\d{8}$/.test(digits)) digits = countryCode + digits;
  // Local numbers have a fixed length. One digit too many or too few would send the reminder to nobody.
  if (/^97[02]/.test(digits)) return /^97[02]([57]\d{8}|[23489]\d{7})$/.test(digits) ? digits : null;
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

/**
 * The same links for a customer whose number may be missing or wrong. Then `known` is false and the person picks who gets
 * the message in WhatsApp or the SMS app.
 */
export function reminderOrPick(phone: string | null | undefined, message: string) {
  const links = reminderLinks(phone, message), text = encodeURIComponent(message);
  return links ? { ...links, known: true } : { whatsapp: `https://wa.me/?text=${text}`, sms: `sms:?&body=${text}`, known: false };
}

/** Links that open WhatsApp or the SMS app with a ready reminder message. Nothing is sent automatically. */
export function reminderLinks(phone: string | null | undefined, message: string) {
  const intl = phone ? toInternational(phone) : null;
  if (!intl) return null;
  const text = encodeURIComponent(message);
  return {
    whatsapp: `https://wa.me/${intl}?text=${text}`,
    sms: `sms:+${intl}?&body=${text}`,
  };
}

/** "Reminded yesterday", for a customer who was reminded in the last two weeks. */
export function remindedText(locale: Locale, iso: string | undefined, now = new Date()): string | null {
  const ago = iso ? daysAgo(iso, now) : 99;
  return ago > 14 ? null : ago <= 0 ? t(locale, "remind.today") : t(locale, "remind.ago", { count: ago });
}
