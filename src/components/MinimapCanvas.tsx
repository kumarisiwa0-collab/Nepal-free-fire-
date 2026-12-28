import { useEffect, useRef } from 'react';
import { LANDMARKS, WORLD_RADIUS } from '../game/data';
import { HudSnapshot } from '../game/types';

interface MinimapCanvasProps {
  snap: HudSnapshot;
  size?: number;
}

export function MinimapCanvas({ snap, size = 148 }: MinimapCanvasProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const r = size / 2;
    const scale = r / (WORLD_RADIUS * 1.05);
    const toX = (wx: number) => r + wx * scale;
    const toY = (wz: number) => r + wz * scale;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 4, 0, Math.PI * 2);
    ctx.clip();

    // Base Nepal elevation gradient background (Snow north -> Green mid -> Golden Terai south)
    const bg = ctx.createLinearGradient(0, 0, 0, size);
    bg.addColorStop(0, '#cfd8e3');
    bg.addColorStop(0.28, '#536b54');
    bg.addColorStop(0.68, '#4e683e');
    bg.addColorStop(1, '#9c8c4a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Phewa Lake silhouette
    ctx.fillStyle = '#0e7490';
    ctx.beginPath();
    ctx.ellipse(toX(-58), toY(-18), 32 * scale, 22 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lumbini pond
    ctx.fillStyle = '#0891b2';
    ctx.fillRect(toX(-59), toY(51), 14 * scale, 10 * scale);

    // Durbar Square plaza circle
    ctx.fillStyle = '#a07257';
    ctx.beginPath();
    ctx.arc(toX(0), toY(4), 24 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Landmark labels
    ctx.font = '600 8px Plus Jakarta Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    for (const lm of LANDMARKS) {
      if (lm.id === 'durbar' || lm.id === 'lumbini' || lm.id === 'terai' || lm.id === 'himalaya') {
        ctx.fillText(lm.biome.split(' ')[0], toX(lm.x), toY(lm.z));
      }
    }

    // Outside blizzard tint
    if (snap.mode === 'br') {
      ctx.save();
      ctx.fillStyle = 'rgba(6, 182, 212, 0.28)';
      ctx.beginPath();
      ctx.rect(0, 0, size, size);
      ctx.arc(toX(snap.zoneCenterX), toY(snap.zoneCenterZ), Math.max(2, snap.zoneRadius * scale), 0, Math.PI * 2, true);
      ctx.fill('evenodd');
      ctx.restore();

      // Safe zone crisp ring
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toX(snap.zoneCenterX), toY(snap.zoneCenterZ), Math.max(2, snap.zoneRadius * scale), 0, Math.PI * 2);
      ctx.stroke();
    }

    // World entities (vehicles, airdrop, ziplines, allies, enemies)
    for (const ent of snap.minimapEntities) {
      const ex = toX(ent.x);
      const ey = toY(ent.z);
      if (ent.kind === 'enemy') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'ally') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'airdrop') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(ex - 3.5, ey - 3.5, 7, 7);
      } else if (ent.kind === 'vehicle') {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(ex - 2.5, ey - 2.5, 5, 5);
      } else if (ent.kind === 'zipline') {
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player cone & directional triangle
    const px = toX(snap.playerX);
    const py = toY(snap.playerZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-snap.playerYaw + Math.PI);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 18, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#0b1118';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 4.5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4.5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Outer tactical compass bezel
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r, r, r - 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.font = '700 9px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', r, 12);
    ctx.fillStyle = 'rgba(241,245,249,0.75)';
    ctx.fillText('S', r, size - 5);
    ctx.fillText('W', 9, r + 3);
    ctx.fillText('E', size - 9, r + 3);
  }, [snap, size]);

  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      className="block rounded-full shadow-lg"
      style={{ width: size, height: size }}
      aria-label="Nepal Tactical Mini-Map"
    />
  );
}
