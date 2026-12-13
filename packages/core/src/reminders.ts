/** Turn a local Israeli number (050-123-4567) into international digits (972501234567). */
export function toInternational(phone: string, countryCode = "972"): string | null {
  let digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits.slice(1).replace(/\D/g, "") || null;
  if (digits.startsWith("00")) return digits.slice(2) || null;
  if (digits.startsWith("0")) digits = countryCode + digits.slice(1);
  return digits.length >= 8 ? digits : null;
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
