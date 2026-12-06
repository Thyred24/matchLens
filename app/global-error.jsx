"use client";

export default function GlobalError({ reset }) {
  return (
    <html lang="tr">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#f3f5f1", color: "#0b1b2b", fontFamily: "Inter, Segoe UI, system-ui, sans-serif" }}>
        <div style={{ maxWidth: 460, padding: 28, textAlign: "center" }}>
          <h1 style={{ fontSize: 24, margin: "0 0 10px" }}>MatchLens şu anda açılamadı</h1>
          <p style={{ color: "#43556b", margin: "0 0 20px" }}>Beklenmeyen bir hata oluştu. Sayfayı yenilemeyi deneyin.</p>
          <button type="button" onClick={() => reset()} style={{ minHeight: 42, padding: "0 18px", border: 0, borderRadius: 999, background: "#0b1b2b", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Tekrar dene</button>
        </div>
      </body>
    </html>
  );
}
