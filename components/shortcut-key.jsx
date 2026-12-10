"use client";

import { useEffect, useState } from "react";

// Keyboard shortcut hint that matches the visitor's platform: ⌘ on Apple devices, Ctrl elsewhere.
// Nothing is shown on touch-only devices (no keyboard) or before the platform is known, so the
// server render and the first client render match.
export function usePlatformKeys() {
  const [keys, setKeys] = useState(null);
  useEffect(() => {
    const nav = window.navigator || {};
    const platform = nav.userAgentData?.platform || nav.platform || nav.userAgent || "";
    const touchOnly = window.matchMedia?.("(hover: none) and (pointer: coarse)").matches;
    setKeys({ mod: /mac|iphone|ipad|ipod/i.test(platform) ? "⌘" : "Ctrl", touchOnly: Boolean(touchOnly) });
  }, []);
  return keys;
}

export function ShortcutKey({ letter = "K" }) {
  const keys = usePlatformKeys();
  if (!keys || keys.touchOnly) return null;
  return <kbd>{keys.mod} {letter}</kbd>;
}
