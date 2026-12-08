(() => {
  const canvas = document.querySelector(".intro-wave");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const tau = Math.PI * 2;
  const frameInterval = 1000 / 30;
  let width = 0, height = 0;
  let columns = 0;
  let frame = 0, lastFrame = 0, phase = 0;
  let visible = false;

  // Paint each ember once. Scaling the same small sprite keeps its soft edges.
  function makeEmber(rgb) {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 24;
    const brush = sprite.getContext("2d");
    const glow = brush.createRadialGradient(12, 12, 0, 12, 12, 12);
    for (const [radius, alpha] of [[0, 1], [.25, .92], [.5, .4], [1, 0]]) {
      glow.addColorStop(radius, 'rgba(' + rgb + ',' + alpha + ')');
    }
    brush.fillStyle = glow;
    brush.fillRect(0, 0, 24, 24);
    return sprite;
  }
  const red = makeEmber("255,66,69");
  const coral = makeEmber("209,77,65");
  let seed = 1349;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const stars = Array.from({length: 100}, () => ({
    x: noise(), y: noise(), depth: noise(), offset: noise() * tau
  }));
  let samples = [];
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    columns = Math.max(1, Math.ceil(width / 4));
    seed = 367;
    samples = Array.from({length: (columns + 7) * 28}, () => noise());
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    if (!width || !height) return;
    const light = document.documentElement.dataset.theme === "light";
    const sprite = light ? coral : red;
    const t = phase;
    for (const star of stars.slice(0, Math.ceil(width / 16))) {
      const y = ((star.y - t * .009 * (.4 + star.depth)) % 1 + 1) % 1;
      const size = 2 + 3 * star.depth;
      ctx.globalAlpha = .25 + .16 * Math.sin(star.offset + t * .65);
      ctx.drawImage(sprite, star.x * width + 3 * Math.sin(t + star.offset), y * height, size, size);
    }

    // Rows run from back to front across a folded ribbon. Where their
    // projections converge the particles naturally form a brighter crest.
    const spacing = width / columns;
    let index = 0;
    for (let col = -3; col <= columns + 3; col++) {
      const u = col / columns;
      const spine = .51 + .19 * Math.cos(tau * u - .46 * t)
                        + .064 * Math.sin(tau * 2 * u + .31 * t);
      const twist = 4.7 * u + .43 * t;
      for (let row = 0; row < 28; row++) {
        const v = row / 27;
        const grain = samples[index++];
        const angle = twist + v * 3.8;
        const fold = .16 * Math.sin(angle) + .065 * (v - .5);
        const x = col * spacing + 7 * Math.cos(angle) + (grain - .5) * 1.8;
        const y = height * (spine + fold) + (grain - .5) * 2;
        const size = (2.4 + v * 2.4) * (.8 + grain * .45);
        ctx.globalAlpha = (.18 + .6 * grain) * (light ? .67 : 1);
        ctx.drawImage(sprite, x - size / 2, y - size * .65, size, size * 1.3);
      }
    }
    ctx.globalAlpha = 1;
  }

  function animate(now) {
    if (!lastFrame || now - lastFrame >= frameInterval - 1) {
      if (lastFrame) phase += Math.min((now - lastFrame) / 1000, .1);
      lastFrame = now;
      draw();
    }
    frame = requestAnimationFrame(animate);
  }
  function updatePlayback() {
    cancelAnimationFrame(frame);
    lastFrame = 0;
    if (reducedMotion.matches) phase = 0;
    draw();
    if (visible && !document.hidden && !reducedMotion.matches) frame = requestAnimationFrame(animate);
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  }).observe(canvas);
  new MutationObserver(draw).observe(document.documentElement, {attributes:true, attributeFilter:["data-theme"]});
  reducedMotion.addEventListener("change", updatePlayback);
  document.addEventListener("visibilitychange", updatePlayback);
  resize();
})();
