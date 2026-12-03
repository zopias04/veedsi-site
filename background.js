const canvas = document.querySelector(".sky");
const context = canvas.getContext("2d");
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

if (context) {
  const pointer = { x: 0.72, y: 0.39, targetX: 0.72, targetY: 0.39, active: false, light: 0 };
  let width = 0;
  let height = 0;
  let frame = 0;

  function draw(time) {
    const seconds = motion.matches ? 0 : time / 1000;
    const compact = width < 760;
    const sway = Math.sin(seconds * 0.34);
    const shiftX = (pointer.x - 0.72) * width * 0.15;
    const shiftY = (pointer.y - 0.39) * height * 0.14;
    const foldX = width * (compact ? 0.93 : 0.73) + shiftX + sway * width * 0.027;
    const foldY = height * (compact ? 0.28 : 0.46) + shiftY;
    const sweep = Math.max(width, height * 0.85);
    context.clearRect(0, 0, width, height);

    const ambient = context.createRadialGradient(foldX, foldY, 0, foldX, foldY, sweep * 0.48);
    ambient.addColorStop(0, "rgba(12, 73, 83, 0.23)");
    ambient.addColorStop(0.55, "rgba(15, 44, 58, 0.13)");
    ambient.addColorStop(1, "rgba(15, 44, 58, 0)");
    context.fillStyle = ambient;
    context.fillRect(0, 0, width, height);

    const threads = 36;
    const bands = context.createLinearGradient(foldX - sweep * 0.32, foldY + height * 0.38, foldX + sweep * 0.26, 0);
    bands.addColorStop(0, "rgba(64, 86, 150, 0)");
    bands.addColorStop(0.34, "rgba(69, 107, 145, 0.2)");
    bands.addColorStop(0.62, "rgba(100, 233, 213, 0.68)");
    bands.addColorStop(0.81, "rgba(85, 151, 208, 0.34)");
    bands.addColorStop(1, "rgba(92, 113, 204, 0.04)");
    context.strokeStyle = bands;

    for (let index = 0; index < threads; index += 1) {
      const row = index / (threads - 1);
      const bend = Math.sin(row * Math.PI);
      context.globalAlpha = (compact ? 0.52 : 0.81) * (0.25 + 0.75 * bend);
      context.lineWidth = index === 22 ? 1.4 : 0.8;
      context.beginPath();
      context.moveTo(foldX - sweep * (0.46 + row * 0.11), height * (1.14 + row * 0.19));
      context.bezierCurveTo(
        foldX - sweep * (0.05 + row * 0.19), height * (0.80 + row * 0.16),
        foldX - sweep * (0.34 - row * 0.12), foldY - height * (0.30 - row * 0.21 + sway * 0.04),
        foldX + sweep * (row - 0.5) * 0.091, foldY + height * (row - 0.5) * 0.15,
      );
      context.bezierCurveTo(
        foldX + sweep * (0.20 + row * 0.10), foldY + height * (0.04 + row * 0.19),
        foldX + sweep * (0.23 + row * 0.11), foldY - height * (0.49 - row * 0.17),
        foldX + sweep * (0.44 + row * 0.17), -height * (0.05 + row * 0.33),
      );
      context.stroke();
    }
    context.globalAlpha = 1;

    if (pointer.light > 0.002) {
      const x = width * pointer.x;
      const y = height * pointer.y;
      const radius = Math.min(290, Math.max(130, width * 0.22));
      const spotlight = context.createRadialGradient(x, y, 0, x, y, radius);
      spotlight.addColorStop(0, `rgba(71, 223, 202, ${0.19 * pointer.light})`);
      spotlight.addColorStop(0.37, `rgba(26, 151, 153, ${0.09 * pointer.light})`);
      spotlight.addColorStop(1, "rgba(26, 151, 153, 0)");
      context.fillStyle = spotlight;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }

  function tick(time) {
    if (motion.matches || document.hidden) {
      syncMotion();
      return;
    }
    pointer.x += (pointer.targetX - pointer.x) * 0.075;
    pointer.y += (pointer.targetY - pointer.y) * 0.075;
    pointer.light += ((pointer.active ? 1 : 0) - pointer.light) * 0.075;
    draw(time);
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.6);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    draw(performance.now());
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    if (motion.matches || document.hidden) {
      pointer.x = pointer.targetX = 0.72;
      pointer.y = pointer.targetY = 0.39;
      pointer.light = 0;
      pointer.active = false;
      draw(0);
    } else {
      frame = requestAnimationFrame(tick);
    }
  }

  window.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || motion.matches) return;
    pointer.targetX = event.clientX / width;
    pointer.targetY = event.clientY / height;
    pointer.active = true;
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { pointer.active = false; });
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", syncMotion);
  motion.addEventListener("change", syncMotion);
  resize();
  syncMotion();
}
