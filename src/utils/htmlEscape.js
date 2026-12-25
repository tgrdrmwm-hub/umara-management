/**
 * Escape karakter khusus HTML untuk mencegah Stored XSS / HTML Injection
 * saat menyisipkan data dinamis ke template cetak atau email HTML.
 */
export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
