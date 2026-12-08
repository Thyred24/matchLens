"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Alert } from "@/components/ui";
import { useI18n } from "@/components/i18n";

export function FeedbackDialog({ onClose }) {
  const page = usePathname();
  const { t, message: localize } = useI18n();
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
      if (!response.ok) throw new Error(payload.error ? localize(payload.error) : t("misc.fbFailed"));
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
            <span className="eyebrow">{t("misc.fbEyebrow")}</span>
            <h2 id="feedback-title" className="h2">{t("misc.fbTitle")}</h2>
          </div>
          <button type="button" className="btn btn--icon btn--ghost btn--sm" onClick={onClose} aria-label={t("common.close")}><Icon name="close" /></button>
        </div>
        {state.done ? (
          <div className="stack">
            <Alert tone="success" title={t("misc.fbThanks")}>{t("misc.fbSent")}</Alert>
            <div className="dialog__foot"><button type="button" className="btn btn--primary" onClick={onClose}>Kapat</button></div>
          </div>
        ) : (
          <div className="stack">
            <p className="muted small">{t("misc.fbIntro")}</p>
            <div className="field">
              <label htmlFor="feedback-category">{t("misc.fbCategory")}</label>
              <div className="select-wrap">
                <select id="feedback-category" className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="öneri">{t("misc.fbSuggestion")}</option>
                  <option value="veri">{t("misc.fbData")}</option>
                  <option value="tasarım">{t("misc.fbDesign")}</option>
                  <option value="hata">{t("misc.fbBug")}</option>
                  <option value="diğer">{t("misc.fbOther")}</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="feedback-message">{t("misc.fbMessage")}</label>
              <textarea id="feedback-message" ref={textRef} className="textarea" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} required minLength={5} placeholder={t("misc.fbPlaceholder")} />
              <span className="field__hint">{t("misc.fbCount", { n: message.length, page })}</span>
            </div>
            {state.error && <Alert tone="danger">{state.error}</Alert>}
            <div className="dialog__foot">
              <button type="button" className="btn btn--ghost" onClick={onClose}>{t("common.cancel")}</button>
              <button type="submit" className="btn btn--primary" disabled={state.busy}>{state.busy ? <><span className="spinner" /> {t("common.sending")}</> : t("misc.send")}</button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
