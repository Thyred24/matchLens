"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/ui/icons";

export const ADMIN_TABS = [
  ["/admin", "Genel bakış", "grid"],
  ["/admin/users", "Kullanıcılar", "users"],
  ["/admin/plans", "Premium talepleri", "sparkles"],
  ["/admin/data", "Veri akışı", "database"],
  ["/admin/settings", "Veri yönetimi", "layers"],
  ["/admin/performance", "Tahmin performansı", "chart"],
  ["/admin/feedback", "Geri bildirim", "message"],
  ["/admin/audit", "Denetim kaydı", "shield"],
];

export function AdminTabs() {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Yönetim bölümleri">
      {ADMIN_TABS.map(([href, label, icon]) => (
        <NextLink key={href} href={href} aria-current={path === href ? "page" : undefined}><Icon name={icon} /> {label}</NextLink>
      ))}
    </nav>
  );
}

export function useAdminFetch(url) {
  const [state, setState] = useState({ data: null, error: "", loading: true });
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const response = await fetch(url, { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `İstek başarısız (HTTP ${response.status}).`);
      setState({ data: payload, error: "", loading: false });
    } catch (error) {
      setState((s) => ({ data: s.data, error: error.message, loading: false }));
    }
  }, [url]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

export async function adminSend(url, method, body) {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "İşlem tamamlanamadı.");
  return payload;
}

export function Pager({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil((total || 0) / pageSize));
  const start = total ? (page - 1) * pageSize + 1 : 0;
  const end = Math.min(total || 0, page * pageSize);
  return (
    <div className="pager">
      <span>{total ? `${start}–${end} / ${total} kayıt` : "Kayıt yok"}</span>
      <div className="row">
        <button type="button" className="btn btn--sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Önceki sayfa"><Icon name="chevronLeft" /></button>
        <span className="small">Sayfa {page} / {pages}</span>
        <button type="button" className="btn btn--sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Sonraki sayfa"><Icon name="chevronRight" /></button>
      </div>
    </div>
  );
}

export function CopyBox({ value, note }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  };
  return (
    <div className="stack stack-xs">
      <div className="copy-box"><code>{value}</code><button type="button" className="btn btn--sm" onClick={copy}><Icon name={copied ? "check" : "copy"} /> {copied ? "Kopyalandı" : "Kopyala"}</button></div>
      {note && <span className="field__hint">{note}</span>}
    </div>
  );
}

export const AUDIT_LABELS = {
  "auth.register": "Hesap oluşturuldu",
  "auth.login": "Giriş yapıldı",
  "auth.login_failed": "Başarısız giriş denemesi",
  "auth.logout": "Çıkış yapıldı",
  "auth.reset_request": "Parola sıfırlama talebi",
  "auth.password_reset": "Parola sıfırlandı",
  "auth.admin_bootstrap": "Yönetici rolü verildi (APP_ADMIN_EMAILS)",
  "account.profile": "Profil güncellendi",
  "account.password_change": "Parola değiştirildi",
  "admin.user_role": "Kullanıcı rolü değiştirildi",
  "admin.user_status": "Hesap durumu değiştirildi",
  "admin.reset_link": "Sıfırlama bağlantısı oluşturuldu",
  "admin.export": "Veri dışa aktarıldı",
  "admin.feedback_status": "Geri bildirim durumu güncellendi",
};

export const ROLE_LABEL = { admin: "Yönetici", user: "Üye" };
export const STATUS_LABEL = { active: "Etkin", disabled: "Devre dışı" };
export const KIND_LABEL = { feedback: "Geri bildirim", error: "Uygulama hatası", reset_request: "Parola sıfırlama" };

export function ExportButtons({ type }) {
  return (
    <div className="row row--wrap" style={{ "--gap": "8px" }}>
      <a className="btn btn--sm" href={`/api/admin/export?type=${type}&format=csv`}><Icon name="download" /> CSV</a>
      <a className="btn btn--sm btn--ghost" href={`/api/admin/export?type=${type}&format=json`}><Icon name="download" /> JSON</a>
    </div>
  );
}
