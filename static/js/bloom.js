import * as THREE from 'three';

// 先提取亮点，再对低分辨率纹理做横向和纵向模糊，最后叠回原场景。
export function createBloom(renderer, mobile) {
  const base = new THREE.WebGLRenderTarget(1, 1, { samples: mobile ? 0 : 2 });
  const horizontal = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const vertical = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const stage = new THREE.Scene();
  const camera = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  stage.add(quad);
  const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const blur = new THREE.ShaderMaterial({
    depthTest: false, vertexShader,
    uniforms: { uImage: { value: null }, uStep: { value: new THREE.Vector2() }, uExtract: { value: 1 } },
    fragmentShader: `
      varying vec2 vUv; uniform sampler2D uImage; uniform vec2 uStep; uniform float uExtract;
      vec3 sampleLight(vec2 uv){
        vec3 c = texture2D(uImage, uv).rgb;
        float light = max(max(c.r, c.g), c.b);
        return c * mix(1.,smoothstep(.39,.82,light),uExtract);
      }
      void main(){
        vec3 color = sampleLight(vUv) * .227;
        color += (sampleLight(vUv + uStep * 1.3846) + sampleLight(vUv - uStep * 1.3846)) * .316;
        color += (sampleLight(vUv + uStep * 3.2308) + sampleLight(vUv - uStep * 3.2308)) * .070;
        gl_FragColor = vec4(color, 1.);
      }`,
  });
  const composite = new THREE.ShaderMaterial({
    depthTest: false, vertexShader,
    uniforms: { uBase: { value: base.texture }, uGlow: { value: vertical.texture }, uStrength: { value: 0 } },
    fragmentShader: `varying vec2 vUv; uniform sampler2D uBase, uGlow; uniform float uStrength;
      void main(){ gl_FragColor = vec4(texture2D(uBase,vUv).rgb + texture2D(uGlow,vUv).rgb * uStrength, 1.); }`,
  });
  return {
    resize(w, h, scale) {
      if (scale < .83 && base.samples > 0) {
        base.samples = 0;
        base.dispose();
      }
      base.setSize(w, h);
      horizontal.setSize(Math.max(1, Math.floor(w / 3)), Math.max(1, Math.floor(h / 3)));
      vertical.setSize(horizontal.width, horizontal.height);
    },
    render(scene, view, strength) {
      renderer.setRenderTarget(base);
      renderer.render(scene, view);
      quad.material = blur;
      blur.uniforms.uImage.value = base.texture;
      blur.uniforms.uStep.value.set(1.05 / horizontal.width, 0);
      blur.uniforms.uExtract.value = 1;
      renderer.setRenderTarget(horizontal);
      renderer.render(stage, camera);
      blur.uniforms.uImage.value = horizontal.texture;
      blur.uniforms.uStep.value.set(0, 1.05 / horizontal.height);
      blur.uniforms.uExtract.value = 0;
      renderer.setRenderTarget(vertical);
      renderer.render(stage, camera);
      renderer.setRenderTarget(null);
      quad.material = composite;
      composite.uniforms.uStrength.value = strength;
      renderer.render(stage, camera);
    },
    dispose() {
      for (const resource of [base, horizontal, vertical, blur, composite, quad.geometry]) resource.dispose();
    },
  };
}
