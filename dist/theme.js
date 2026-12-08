(() => {
  const key = "portal.theme";
  const root = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');

  function applyTheme(value) {
    const light = value === "light";
    root.dataset.theme = light ? "light" : "dark";
    themeColor.content = light ? "#faf7f5" : "#191320";

    const button = document.getElementById("themeSwitch");
    if (button) {
      const label = light ? "Включить тёмную тему" : "Включить светлую тему";
      button.title = label;
      button.setAttribute("aria-label", label);
    }
  }

  let initial = "dark";
  try { initial = localStorage.getItem(key); } catch { /* Storage is optional. */ }
  applyTheme(initial);

  document.addEventListener("DOMContentLoaded", () => {
    applyTheme(root.dataset.theme);
    document.getElementById("themeSwitch").addEventListener("click", () => {
      applyTheme(root.dataset.theme === "light" ? "dark" : "light");
      try { localStorage.setItem(key, root.dataset.theme); } catch { /* Keep the current session theme. */ }
    });
  });
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) applyTheme(event.newValue);
  });
})();
