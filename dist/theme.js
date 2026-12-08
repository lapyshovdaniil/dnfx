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
    let switching = false;
    document.getElementById("themeSwitch").addEventListener("click", async event => {
      if (switching) return;
      const next = root.dataset.theme === "light" ? "dark" : "light";
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const rect = event.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      const update = () => {
        applyTheme(next);
        try { localStorage.setItem(key, next); } catch { /* Keep the current session theme. */ }
      };
      if (reduced) { update(); return; }
      switching = true;
      if (document.startViewTransition) {
        const transition = document.startViewTransition(update);
        try {
          await transition.ready;
          const radius = Math.hypot(Math.max(x, innerWidth-x), Math.max(y, innerHeight-y)) * 1.8;
          const size = radius * 2;
          await root.animate({
            maskImage: ["radial-gradient(circle, #000 58%, transparent 100%)", "radial-gradient(circle, #000 58%, transparent 100%)"],
            maskRepeat: ["no-repeat", "no-repeat"],
            maskSize: ["0px 0px", size+"px "+size+"px"],
            maskPosition: [x+"px "+y+"px", (x-radius)+"px "+(y-radius)+"px"]
          }, {duration:850,easing:"cubic-bezier(.2,.6,.3,1)",fill:"forwards",pseudoElement:"::view-transition-new(root)"}).finished;
          await transition.finished;
        } catch { update(); }
      } else {
        root.classList.add("theme-fading");
        const veil = document.createElement("div");
        veil.className = "theme-gradient-veil";
        veil.style.setProperty("--theme-x", x+"px");
        veil.style.setProperty("--theme-y", y+"px");
        veil.style.setProperty("--theme-old", next === "light" ? "#191320" : "#faf7f5");
        document.body.append(veil);
        update();
        await new Promise(resolve => setTimeout(resolve,850));
        veil.remove();root.classList.remove("theme-fading");
      }
      switching = false;
    });
  });
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) applyTheme(event.newValue);
  });
})();
