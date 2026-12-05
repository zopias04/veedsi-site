const canvas = document.querySelector(".sky");
const context = canvas.getContext("2d");
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

if (context) {
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, visible: false, strength: 0 };
  const ripples = [];
  const rippleDuration = 920;
  let dots = [];
  let width = 0;
  let height = 0;
  let frame = 0;

  function draw(now, animated) {
    const time = animated ? now / 1000 : 0;
    const compact = width < 760;
    const centerX = width * (compact ? 0.78 : 0.76);
    const centerY = height * (compact ? 0.58 : 0.48);
    const glowX = centerX + Math.sin(time * 0.8) * width * 0.11;
    const glowY = centerY + Math.sin(time * 0.65) * height * 0.17;
    const glowRadius = Math.min(590, Math.max(width * 0.38, height * 0.33));
    const activeRipples = ripples.map(({ x, y, start }) => {
      const progress = Math.max(0, (now - start) / rippleDuration);
      return { x, y, radius: 5 + progress * 275, opacity: (1 - progress) ** 2 };
    });

    context.clearRect(0, 0, width, height);
    const glow = context.createRadialGradient(glowX, glowY, 0, glowX, glowY, glowRadius);
    glow.addColorStop(0, "rgba(98, 167, 66, 0.22)");
    glow.addColorStop(0.55, "rgba(61, 110, 53, 0.11)");
    glow.addColorStop(1, "rgba(61, 110, 53, 0)");
    context.fillStyle = glow;
    context.fillRect(glowX - glowRadius, glowY - glowRadius, glowRadius * 2, glowRadius * 2);

    context.fillStyle = "#b8ec86";
    for (const { x, y } of dots) {
      const distanceFromGlow = Math.hypot(x - glowX, y - glowY);
      const glowWeight = Math.max(0, 1 - distanceFromGlow / glowRadius);
      const wave = 0.5 + 0.5 * Math.sin(distanceFromGlow * 0.028 - time * 2.4);
      const visibility = compact ? 0.65 : Math.min(1, 0.18 + (x / width) ** 2 * 1.65);
      const distanceFromPointer = Math.hypot(x - pointer.x, y - pointer.y);
      const proximity = pointer.strength * Math.max(0, 1 - distanceFromPointer / 145);
      const push = proximity * 15 / Math.max(1, distanceFromPointer);
      let flash = 0;
      for (const ripple of activeRipples) {
        const distanceFromRing = Math.abs(Math.hypot(x - ripple.x, y - ripple.y) - ripple.radius);
        flash += Math.max(0, 1 - distanceFromRing / 32) * ripple.opacity;
      }

      context.globalAlpha = Math.min(1, visibility * (0.15 + glowWeight * (0.22 + 0.6 * wave)) + proximity * 0.75 + flash);
      context.beginPath();
      context.arc(
        x + (x - pointer.x) * push,
        y + (y - pointer.y) * push,
        1.05 + glowWeight * wave * 1.4 + proximity * 1.2 + Math.min(flash, 1),
        0, Math.PI * 2,
      );
      context.fill();
    }

    context.strokeStyle = "#ceff9b";
    for (const { x, y, radius, opacity } of activeRipples) {
      context.globalAlpha = opacity * 0.9;
      context.lineWidth = 1.6;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function tick(now) {
    if (motion.matches || document.hidden) {
      syncMotion();
      return;
    }
    pointer.x += (pointer.targetX - pointer.x) * 0.2;
    pointer.y += (pointer.targetY - pointer.y) * 0.2;
    pointer.strength += ((pointer.visible ? 1 : 0) - pointer.strength) * 0.14;
    while (ripples.length && now - ripples[0].start >= rippleDuration) ripples.shift();
    draw(now, true);
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.6);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const spacing = Math.max(31, Math.ceil(Math.sqrt(width * height / 1450)));
    dots = [];
    for (let y = spacing / 2; y < height; y += spacing) {
      for (let x = spacing / 2; x < width; x += spacing) dots.push({ x, y });
    }
    draw(performance.now(), !motion.matches);
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    if (motion.matches || document.hidden) {
      pointer.visible = false;
      pointer.strength = 0;
      ripples.length = 0;
      draw(0, false);
    } else {
      frame = requestAnimationFrame(tick);
    }
  }

  window.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || motion.matches) return;
    pointer.targetX = event.clientX;
    pointer.targetY = event.clientY;
    if (!pointer.visible) {
      pointer.x = pointer.targetX;
      pointer.y = pointer.targetY;
    }
    pointer.visible = true;
  }, { passive: true });

  window.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0 || motion.matches) return;
    if (ripples.length >= 5) ripples.shift();
    ripples.push({ x: event.clientX, y: event.clientY, start: performance.now() });
  }, { passive: true });

  document.documentElement.addEventListener("pointerleave", () => { pointer.visible = false; });
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", syncMotion);
  motion.addEventListener("change", syncMotion);
  resize();
  syncMotion();
}
