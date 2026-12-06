// Client-side CSV download (UTF-8 with BOM so Excel shows Turkish characters correctly).
export function toCsvText(rows) {
  const cell = (v) => {
    const s = v == null ? "" : String(v);
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // avoid spreadsheet formula injection
    return /[",;\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return rows.map((r) => r.map(cell).join(";")).join("\r\n");
}

export function downloadCsv(filename, rows) {
  const blob = new Blob(["﻿", toCsvText(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
