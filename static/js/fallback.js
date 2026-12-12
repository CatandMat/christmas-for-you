// 无法使用 WebGL 时，用 Canvas 2D 继续展示程序生成的星空和圣诞树。
export function createFallback(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const random = (() => {
    let state = 2779;
    return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  })();
  const stars = Array.from({ length: 370 }, () => [random(), random(), random()]);
  const points = Array.from({ length: 2800 }, () => [random() ** 1.26, random(), random()]);
  const dust = Array.from({ length: 800 }, () => [random(), random(), random()]);
  const tau = Math.PI * 2;
  let w, h, crown;
  let last = -1;

  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w;
    canvas.height = h;
    last = -1;
  }

  return {
    resize,
    draw({ time, egg, reduced }) {
      if (reduced && last === egg.morph) return crown;
      if (!reduced && last >= 0 && time - last < .027) return crown;
      last = reduced ? egg.morph : time;
      const t = reduced ? 0 : time;
      const cx = w * .5;
      const top = h * .17, floor = h * .694;
      const rx = Math.min(w * .36, h * .245);
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#060917'); sky.addColorStop(.58, '#0c1930'); sky.addColorStop(1, '#05070d');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      for (const [x, y, r] of stars) {
        ctx.fillStyle = `rgba(209,227,255,${.17 + .45 * r * (.7 + .3 * Math.sin(t * 1.4 + x * 131))})`;
        ctx.fillRect(x * w, (y * h + t * (2 + 9 * r)) % h, r > .96 ? 2 : 1, 1);
      }
      for (const [p, q, v] of dust) {
        const ring = ((p * 5) | 0) / 5;
        const angle = q * tau + t * .045;
        const r = rx * (1 + ring * 1.14 + v * .11);
        ctx.fillStyle = `rgba(248,197,117,${.12 + v * .56})`;
        ctx.fillRect(cx + r * Math.cos(angle), floor + 7 + r * .125 * Math.sin(angle), 1.2, 1.2);
      }
      const spin = t * .314;
      for (const [p, q, v] of points) {
        const theta = q * tau + spin;
        const r = rx * (1 - p) ** .84 * (.72 + .27 * (1 - p * 8 % 1) ** 3);
        const treeX = r * Math.cos(theta) * (.46 + .54 * v);
        const treeY = floor - p * (floor - top - 15) + Math.sin(theta) * r * .092;
        const a = p * tau * 4;
        const heartX = rx * v * Math.sin(a) ** 3 * Math.cos(spin * .58);
        const heartY = h * .434 - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * v * rx * .059;
        const x = cx + treeX + (heartX - treeX) * egg.morph + Math.sin(q * 50) * rx * egg.scatter * .35;
        const y = treeY + (heartY - treeY) * egg.morph + Math.sin(p * 63) * rx * egg.scatter * .26;
        const opacity = (.24 + .67 * v ** 2) * (.78 + .22 * Math.sin(q * 110 + t * (1 + p * 2)));
        ctx.fillStyle = egg.morph > .2 ? `rgba(255,152,190,${opacity})` : `rgba(${v > .88 ? '255,212,147' : '199,221,255'},${opacity})`;
        const size = v > .989 ? 2.3 : 1.15;
        ctx.fillRect(x, y, size, size);
      }
      ctx.beginPath();
      for (let i = 0; i <= 440; i++) {
        const p = i / 440;
        const a = p * tau * 7 + spin;
        const r = rx * (1 - p) ** .85;
        const x = cx + Math.cos(a) * r, y = floor - p * (floor - top - 12) + Math.sin(a) * r * .12;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(230,235,255,${egg.decoration * .72})`;
      ctx.stroke();
      const glow = ctx.createRadialGradient(cx, top, 0, cx, top, 49);
      glow.addColorStop(0, `rgba(255,220,141,${.34 * egg.decoration})`); glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - 49, top - 49, 98, 98);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 === 0 ? 17 : 7.7;
        ctx.lineTo(cx + r * Math.cos(a), top + r * Math.sin(a));
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(255,225,158,${egg.decoration})`;
      ctx.fill();
      crown = { x: cx, y: top };
      return crown;
    },
  };
}
