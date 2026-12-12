import { pointArray, pointCloud, randomSource, setPoint } from './particles.js';

// GPU 依据时间计算每一片雪的位置，越过底部即从顶部重新落下。
export function createSnow(count) {
  const random = randomSource(1209);
  const data = pointArray(count);
  for (let i = 0; i < count; i++) {
    const near = random() < .17;
    const distance = near ? random() * 8 + 3 : -random() * 33;
    const size = near ? 2.2 + random() ** 2 * 2.8 : 1.6 + random() ** 1.8 * 3.9;
    setPoint(data, i, [(random() - .5) * 49, random() * 26, distance], [.79, .88, 1],
      [size * 1.23, near ? .22 + random() * .37 : .29 + random() * .51, random(), 0]);
  }
  return pointCloud(data, { transform: `
    float speed = .34 + fract(phase * 23.7) * .91 + max(p.z, 0.) * .065;
    p.y = mod(position.y - uTime * speed, 26.) - 9.;
    p.x = mod(position.x + 24.5 + uTime * .12 + sin(uTime * .65 + phase * 43.) * .65, 49.) - 24.5;
    p.z += sin(uTime * .49 + phase * 19.) * .16;
    opacity *= smoothstep(-9., -7., p.y) * (1. - smoothstep(14., 17., p.y));
  ` });
}
