import * as THREE from 'three';

export function driftingPowder(height, software) {
  const limit = software ? 104 : 210;
  const positions = new Float32Array(limit * 3);
  const radii = new Float32Array(limit);
  const opacity = new Float32Array(limit);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('radius', new THREE.BufferAttribute(radii, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('alpha', new THREE.BufferAttribute(opacity, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { projectionScale: { value: 500 } },
    transparent: true, depthWrite: false,
    vertexShader: `attribute float radius;
      attribute float alpha;
      uniform float projectionScale;
      varying float strength;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main(){
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        strength = alpha;
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(radius * projectionScale / max(eye.z * -1.0, .15), 1.0, 136.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `varying float strength;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main(){
        vec2 p = (gl_PointCoord - .5) * 2.0;
        float cloud = max(0.0, 1.0 - dot(p,p));
        float shoulder = max(0.0, 1.0 - dot(p + vec2(.27,.16),p + vec2(.27,.16))*1.47);
        float wisps = cloud * cloud * .65 + shoulder * shoulder * .25;
        if (wisps * strength < .006) discard;
        vec3 tint = mix(vec3(.64,.75,.86),vec3(.94,.97,1.0),1.0-smoothstep(-.55,.42,p.y-p.x*.21));
        gl_FragColor = vec4(tint, wisps * strength);
        #include <logdepthbuf_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Points(geometry, material);
  mesh.frustumCulled = false;
  const particles = Array.from({ length: limit }, () => ({ age: 1, life: 0 }));
  let cursor = 0, supply = 0, landing = 0;
  const rand = () => Math.random() - .5;

  function emit(run, side, dx, dz, force, burst) {
    const p = particles[cursor];
    cursor = (cursor + 1) % limit;
    const scatter = .25 + force * .16 + Math.random() * (run.gear === 'ski' ? .25 : .38);
    p.x = run.x - dx * (.57 + Math.random() * .26) + dz * side * scatter;
    p.z = run.z - dz * (.57 + Math.random() * .26) - dx * side * scatter;
    p.y = height(p.x,p.z) + .13 + force * .12;
    const carry = run.speed * .26 - 1.2 - force * 1.1;
    p.vx = dx * carry + dz * side * (1.35 + force * 3.1) + rand() * 1.5;
    p.vz = dz * carry - dx * side * (1.35 + force * 3.1) + rand() * 1.5;
    p.vy = .86 + Math.random() * 1.62 + force * 1.44 + (burst ? .72 : 0);
    p.age = 0;
    p.life = .47 + Math.random() * .53;
    p.size = (.18 + Math.random() * .29) * (1 + force * .9);
  }

  function update(run, carve, dt, viewScale) {
    const velocity = Math.min(1, run.speed / 20);
    const force = Math.abs(carve) * (.48 + velocity * .52);
    if (!run.airborne && run.speed > 1.6 && dt > 0) {
      const dx = Math.sin(run.heading), dz = Math.cos(run.heading);
      const burst = run.landing > landing + .16;
      supply += dt * (10 + velocity * 35 + force * 79) + (burst ? 15 : 0);
      for (; supply >= 1; supply--) {
        const side = force < .18 || burst ? (cursor % 2 ? 1 : -1) : (carve < 0 ? 1 : -1);
        emit(run, side, dx, dz, force + (burst ? .29 : 0), burst);
      }
    } else {
      supply = 0;
    }
    landing = run.landing;
    let index = 0;
    const damp = Math.exp(-1.7 * dt);
    for (const p of particles) {
      p.age += dt;
      if (p.age >= p.life) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= damp;
      p.vz *= damp;
      p.vy -= dt * 2.25;
      p.y = Math.max(p.y, height(p.x,p.z) + .085);
      const progress = p.age / p.life;
      positions[index * 3] = p.x;
      positions[index * 3 + 1] = p.y;
      positions[index * 3 + 2] = p.z;
      radii[index] = p.size * (.75 + progress * 1.20);
      opacity[index] = (.53 + Math.min(1, p.size) * .33) * (1 - progress) ** 1.3;
      index++;
    }
    for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
    geometry.setDrawRange(0, index);
    material.uniforms.projectionScale.value = viewScale;
  }

  return { mesh, update, reset() {
    for (const p of particles) p.life = 0;
    supply = landing = 0;
    geometry.setDrawRange(0, 0);
  } };
}
