let cached: string | null = null;

/**
 * A generated dusk gradient with a faint grid, used before a folder is chosen.
 * The grid makes the glass refraction easy to see.
 */
export function defaultBackdropUrl(): string {
  if (cached) return cached;
  const w = 1920;
  const h = 1080;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#3a4a8c');
  sky.addColorStop(0.45, '#f08a3c');
  sky.addColorStop(0.62, '#ff6a2b');
  sky.addColorStop(0.63, '#2a3150');
  sky.addColorStop(1, '#0d1020');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const sun = ctx.createRadialGradient(w * 0.3, h * 0.6, 0, w * 0.3, h * 0.6, 420);
  sun.addColorStop(0, 'rgba(255,240,200,1)');
  sun.addColorStop(0.08, 'rgba(255,200,120,0.9)');
  sun.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
    ctx.stroke();
  }

  cached = c.toDataURL('image/png');
  return cached;
}
