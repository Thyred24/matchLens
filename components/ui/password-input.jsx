"use client";

import { useState } from "react";
import { Icon } from "./icons";

export function PasswordInput({ id, value, onChange, autoComplete = "current-password", invalid, placeholder, describedBy, name }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="input-group">
      <input
        id={id}
        name={name}
        className="input"
        type={visible ? "text" : "password"}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        aria-invalid={invalid ? "true" : undefined}
        aria-describedby={describedBy}
        placeholder={placeholder}
        required
      />
      <button type="button" className="input-group__btn" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Parolayı gizle" : "Parolayı göster"} aria-pressed={visible}>
        <Icon name={visible ? "eyeOff" : "eye"} />
      </button>
    </div>
  );
}

export function passwordStrength(password) {
  const value = String(password || "");
  if (!value) return 0;
  let score = 0;
  if (value.length >= 10) score += 1;
  if (value.length >= 14) score += 1;
  if (/[A-ZÇĞİÖŞÜ]/.test(value) && /[a-zçğıöşü]/.test(value)) score += 1;
  if (/\d/.test(value) && /[^A-Za-z0-9ÇĞİÖŞÜçğıöşü]/.test(value)) score += 1;
  return Math.max(1, Math.min(4, score));
}

export function StrengthMeter({ password }) {
  const level = passwordStrength(password);
  const labels = ["", "Zayıf", "Orta", "İyi", "Güçlü"];
  return (
    <div className="stack stack-xs">
      <div className="strength" data-level={level} aria-hidden="true"><i /><i /><i /><i /></div>
      <span className="field__hint" aria-live="polite">{password ? `Parola gücü: ${labels[level]}` : "En az 10 karakter; harf ve rakam içermeli."}</span>
    </div>
  );
}
