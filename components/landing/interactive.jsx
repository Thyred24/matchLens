"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icons";

/** Types, holds and deletes each phrase in turn (static first phrase for reduced motion). */
export function TypedText({ phrases, className = "" }) {
  const [text, setText] = useState(phrases[0]);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    let index = 0, chars = phrases[0].length, deleting = false, timer;
    const tick = () => {
      const phrase = phrases[index];
      if (!deleting && chars === phrase.length) { deleting = true; timer = setTimeout(tick, 2200); return; }
      if (deleting && chars === 0) { deleting = false; index = (index + 1) % phrases.length; timer = setTimeout(tick, 280); return; }
      chars += deleting ? -1 : 1;
      setText(phrases[index].slice(0, chars));
      timer = setTimeout(tick, deleting ? 32 : 62);
    };
    timer = setTimeout(tick, 2600);
    return () => clearTimeout(timer);
  }, [phrases]);
  return (
    <span className={`typed ${className}`}>
      <span className="sr-only">{phrases.join(" / ")}</span>
      <span aria-hidden="true">{text}</span><span className="typed__caret" aria-hidden="true" />
    </span>
  );
}

/** Browser-framed product preview whose tabs rotate automatically until the visitor picks one. */
export function ProductPreview({ tabs }) {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || !("IntersectionObserver" in window)) { setVisible(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.3 });
    io.observe(node);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!auto || !visible || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const id = setTimeout(() => setActive((i) => (i + 1) % tabs.length), 7000);
    return () => clearTimeout(id);
  }, [active, auto, visible, tabs.length]);
  return (
    <div ref={ref} className="pp" data-animate>
      <div className="pp__tabs" role="tablist" aria-label="Ürün önizlemesi">
        {tabs.map((tab, i) => (
          <button key={tab.id} type="button" role="tab" id={`pp-tab-${tab.id}`} aria-selected={i === active} aria-controls={`pp-panel-${tab.id}`} onClick={() => { setActive(i); setAuto(false); }}>
            <Icon name={tab.icon} /> {tab.label}
            {i === active && auto && visible && <span className="pp__progress" aria-hidden="true" />}
          </button>
        ))}
      </div>
      <div className="pp__window">
        <div className="pp__chrome" aria-hidden="true"><i /><i /><i /><span>matchlens.app/{tabs[active].path}</span></div>
        {tabs.map((tab, i) => (
          <div key={tab.id} id={`pp-panel-${tab.id}`} role="tabpanel" aria-labelledby={`pp-tab-${tab.id}`} hidden={i !== active} className="pp__panel">
            {tab.content}
          </div>
        ))}
      </div>
    </div>
  );
}
