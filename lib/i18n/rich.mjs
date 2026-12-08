// Renders catalog strings that contain simple <tag>…</tag> markup (no nesting) as React nodes.
import { Fragment, createElement } from "react";

export function richText(text, tags = {}) {
  if (typeof text !== "string") return text;
  const out = [];
  const re = /<(\w+)>(.*?)<\/\1>/g;
  let last = 0, m, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const render = tags[m[1]];
    out.push(createElement(Fragment, { key: i++ }, render ? render(m[2]) : m[2]));
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.length === 1 ? out[0] : out;
}
