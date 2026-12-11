import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import { MotionState, stepPlanet } from "./motion";

export interface GlobeMotion {
  delta: Quaternion;
  orientation: Quaternion;
  angular: Vector3;
  route: number;
}

export function createGlobeMotion(): GlobeMotion {
  return {
    delta: new Quaternion(),
    orientation: new Quaternion().setFromEuler(new Euler(0.1, 0.5, 0)),
    angular: new Vector3(),
    route: 0,
  };
}

export function stepGlobeMotion(
  globe: GlobeMotion,
  m: MotionState,
  dt: number,
  auto: boolean,
  reduced: boolean,
): void {
  const roaming = auto && !reduced && !m.dragging && m.time - m.lastInteraction > 3.5;
  if (roaming) globe.route += 0.24 * dt;
  stepPlanet(m, dt, auto, reduced, -0.24 * Math.cos(globe.route));
  if (!auto) {
    globe.angular.set(0, 0, 0);
    return;
  }
  if (m.dragging) {
    m.pitchVelocity += (70 * (m.pitchTarget - m.pitchAngle) - 17 * m.pitchVelocity) * dt;
  } else {
    m.pitchVelocity = MathUtils.damp(
      m.pitchVelocity,
      roaming ? 0.24 * Math.sin(globe.route) : 0,
      6,
      dt,
    );
  }
  m.pitchVelocity = MathUtils.clamp(m.pitchVelocity, -0.55, 0.55);
  m.pitchAngle += m.pitchVelocity * dt;
  globe.angular.set(m.pitchVelocity, m.planetVelocity * 0.45, -m.planetVelocity);
  const speed = globe.angular.length();
  if (speed > 1e-8) {
    globe.delta.setFromAxisAngle(globe.angular.multiplyScalar(1 / speed), speed * dt);
    globe.orientation.premultiply(globe.delta).normalize();
  }
}
