import React, { useState, useEffect } from "react";
import "./ThemeToggle.css";

function ThemeToggle() {
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem("theme-mode") || "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme-mode", theme);
  }, [theme]);

  const toggle = () => setTheme((t) => (t === "light" ? "dark" : "light"));
  const isDark = theme === "dark";

  return (
    // Use fixed positioning via CSS; no inline positioning here
    <label className="theme-switch" title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}>
      <input type="checkbox" checked={isDark} onChange={toggle} aria-label="Toggle theme" />
      <span className="slider">
        <span className="icon sun">☀️</span>
        <span className="icon moon">🌙</span>
      </span>
    </label>
  );
}

export default ThemeToggle;
