import * as THREE from 'three';
import { config } from './config.js';
import { clamp, pointArray, pointCloud, randomSource, rgb, setPoint, smooth, TAU, updatePoints } from './particles.js';

const { base, height, radius, turns } = config.tree;

// 枝条在每层下沿略微张开，并沿圆周形成错落的枝簇。
function branchRadius(t, angle) {
  const tier = (1 - (t * 8.4) % 1) ** 3;
  const lobes = .91 + .064 * Math.cos(angle * 9 + t * 37) + .048 * Math.sin(angle * 15 - t * 49);
  return radius * (1 - t) ** .83 * (.87 + .16 * tier) * lobes;
}

function createNeedles(count) {
  const random = randomSource(2554);
  const data = pointArray(count);
  const scattered = new Float32Array(count * 3);
  const heart = new Float32Array(count * 3);
  const silver = rgb(config.tree.silver), gold = rgb(config.tree.champagne), pink = rgb(config.tree.blush);
  for (let i = 0; i < count; i++) {
    let t = random() ** 1.33;
    const tip = random();
    if (tip < .32) {
      const tier = Math.floor(t * 8.4);
      t = clamp((tier + random() ** 2 * .33) / 8.4, .002, .998);
    }
    const angle = random() * TAU;
    const shell = random();
    const depth = shell > .30 ? .72 + .28 * random() ** .64 : .13 + .66 * Math.sqrt(random());
    const r = branchRadius(t, angle) * depth;
    const y = base + height * t + (1 - depth) * .23 + (random() - .5) * (.15 - t * .08);
    const spark = random();
    const warm = random();
    const cluster = .58 + .42 * Math.sin(angle * 13.5 + t * 48.) ** 2;
    const size = spark > .993 ? 8 + random() * 5 : spark > .945 ? 3.4 + random() * 2.5 : 1.37 + random() ** 1.75 * 2.35;
    const strength = spark > .945 ? .76 + random() * .35 : (.16 + random() ** 1.65 * .50) * cluster;
    setPoint(data, i, [r * Math.cos(angle), y, r * Math.sin(angle)], warm > .975 ? pink : warm > .835 ? gold : silver,
      [size, strength, random(), spark > .993 ? 1 : .02]);

    const radial = 2.0 + random() ** .68 * 10.4;
    scattered.set([Math.cos(angle) * radial, (random() - .43) * 10, Math.sin(angle) * radial * .67], i * 3);

    // 参数化心形沿径向填充，厚度随边缘逐渐缩小，侧面也能看见曲面。
    const q = random() * TAU;
    const f = .07 + .93 * Math.sqrt(random());
    const x = 16 * Math.sin(q) ** 3;
    const hy = 13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q);
    const width = Math.sqrt(1 - f * f) * 1.34;
    const hz = (random() > .5 ? -1 : 1) * width * (.33 + .67 * random() ** .42);
    heart.set([x * .159 * f, 3.56 + hy * .157 * f, hz], i * 3);
  }
  return pointCloud(data, {
    extras: { aDispersed: { array: scattered, size: 3 }, aHeart: { array: heart, size: 3 } },
    uniforms: { uGather: { value: 0 }, uMorph: { value: 0 }, uScatter: { value: 0 }, uHeartAngle: { value: 0 } },
    transform: `
      float f = smoothstep(phase * .24, .77 + phase * .23, uGather);
      vec3 formation = mix(aDispersed, position, f);
      float side = 0.5 * sin(phase * 239.7);
      vec3 drift = vec3(p.x * .26 + side, sin(phase * 67.) * .6, p.z * .30 + cos(phase * 87.) * .45);
      float turn = cos(uHeartAngle), sideTurn = sin(uHeartAngle);
      vec3 heart = vec3(aHeart.x * turn + aHeart.z * sideTurn, aHeart.y, aHeart.z * turn - aHeart.x * sideTurn);
      p = mix(formation, heart, uMorph) + drift * uScatter;
      p.y += sin(uTime * 1.2 + phase * 42.) * .022;
      tint = mix(tint, mix(vec3(1., .36, .59), vec3(1., .78, .82), phase), uMorph * .94);
      opacity *= mix(.30, 1., f) * (1. - .28 * uScatter);
    `,
  });
}

function ribbonPosition(t, radialOffset = 0) {
  const angle = t * TAU * turns + .9;
  const r = radius * 1.115 * (1 - t) ** .90 + .065 + radialOffset;
  return new THREE.Vector3(Math.cos(angle) * r, base + .075 + t * (height + .045), Math.sin(angle) * r);
}

function createRibbon() {
  class Helix extends THREE.Curve {
    getPoint(t) { return ribbonPosition(t); }
    getPointAt(t) { return this.getPoint(t); }
    getTangentAt(t) { return this.getTangent(t); }
  }
  const segments = 900, sides = 5;
  const geometry = new THREE.TubeGeometry(new Helix(), segments, .018, sides, false);
  const along = new Float32Array(geometry.attributes.position.count);
  for (let i = 0; i < along.length; i++) along[i] = Math.floor(i / (sides + 1)) / segments;
  geometry.setAttribute('aAlong', new THREE.BufferAttribute(along, 1));
  const filament = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uReveal: { value: 0 }, uOpacity: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aAlong; varying float vT; varying float vFront, vFacing;
      void main() { vT = aAlong; vec4 mv = modelViewMatrix * vec4(position, 1.);
        vFront = mv.z - (modelViewMatrix * vec4(0.,position.y,0.,1.)).z;
        vFacing = dot(normalize(normalMatrix * normal), normalize(-mv.xyz));
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uReveal, uOpacity; varying float vT, vFront, vFacing;
      void main() {
        float front = smoothstep(-2.6, 2.3, vFront);
        float pulse = pow(.5 + .5 * sin(vT * 125. - uTime * 2.), 9.);
        float reveal = smoothstep(vT - .023, vT + .004, uReveal);
        gl_FragColor = vec4(mix(vec3(.61,.78,1.), vec3(.98,.93,1.), front),
          (.22 + front * .52 + pulse * .27) * reveal * uOpacity * smoothstep(.08,.60,vFacing));
      }`,
  }));

  const random = randomSource(925);
  const dust = pointArray(3300);
  const progress = new Float32Array(3300);
  for (let i = 0; i < progress.length; i++) {
    const t = random() ** 1.2;
    const position = ribbonPosition(t, (random() + random() - 1) * (.20 - .12 * t));
    position.y += (random() + random() - 1) * .15;
    const bright = random() > .966;
    progress[i] = t;
    setPoint(dust, i, position.toArray(), random() > .87 ? [1, .84, .69] : [.75, .86, 1],
      [bright ? 3.8 + random() * 3 : 1.3 + random() * 1.75, .21 + random() * .63, random(), bright ? .55 : 0]);
  }
  const glitter = pointCloud(dust, {
    extras: { aProgress: { array: progress, size: 1 } }, uniforms: { uReveal: { value: 0 } },
    transform: 'opacity *= smoothstep(aProgress - .035, aProgress + .02, uReveal);',
  });

  const runners = pointArray(27);
  for (let i = 0; i < 27; i++) {
    setPoint(runners, i, [0, 0, 0], [1, .93, .86], [6 + random() * 7, .62 + random() * .44, i / 27, .86]);
  }
  const stream = pointCloud(runners, {
    uniforms: { uReveal: { value: 0 } },
    transform: `
      float t = fract(phase + uTime * (.063 + mod(phase * 27., 3.) * .005));
      float angle = t * ${TAU * turns} + .9;
      float r = ${radius * 1.115} * pow(1. - t, .90) + .065;
      p = vec3(cos(angle) * r, ${base + .075} + t * ${height + .045}, sin(angle) * r);
      opacity *= smoothstep(.015, .045, t) * (1. - smoothstep(.94, .999, t)) * smoothstep(t - .018, t + .017, uReveal);
    `,
  });
  const ribbon = new THREE.Group();
  ribbon.add(filament, glitter, stream);
  return { group: ribbon, filament, glitter, stream };
}

// 两面各由十个三角形组成，中间的凸起形成宝石切面。
function facetedStar() {
  const coordinates = [], colors = [];
  const facets = ['#fff5d3', '#f5cd82', '#fff9e5', '#e9a94f', '#fff0b4', '#ffdc93'];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const vertex = (index) => {
        const angle = Math.PI / 2 + index * Math.PI / 5;
        const r = index % 2 ? .177 : .371;
        return [Math.cos(angle) * r, Math.sin(angle) * r, 0];
      };
      coordinates.push(0, 0, side * .113, ...vertex(i), ...vertex(i + 1));
      for (let v = 0; v < 3; v++) colors.push(...rgb(facets[(i + v % 2) % facets.length]));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(coordinates, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
}

function createCrown() {
  const crown = new THREE.Group();
  crown.position.y = base + height + .47;
  const star = facetedStar();
  const data = pointArray(48);
  const random = randomSource(321);
  setPoint(data, 0, [0, 0, .04], [1, .71, .32], [76, .38, .5, .78]);
  setPoint(data, 1, [0, 0, .09], [1, .84, .50], [39, .54, .64, 1]);
  for (let i = 2; i < 48; i++) {
    const angle = random() * TAU, r = .22 + random() ** 1.7 * .64;
    setPoint(data, i, [Math.cos(angle) * r, Math.sin(angle) * r, (random() - .5) * .43], [1, .79, .54],
      [1.55 + random() * 3.5, .4 + random() * .55, random(), .32]);
  }
  const halo = pointCloud(data);
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(2.36, 2.36), new THREE.ShaderMaterial({
    uniforms: { uGlow: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);}',
    fragmentShader: `varying vec2 vUv; uniform float uGlow;
      void main(){
        vec2 p = (vUv-.5)*2.; vec2 q = abs(p);
        vec2 diag = abs(vec2(p.x+p.y,p.y-p.x));
        float ray = exp(-q.x*95.-q.y*4.2) + exp(-q.y*91.-q.x*4.7);
        ray += .31 * (exp(-diag.x*73.-diag.y*5.6) + exp(-diag.y*73.-diag.x*5.6));
        float fog = .18 * exp(-dot(p,p)*9.);
        gl_FragColor=vec4(1.,.77,.44,(ray+fog)*uGlow*(1.-smoothstep(.64,.96,length(p))));
      }`,
  }));
  flare.position.z = .07;
  crown.add(star, halo, flare);
  return { crown, star, halo, flare };
}

function createOrnaments() {
  const ornaments = new THREE.Group();
  const random = randomSource(7789);
  const sphere = new THREE.SphereGeometry(.1, 14, 10);
  const gold = new THREE.MeshStandardMaterial({ color: '#e5b771', metalness: .28, roughness: .32, emissive: '#9f5b21', emissiveIntensity: .35 });
  const red = new THREE.MeshStandardMaterial({ color: '#bb3658', metalness: .28, roughness: .24, emissive: '#831930', emissiveIntensity: .36 });
  const silver = new THREE.LineBasicMaterial({ color: '#c2d9f5', transparent: true, opacity: .94 });
  const bell = new THREE.LatheGeometry([[0, .101], [.050, .084], [.070, .049], [.078, -.033], [.103, -.071], [.118, -.079], [.118, -.096], [.094, -.101]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
  const clasp = new THREE.TorusGeometry(.026, .008, 6, 11);
  const flakeCoords = [];
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6, x = Math.cos(a), y = Math.sin(a);
    flakeCoords.push(0, 0, 0, x * .153, y * .153, 0);
    for (const s of [-1, 1]) flakeCoords.push(x * .091, y * .091, 0, x * .129 - s * y * .041, y * .129 + s * x * .041, 0);
  }
  const flake = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(flakeCoords, 3));
  for (let i = 0; i < 24; i++) {
    const angle = i * 2.39996;
    const t = .085 + i / 24 * .743 + random() * .034;
    const r = branchRadius(t, angle) + .085;
    const mount = new THREE.Group();
    const kind = i % 7;
    if (kind === 2 || kind === 6) {
      mount.add(new THREE.LineSegments(flake, silver));
    } else if (kind === 5) {
      const sparkle = facetedStar();
      sparkle.scale.setScalar(.29);
      mount.add(sparkle);
    } else {
      const charm = new THREE.Mesh(kind === 1 ? bell : sphere, kind < 2 || kind === 4 ? gold : red);
      if (kind === 1) {
        charm.scale.setScalar(1.25);
        charm.rotation.z = (random() - .5) * .5;
        const clapper = new THREE.Mesh(sphere, gold);
        clapper.scale.setScalar(.29);
        clapper.position.y = -.115;
        charm.add(clapper);
      }
      const loop = new THREE.Mesh(clasp, gold);
      loop.position.y = .121;
      mount.add(charm, loop);
    }
    mount.position.set(r * Math.cos(angle), base + t * height - .074, r * Math.sin(angle));
    mount.rotation.y = Math.PI / 2 - angle;
    mount.scale.setScalar(.85);
    ornaments.add(mount);
  }
  return ornaments;
}

export function createTree(count) {
  const group = new THREE.Group();
  const needles = createNeedles(count);
  const ribbon = createRibbon();
  const ornaments = createOrnaments();
  const crown = createCrown();
  group.add(needles, ribbon.group, ornaments, crown.crown);
  return { group, needles, ribbon, ornaments, ...crown };
}

export function updateTree(tree, time, pixel, intro, egg, angle) {
  tree.group.rotation.y = angle;
  updatePoints(tree.needles, time, pixel, smooth(.85, 2.3, intro));
  const needles = tree.needles.material.uniforms;
  needles.uGather.value = smooth(1.55, 4.85, intro);
  needles.uMorph.value = egg.morph;
  needles.uScatter.value = egg.scatter;
  needles.uHeartAngle.value = -angle + (egg.active ? Math.sin(egg.elapsed * .82 - 1.11) * .56 : 0);
  const reveal = 1.045 * smooth(4.1, 5.80, intro);
  const visible = egg.decoration;
  const filament = tree.ribbon.filament.material.uniforms;
  filament.uTime.value = time;
  filament.uReveal.value = reveal;
  filament.uOpacity.value = visible;
  for (const points of [tree.ribbon.glitter, tree.ribbon.stream]) {
    updatePoints(points, time, pixel, visible);
    points.material.uniforms.uReveal.value = reveal;
  }
  tree.ornaments.scale.setScalar(.94 + .06 * visible);
  tree.ornaments.visible = intro > 4.76 && visible > .84;
  const light = smooth(5.32, 6.36, intro) * visible;
  tree.crown.visible = light > .007;
  tree.crown.rotation.y = -angle + Math.sin(time * .75) * .25;
  tree.crown.scale.setScalar((.86 + light * .14) * (1 + .031 * Math.sin(time * 2.35)));
  tree.star.material.opacity = light;
  tree.flare.material.uniforms.uGlow.value = light * (.72 + .17 * Math.sin(time * 2.35));
  updatePoints(tree.halo, time, pixel, light * (.83 + .15 * Math.sin(time * 2.35)));
}
