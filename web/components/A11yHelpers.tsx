"use client";

import { useEffect } from "react";

// A11y хелперы: SkipLink + live region
export function A11yHelpers() {
  // Клавиатура: добавим класс для потенциальных стилей (если потребуется)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") document.body.classList.add("kbd-nav");
    };
    const onMouse = () => document.body.classList.remove("kbd-nav");
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onMouse);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onMouse);
    };
  }, []);

  return (
    <>
      {/* Ссылка для пропуска к основному контенту */}
      <a className="skip-link" href="#content">
        Пропустить к контенту
      </a>
      {/* Live region для озвучивания важных изменений */}
      <div id="a11y-live" aria-live="polite" aria-atomic="true" className="sr-only" />
    </>
  );
}

export default A11yHelpers;

