let activeCanvas = null;
let rafId = null;
let stopTimer = null;

/**
 * 停止並移除煙火畫布
 */
export function stopFireworks() {
  if (stopTimer) {
    clearTimeout(stopTimer);
    stopTimer = null;
  }
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (activeCanvas && activeCanvas.parentNode) {
    activeCanvas.parentNode.removeChild(activeCanvas);
  }
  activeCanvas = null;
}

/**
 * 在螢幕上施放慶祝煙火（不阻擋點擊操作）
 */
export function launchFireworks(durationMs = 3600) {
  stopFireworks();

  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '2000';
  document.body.appendChild(canvas);
  activeCanvas = canvas;

  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();

  const colors = ['#ff4d4f', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b', '#c77dff', '#ffffff'];
  const particles = [];

  function spawnBurst(x, y) {
    const count = 46;
    const baseHueColor = colors[Math.floor(Math.random() * colors.length)];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const speed = 2.2 + Math.random() * 4.8;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.2,
        alpha: 1,
        decay: 0.014 + Math.random() * 0.014,
        radius: 2 + Math.random() * 2.2,
        color: Math.random() < 0.7 ? baseHueColor : colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  // 分波施放 5 發煙火
  const w = window.innerWidth;
  const h = window.innerHeight;
  spawnBurst(w * 0.5, h * 0.32);
  setTimeout(() => activeCanvas && spawnBurst(w * 0.25, h * 0.28), 320);
  setTimeout(() => activeCanvas && spawnBurst(w * 0.75, h * 0.26), 620);
  setTimeout(() => activeCanvas && spawnBurst(w * 0.4, h * 0.22), 1050);
  setTimeout(() => activeCanvas && spawnBurst(w * 0.65, h * 0.35), 1450);

  function tick() {
    if (!activeCanvas) return;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.085; // gravity
      p.vx *= 0.985;
      p.alpha -= p.decay;

      if (p.alpha <= 0) {
        particles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    rafId = requestAnimationFrame(tick);
  }

  rafId = requestAnimationFrame(tick);
  stopTimer = setTimeout(stopFireworks, durationMs);
}
