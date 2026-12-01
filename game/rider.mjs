import * as THREE from 'three';
import { boardStance, modelMesh } from './model-assets.mjs';

export function createRider(skis, snowboard) {
  const model = new THREE.Group();
  const torso = modelMesh('torso');
  const head = modelMesh('head');
  head.position.y = .31;
  torso.add(head);
  const up = new THREE.Vector3(0, 1, 0);
  const axis = new THREE.Vector3();
  const poleMetal = new THREE.MeshStandardMaterial({ color: '#a7bcc0', metalness: .38, roughness: .31 });
  const poleTrim = new THREE.MeshStandardMaterial({ color: '#b36e46', roughness: .51 });
  function connect(mesh, high, low) {
    axis.subVectors(high, low);
    mesh.position.copy(high).add(low).multiplyScalar(.5);
    mesh.scale.y = axis.length();
    mesh.quaternion.setFromUnitVectors(up, axis.normalize());
  }

  function boneJoint(ankle, hip, forward, shin, thigh) {
    const leg = hip.clone().sub(ankle);
    const distance = THREE.MathUtils.clamp(leg.length(), .095, shin + thigh - .003);
    leg.normalize();
    const along = (shin * shin - thigh * thigh + distance * distance) / (2 * distance);
    const bend = Math.sqrt(Math.max(0, shin * shin - along * along));
    forward.addScaledVector(leg, -forward.dot(leg)).normalize();
    return ankle.clone().addScaledVector(leg, along).addScaledVector(forward, bend);
  }

  model.add(torso, skis, snowboard);
  const panels = [-1, 1].map(side => {
    const hardboot = modelMesh('boot'), softboot = modelMesh('softboot');
    const shoe = new THREE.Group().add(hardboot, softboot), glove = modelMesh('glove');
    glove.scale.x = side;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.010, .005, 1, 10), poleMetal);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(.043, .042, .012, 12), poleTrim);
    const upperArm = modelMesh('upperArm'), forearm = modelMesh('forearm');
    const upperLeg = modelMesh('upperLeg'), lowerLeg = modelMesh('shin');
    model.add(shoe, glove, pole, basket, upperArm, forearm, upperLeg, lowerLeg);
    return { side, shoe, hardboot, softboot, glove, pole, basket, upperArm, forearm, upperLeg, lowerLeg };
  });

  function pose(run, { tuck, touchdown, carve, deckRoll, absorbed, airLift, edgeChange }) {
    const isBoard = run.gear === 'snowboard';
    skis.visible = !isBoard;
    snowboard.visible = isBoard;
    const grip = run.trick?.grab;
    const t = grip ? THREE.MathUtils.clamp(grip.time / grip.duration, 0, 1) : 0;
    const reach = grip ? THREE.MathUtils.smoothstep(t, .02, .36) * (1 - THREE.MathUtils.smoothstep(t, .72, 1)) : 0;
    const spin = run.trick?.spin, flip = run.trick?.flip;
    const spinPhase = spin ? Math.min(1, spin.time / spin.duration) : 0;
    const flipPhase = flip ? Math.min(1, flip.time / flip.duration) : 0;
    const pullIn = Math.sin(spinPhase * Math.PI) ** 2;
    const flipCurl = THREE.MathUtils.smoothstep(flipPhase, .06, .4) *
      (1 - THREE.MathUtils.smoothstep(flipPhase, .66, .98));
    const flipLead = flip ? flip.turn * Math.sin(flipPhase * Math.PI) * (1 - flipPhase) : 0;
    const spinLead = spin ? spin.turn * Math.sin(spinPhase * Math.PI * 2) * (1 - spinPhase * .36) : 0;
    const windup = !run.airborne ? run.queuedTricks.find(item => item.spec.group === 'spin')?.spec.turn ?? 0 : 0;
    const twist = (isBoard ? 1.36 : 0) + carve * (isBoard ? -.36 : -.27) - edgeChange * .15
      - (grip?.hand || 0) * reach * .20 - windup * .21 + spinLead * .26;
    const extend = run.airborne && run.airTime > .38 && run.vertical < 0
      ? 1 - THREE.MathUtils.smoothstep(airLift, .12, .79) : 0;
    const float = run.airborne ? THREE.MathUtils.smoothstep(run.airTime, 0, .14) * .132 * (1 - extend * .79) : 0;
    const flex = tuck * .105 + touchdown * .16 + float + Math.abs(carve) * .077 + reach * .20 +
      absorbed + Math.abs(windup) * .047 + run.jumpLoad * .112 + pullIn * .037 + flipCurl * .093;
    const hip = (isBoard ? .744 : .77) - flex;
    const shiftX = -carve * (isBoard ? .13 : .19) - (isBoard ? .04 : 0) - edgeChange * .060;
    const shiftZ = (isBoard ? -.027 : -.10) - tuck * .071 + (isBoard ? carve * .075 : 0) + (grip?.z || 0) * reach * .35;
    const torsoPitch = -.25 - tuck * .34 - float - reach * .27 - run.jumpLoad * .15
      + flipLead * .40 - flipCurl * .18;
    torso.position.set(shiftX * 1.22, hip + .17, shiftZ);
    torso.rotation.set(torsoPitch, twist, carve * (isBoard ? .54 : .47) - deckRoll * .28, 'YXZ');
    head.rotation.set(-torsoPitch * .50 - flipLead * .18, -twist * .90 - carve * .11 +
      (spin?.turn || 0) * THREE.MathUtils.smoothstep(spinPhase, .52, .84) * (1 - spinPhase) * .46, -carve * .13, 'YXZ');
    torso.updateMatrix();
    for (const [index, leg] of panels.entries()) {
      const side = leg.side;
      const { x, z, yaw } = isBoard ? boardStance[index] : { x: side * .15, z: .031, yaw: 0 };
      const boot = new THREE.Vector3(x, .095, z);
      const hipYaw = isBoard ? 1.48 - carve * .21 : -.14 * carve;
      const hipSide = isBoard ? -side : side;
      const hips = new THREE.Vector3(shiftX + hipSide * .105 * Math.cos(hipYaw),
        hip - side * carve * .038, shiftZ - hipSide * .115 * Math.sin(hipYaw));
      const toe = new THREE.Vector3(-Math.sin(yaw) - carve * .19, 0, -Math.cos(yaw));
      const knee = boneJoint(boot, hips, toe, .351, .366);
      leg.hardboot.visible = !isBoard;
      leg.softboot.visible = isBoard;
      leg.shoe.position.copy(boot);
      leg.shoe.rotation.y = yaw;
      connect(leg.upperLeg, hips, knee);
      connect(leg.lowerLeg, knee, boot);
      const shoulder = new THREE.Vector3(side * .204, .185, 0).applyMatrix4(torso.matrix);
      const balance = (run.airborne ? .12 * (1 - extend * .54) : .0) + Math.abs(carve) * .07;
      const plant = !isBoard && !run.airborne ? Math.max(0, side * edgeChange) * .66 : 0;
      const width = isBoard ? .19 : .115;
      const elbow = new THREE.Vector3(shoulder.x + side * width * Math.cos(twist) - carve * .077,
        shoulder.y - .22 + balance - side * carve * .102,
        shoulder.z - side * width * Math.sin(twist) + (isBoard ? 0 : -.085));
      const wrist = new THREE.Vector3(elbow.x + side * (width + balance) * Math.cos(twist) - carve * .095,
        elbow.y - .105 + balance * .8 - side * carve * .060,
        elbow.z - side * (width + balance * .45) * Math.sin(twist) - (isBoard ? .07 : .22) + tuck * .095);
      wrist.lerp(new THREE.Vector3(shiftX + side * .105, hip + .26 + flipLead * .14, shiftZ - .18),
        Math.min(.68, pullIn * .39 + flipCurl * .59));
      wrist.y += extend * .095;
      wrist.z -= flipLead * .12;
      wrist.y -= plant * .052;
      wrist.z -= plant * .23;
      if (reach > .001 && grip.hand === side) {
        const edge = isBoard ? grip.x : grip.skiX ?? grip.x;
        const target = new THREE.Vector3(edge, .057 + Math.abs(grip.z) ** 2 * .105, grip.z);
        const forearm = target.clone().sub(shoulder).clampLength(0, .630);
        target.copy(shoulder).add(forearm);
        wrist.lerp(target, reach);
        elbow.lerp(boneJoint(wrist, shoulder, new THREE.Vector3(-.35, -.45, side * -.74), .316, .319), reach);
      }
      if (pullIn > .003 || flipCurl > .003) {
        elbow.lerp(boneJoint(wrist, shoulder, new THREE.Vector3(side, -.42, .16), .292, .306),
          Math.max(pullIn * .75, flipCurl * .7) * (grip?.hand === side ? 1 - reach : 1));
      }
      connect(leg.upperArm, shoulder, elbow);
      connect(leg.forearm, elbow, wrist);
      leg.glove.position.copy(wrist);
      leg.glove.quaternion.copy(leg.forearm.quaternion);
      leg.pole.visible = leg.basket.visible = !isBoard;
      if (!isBoard) {
        const tip = new THREE.Vector3(wrist.x + side * .12 - carve * .10,
          wrist.y - .94 + tuck * .22, wrist.z + .62 + tuck * .32);
        tip.y = THREE.MathUtils.lerp(tip.y, .035, plant);
        tip.z = THREE.MathUtils.lerp(tip.z, .045, plant);
        connect(leg.pole, wrist, tip);
        leg.basket.position.copy(tip).lerp(wrist, .08);
        leg.basket.quaternion.copy(leg.pole.quaternion);
      }
    }
  }
  return { model, pose };
}
