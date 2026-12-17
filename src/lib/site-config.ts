/** Single source for GrowX sales contact details.
 *  Individual businesses' demo/customer cards keep their own numbers
 *  (stored per card) — this config is only for GrowX sales CTAs. */
export const GROWX_WHATSAPP_NUMBER = "918252744799";
export const GROWX_WHATSAPP_DISPLAY = "+91 82527 44799";

export function growxWhatsAppUrl(
  text = "Hi, I want to create a digital business card for my business.",
): string {
  return `https://wa.me/${GROWX_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}
