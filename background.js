const canvas = document.querySelector(".sky");
const context = canvas.getContext("2d");
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

if (context) {
  const stars = Array.from({ length: 115 }, () => ({
    x: Math.random(),
    y: Math.random(),
    radius: 0.4 + Math.random() * 1.05,
    alpha: 0.15 + Math.random() * 0.52,
    phase: Math.random() * Math.PI * 2,
  }));
  const pointer = { x: 0.78, y: 0.35, targetX: 0.78, targetY: 0.35, active: false, glow: 0 };
  let width = 0;
  let height = 0;
  let frame = 0;

  function draw(time) {
    const seconds = motion.matches ? 0 : time / 1000;
    const wide = width >= 760;
    const radius = Math.min(width * (wide ? 0.23 : 0.42), height * 0.37, 328);
    const centerX = width * (wide ? 0.78 : 0.73) + (pointer.x - 0.78) * 40;
    const centerY = height * (wide ? 0.37 : 0.24) + (pointer.y - 0.35) * 34;
    context.clearRect(0, 0, width, height);

    const haze = context.createRadialGradient(centerX, centerY, 8, centerX, centerY, radius * 1.65);
    haze.addColorStop(0, "rgba(66, 104, 247, 0.27)");
    haze.addColorStop(0.52, "rgba(44, 66, 164, 0.13)");
    haze.addColorStop(1, "rgba(44, 66, 164, 0)");
    context.fillStyle = haze;
    context.fillRect(0, 0, width, height);

    for (const star of stars) {
      const shift = star.radius * 12;
      const x = star.x * width + (pointer.x - 0.78) * shift;
      const y = star.y * height + (pointer.y - 0.35) * shift;
      const twinkle = 0.75 + 0.25 * Math.sin(star.phase + seconds * 0.85);
      context.fillStyle = `rgba(151, 185, 255, ${star.alpha * twinkle})`;
      context.beginPath();
      context.arc(x, y, star.radius, 0, Math.PI * 2);
      context.fill();
    }

    context.save();
    context.translate(centerX, centerY);
    context.rotate(-0.49 + seconds * 0.035);
    for (let ring = 0; ring < 10; ring += 1) {
      const orbit = radius * (0.33 + ring * 0.072);
      context.strokeStyle = `rgba(113, 156, 255, ${0.13 + ring * 0.008})`;
      context.lineWidth = ring % 3 === 0 ? 1.2 : 0.65;
      context.beginPath();
      context.ellipse(0, 0, orbit, orbit * 0.72, ring * 0.085, 0, Math.PI * 2);
      context.stroke();
    }
    for (let point = 0; point < 4; point += 1) {
      const orbit = radius * (0.5 + point * 0.1);
      const angle = point * 2.2 + seconds * (0.22 + point * 0.06);
      context.shadowBlur = 14;
      context.shadowColor = "#a0caff";
      context.fillStyle = point % 2 ? "#b9d1ff" : "#7ba2ff";
      context.beginPath();
      context.arc(Math.cos(angle) * orbit, Math.sin(angle) * orbit * 0.72, 2 + point * 0.24, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();

    if (pointer.glow > 0.002) {
      const x = width * pointer.x;
      const y = height * pointer.y;
      const glow = context.createRadialGradient(x, y, 0, x, y, 210);
      glow.addColorStop(0, `rgba(118, 144, 255, ${0.23 * pointer.glow})`);
      glow.addColorStop(1, "rgba(118, 144, 255, 0)");
      context.fillStyle = glow;
      context.fillRect(x - 210, y - 210, 420, 420);
    }
  }

  function tick(time) {
    if (motion.matches || document.hidden) {
      syncMotion();
      return;
    }
    pointer.x += (pointer.targetX - pointer.x) * 0.065;
    pointer.y += (pointer.targetY - pointer.y) * 0.065;
    pointer.glow += ((pointer.active ? 1 : 0) - pointer.glow) * 0.055;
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
      pointer.x = pointer.targetX = 0.78;
      pointer.y = pointer.targetY = 0.35;
      pointer.glow = 0;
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
