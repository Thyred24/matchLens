// Optional password-reset e-mail delivery through Resend's HTTP API.
// When RESEND_API_KEY / APP_MAIL_FROM are not configured, reset requests are queued for an administrator instead.
export function mailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.APP_MAIL_FROM);
}

const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

export async function sendResetMail({ to, name, link }) {
  if (!mailConfigured()) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.APP_MAIL_FROM,
      to: [to],
      subject: "MatchLens parola sıfırlama",
      text: `Merhaba ${name || ""},\n\nMatchLens parolanızı sıfırlamak için bu bağlantıyı açın (60 dakika geçerli):\n${link}\n\nBu isteği siz yapmadıysanız e-postayı yok sayabilirsiniz.`,
      html: `<p>Merhaba ${escapeHtml(name)},</p><p>MatchLens parolanızı sıfırlamak için aşağıdaki bağlantıyı açın. Bağlantı 60 dakika geçerlidir.</p><p><a href="${escapeHtml(link)}">Parolamı sıfırla</a></p><p>Bu isteği siz yapmadıysanız e-postayı yok sayabilirsiniz.</p>`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  return response.ok;
}

export async function sendMatchDayMail({ to, name, team, match, link }) {
  if (!mailConfigured()) return false;
  const when = `${match.date}${match.time ? ` · ${match.time}` : ""}`;
  const title = `${match.home} – ${match.away}`;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.APP_MAIL_FROM,
      to: [to],
      subject: `Bugün ${team} maçı var: ${title}`,
      text: `Merhaba ${name || ""},\n\n${team} bugün sahada: ${title} (${match.competition || "Futbol"}, ${when}, İstanbul saati).\nMaç analizini görmek için MatchLens'e davetlisiniz:\n${link}\n\nBu e-postayı, hesabınızda tuttuğunuz takımı seçtiğiniz için alıyorsunuz. Hesabım sayfasından kapatabilirsiniz.\nOlasılıklar sonuç garantisi değildir.`,
      html: `<p>Merhaba ${escapeHtml(name)},</p><p><b>${escapeHtml(team)}</b> bugün sahada: <b>${escapeHtml(title)}</b><br>${escapeHtml(match.competition || "Futbol")} · ${escapeHtml(when)} (İstanbul saati)</p><p>Maç analizini görmek için MatchLens'e davetlisiniz.</p><p><a href="${escapeHtml(link)}">Maç analizini aç</a></p><p style="color:#667">Bu e-postayı, hesabınızda tuttuğunuz takımı seçtiğiniz için alıyorsunuz. Hesabım sayfasından kapatabilirsiniz. Olasılıklar sonuç garantisi değildir.</p>`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  return response.ok;
}
