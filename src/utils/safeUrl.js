/**
 * Allow only absolute http(s) links for anything rendered into an href.
 *
 * AI vision responses, Open Food Facts, and synced catalog rows can all carry
 * arbitrary strings into product `url` fields; a `javascript:` (or otherwise
 * non-http) value rendered as an href is an XSS vector. Control characters
 * are stripped first because browsers ignore them inside URLs, which enables
 * scheme-spoofing tricks like "java\tscript:". Anything that is not an
 * absolute http/https URL becomes ''.
 */
export function safeUrl(value) {
  const s = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return /^https?:\/\//i.test(s) ? s : ''
}
