"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Alert } from "@/components/ui";

export function FeedbackDialog({ onClose }) {
  const page = usePathname();
  const [category, setCategory] = useState("öneri");
  const [message, setMessage] = useState("");
  const [state, setState] = useState({ busy: false, error: "", done: false });
  const textRef = useRef(null);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    textRef.current?.focus();
    const onKey = (event) => { if (event.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setState({ busy: true, error: "", done: false });
    try {
      const response = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "feedback", category, message, page }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Geri bildirim gönderilemedi.");
      setState({ busy: false, error: "", done: true });
    } catch (error) {
      setState({ busy: false, error: error.message, done: false });
    }
  };

  return (
    <div className="dialog-backdrop" onMouseDown={onClose}>
      <form className="dialog" role="dialog" aria-modal="true" aria-labelledby="feedback-title" onMouseDown={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="dialog__head">
          <div className="stack stack-xs">
            <span className="eyebrow">Geri bildirim</span>
            <h2 id="feedback-title" className="h2">MatchLens'i birlikte geliştirelim</h2>
          </div>
          <button type="button" className="btn btn--icon btn--ghost btn--sm" onClick={onClose} aria-label="Kapat"><Icon name="close" /></button>
        </div>
        {state.done ? (
          <div className="stack">
            <Alert tone="success" title="Teşekkürler!">Mesajınız yönetici paneline iletildi.</Alert>
            <div className="dialog__foot"><button type="button" className="btn btn--primary" onClick={onClose}>Kapat</button></div>
          </div>
        ) : (
          <div className="stack">
            <p className="muted small">Hatalı bir skor, yanlış takım eşleşmesi veya tasarım önerisi… Kısa bir not yeterli. Mesajınız hesabınızın e-posta adresiyle birlikte kaydedilir.</p>
            <div className="field">
              <label htmlFor="feedback-category">Konu</label>
              <div className="select-wrap">
                <select id="feedback-category" className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="öneri">Öneri</option>
                  <option value="veri">Veri / skor hatası</option>
                  <option value="tasarım">Tasarım</option>
                  <option value="hata">Uygulama hatası</option>
                  <option value="diğer">Diğer</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="feedback-message">Mesajınız</label>
              <textarea id="feedback-message" ref={textRef} className="textarea" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} required minLength={5} placeholder="Ne fark ettiniz?" />
              <span className="field__hint">{message.length}/2000 · Gönderildiği sayfa: {page}</span>
            </div>
            {state.error && <Alert tone="danger">{state.error}</Alert>}
            <div className="dialog__foot">
              <button type="button" className="btn btn--ghost" onClick={onClose}>Vazgeç</button>
              <button type="submit" className="btn btn--primary" disabled={state.busy}>{state.busy ? <><span className="spinner" /> Gönderiliyor…</> : "Gönder"}</button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
