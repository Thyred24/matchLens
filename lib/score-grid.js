// Display helper: the selected model's own goal expectations (lh, la) laid out as a Poisson score grid.
// Same formula the model uses (independent Poisson, 0–9 goals, renormalised); used only for visuals.
export function scoreGridFrom(lh, la, size = 6) {
  if (!Number.isFinite(lh) || !Number.isFinite(la)) return null;
  const pois = (l, k) => { let f = 1; for (let i = 2; i <= k; i++) f *= i; return (Math.exp(-l) * l ** k) / f; };
  let total = 0;
  const all = [];
  for (let x = 0; x <= 9; x++) for (let y = 0; y <= 9; y++) { const p = pois(lh, x) * pois(la, y); total += p; all.push({ x, y, p }); }
  all.forEach((c) => { c.p /= total; });
  const cells = all.filter((c) => c.x < size && c.y < size);
  const top = [...all].sort((a, b) => b.p - a.p).slice(0, 6);
  return { size, cells, top, max: Math.max(...cells.map((c) => c.p)) };
}
