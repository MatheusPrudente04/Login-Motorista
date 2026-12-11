import { MutableRefObject, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, MathUtils } from "three";
import { MotionState } from "./motion";
import { buildTruckModel } from "./truckModel";

export const TRUCK_SCALE = 1.15;

interface TruckProps {
  motion: MutableRefObject<MotionState>;
  paused: boolean;
  reduced: boolean;
  onReady?: (ready: boolean) => void;
}

export function Truck({ motion, paused, reduced, onReady }: TruckProps) {
  const facing = useRef<Group>(null);
  const lean = useRef<Group>(null);
  const greetingTurn = useRef(false);
  const turnVelocity = useRef(0);
  const steerAngle = useRef(0);
  const trailerAngle = useRef(0);
  const wheelSpin = useRef(0);
  const greetPhase = useRef(0);
  const greetWeight = useRef(0);

  const rig = useMemo(() => buildTruckModel(), []);

  useEffect(() => {
    onReady?.(true);
    return () => {
      onReady?.(false);
      rig.dispose();
    };
  }, [rig, onReady]);

  useFrame((_, delta) => {
    if (!facing.current || !lean.current) return;
    const dt = Math.min(delta, 0.05);
    const m = motion.current;

    if (!paused) {
      greetingTurn.current = false;
    } else if (m.activity < 0.06) {
      greetingTurn.current = true;
    }

    // When moving, align +Z forward along heading; when paused, turn to a hero 3/4 view toward the camera
    const heroCameraAngle = (m.cameraHeading ?? 0) - 0.42;
    const desired = paused
      ? greetingTurn.current
        ? heroCameraAngle
        : facing.current.rotation.y
      : (m.heading ?? 0) + Math.PI / 2;

    const turn = Math.atan2(
      Math.sin(desired - facing.current.rotation.y),
      Math.cos(desired - facing.current.rotation.y),
    );

    if (paused) {
      const acceleration = MathUtils.clamp(18 * turn - 8.5 * turnVelocity.current, -5.5, 5.5);
      turnVelocity.current = MathUtils.clamp(turnVelocity.current + acceleration * dt, -2.2, 2.2);
      if (Math.abs(turn) < 3e-3 && Math.abs(turnVelocity.current) < 0.025) {
        turnVelocity.current = 0;
      }
      facing.current.rotation.y += turnVelocity.current * dt;
    } else {
      const rotation = turn * (1 - Math.exp(-12 * dt));
      facing.current.rotation.y += rotation;
      turnVelocity.current = rotation / Math.max(dt, 1e-4);
    }

    const turning =
      paused && greetingTurn.current && !reduced
        ? MathUtils.smoothstep(Math.abs(turnVelocity.current), 0.08, 1.2)
        : 0;

    // Front wheel steering into corners
    const targetSteer = paused ? 0 : MathUtils.clamp(turn * 0.72, -0.42, 0.42);
    steerAngle.current = MathUtils.damp(steerAngle.current, targetSteer, 10, dt);
    rig.frontLeftKnuckle.rotation.y = steerAngle.current;
    rig.frontRightKnuckle.rotation.y = steerAngle.current;

    // Articulated semi-trailer swing around fifth-wheel kingpin
    const targetTrailer = MathUtils.clamp(-turnVelocity.current * 0.14, -0.35, 0.35);
    trailerAngle.current = MathUtils.damp(trailerAngle.current, targetTrailer, 6.5, dt);
    rig.trailerPivot.rotation.y = trailerAngle.current;

    // Wheel spin matching travel speed across planet surface
    const surfaceSpeed = Math.abs(m.characterVelocity) * 2.25;
    const spinSpeed = (surfaceSpeed + turning * 0.18) / (0.036 * TRUCK_SCALE);
    wheelSpin.current = (wheelSpin.current + spinSpeed * dt) % (Math.PI * 2);
    for (let i = 0; i < rig.wheels.length; i++) {
      rig.wheels[i].rotation.x = wheelSpin.current;
    }

    // Smooth suspension pitch & cab body roll (zero vertical hop/bounce)
    lean.current.rotation.x = MathUtils.damp(
      lean.current.rotation.x,
      Math.min(Math.abs(m.characterVelocity) * 0.025, 0.032) * (reduced ? 0.35 : 1),
      6,
      dt,
    );
    rig.cabPivot.rotation.z = MathUtils.damp(
      rig.cabPivot.rotation.z,
      MathUtils.clamp(-turnVelocity.current * 0.018, -0.035, 0.035) * (reduced ? 0.3 : 1),
      6,
      dt,
    );
    rig.cabPivot.position.y = 0.052;

    // Warm headlight & amber marker flash greeting when paused and facing camera
    const greetReady =
      paused &&
      greetingTurn.current &&
      Math.abs(turn) < 0.08 &&
      Math.abs(turnVelocity.current) < 0.15;
    greetWeight.current = MathUtils.damp(
      greetWeight.current,
      greetReady ? 1 : 0,
      greetReady ? 4 : 9,
      dt,
    );
    if (greetWeight.current < 1e-4) {
      greetWeight.current = 0;
      greetPhase.current = 0;
    } else if (greetReady && !reduced) {
      greetPhase.current += dt * Math.PI * 2 * 0.85;
    }

    const pulse =
      greetWeight.current > 0.7 && !reduced
        ? Math.max(0, Math.sin(greetPhase.current * 2)) * 1.4
        : 0;
    rig.headlightMat.emissiveIntensity = 0.9 + pulse;
    rig.amberMarkerMat.emissiveIntensity = 0.65 + pulse * 0.8;
    rig.tailLightMat.emissiveIntensity = paused ? 1.35 : 0.7;
  });

  return (
    <group ref={facing} rotation={[0, Math.PI / 2, 0]}>
      <group ref={lean}>
        <group scale={TRUCK_SCALE} position={[0, -0.006, 0]}>
          <primitive object={rig.root} dispose={null} />
        </group>
      </group>
    </group>
  );
}
