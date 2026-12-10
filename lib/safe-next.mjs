// Giriş/kayıt sonrası yönlendirme hedefini doğrular. Hem sunucu hem istemci
// tarafında kullanılabilsin diye "use client" dosyasının dışında tutulur.
export function safeNext(value) {
  const next = String(value || "");
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") && !next.startsWith("/api") ? next : "/dashboard";
}
