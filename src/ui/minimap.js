const REFRESH_MS = 50;

export function createMinimap(canvas, { size, buildings, roads, landmarks = [] }) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const base = canvas.ownerDocument.createElement('canvas');
  base.width = canvas.width;
  base.height = canvas.height;
  const background = base.getContext('2d');
  if (!background) return () => {};

  const { width, height } = canvas;
  const scale = Math.min(width, height) / size;
  const x = value => width / 2 + value * scale;
  const y = value => height / 2 + value * scale;

  function rectangle(context, area) {
    context.fillRect(x(area.x - area.w / 2), y(area.z - area.d / 2), area.w * scale, area.d * scale);
  }

  background.fillStyle = '#172f30';
  background.fillRect(0, 0, width, height);
  background.strokeStyle = '#274345';
  background.lineWidth = 1;
  for (let offset = -size / 2 + 7; offset < size / 2; offset += 7) {
    background.beginPath();
    background.moveTo(x(offset), 0);
    background.lineTo(x(offset), height);
    background.moveTo(0, y(offset));
    background.lineTo(width, y(offset));
    background.stroke();
  }
  background.fillStyle = '#576a76';
  roads.forEach(road => rectangle(background, road));
  background.fillStyle = '#70b99a';
  landmarks.forEach(landmark => rectangle(background, landmark));
  background.fillStyle = '#a5b8c0';
  buildings.forEach(building => rectangle(background, building));
  background.strokeStyle = '#101e2b';
  background.lineWidth = 2;
  background.strokeRect(1, 1, width - 2, height - 2);
  background.fillStyle = '#10212c';
  background.fillRect(width / 2 - 11, 5, 22, 21);
  background.fillStyle = '#e2f4fa';
  background.font = 'bold 14px system-ui, sans-serif';
  background.textAlign = 'center';
  background.textBaseline = 'middle';
  background.fillText('N', width / 2, 16);

  let lastDraw = -Infinity;
  return (position, yaw, targets, now = performance.now()) => {
    if (now - lastDraw < REFRESH_MS) return;
    lastDraw = now;
    ctx.drawImage(base, 0, 0);

    ctx.fillStyle = '#fbd56f';
    ctx.strokeStyle = '#302315';
    ctx.lineWidth = 2;
    for (const { base: crystal } of targets) {
      const cx = x(crystal.x);
      const cy = y(crystal.z);
      ctx.beginPath();
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx + 4, cy);
      ctx.lineTo(cx, cy + 5);
      ctx.lineTo(cx - 4, cy);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    }

    ctx.save();
    ctx.translate(x(position.x), y(position.z));
    ctx.rotate(yaw);
    ctx.fillStyle = '#79f3ff';
    ctx.strokeStyle = '#102030';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(-6, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(6, 6);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  };
}
