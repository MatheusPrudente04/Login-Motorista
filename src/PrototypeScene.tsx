import { MutableRefObject, useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Group, OrthographicCamera, Quaternion, Vector3 } from "three";
import { MotionState, stepPlanet, stepRunner } from "./motion";

const up = new Vector3(0, 1, 0);

interface PrototypeProps {
  motion: MutableRefObject<MotionState>;
  active: boolean;
  auto: boolean;
  reduced: boolean;
  onReady?: (ready: boolean) => void;
}

function World({
  motion,
  auto,
  reduced,
}: Pick<PrototypeProps, "motion" | "auto" | "reduced">) {
  const { size, camera } = useThree();
  useEffect(() => {
    const ortho = camera as OrthographicCamera;
    ortho.zoom = Math.min(size.width / 5.6, size.height / 6.05);
    ortho.updateProjectionMatrix();
  }, [size, camera]);

  const planet = useRef<Group>(null);
  const runner = useRef<Group>(null);
  const wheelRefs = useRef<Array<Group | null>>([]);
  const inverse = useRef(new Quaternion());
  const localTop = useRef(new Vector3());

  useFrame(({ camera: activeCam }, delta) => {
    if (!planet.current || !runner.current) return;
    const m = motion.current;
    const elapsed = Math.min(delta, 0.05);
    const count = Math.ceil(elapsed / (1 / 120));
    for (let i = 0; i < count; i++) {
      const dt = elapsed / count;
      stepPlanet(m, dt, auto, reduced);
      planet.current.rotation.z = -m.planetAngle;
      inverse.current.copy(planet.current.quaternion).invert();
      localTop.current.copy(up).applyQuaternion(activeCam.quaternion).applyQuaternion(inverse.current);
      stepRunner(m, dt, Math.atan2(localTop.current.x, localTop.current.y), reduced);
    }

    const angle = m.planetAngle + m.characterAngle;
    runner.current.position.set(Math.sin(angle) * 2.25, Math.cos(angle) * 2.25, 0);
    runner.current.rotation.z = -angle;
    runner.current.scale.x = m.direction || 1;
    for (const w of wheelRefs.current) {
      if (w) w.rotation.z = -m.phase * 2.5;
    }
  });

  return (
    <>
      <group ref={planet}>
        <mesh>
          <sphereGeometry args={[2.25, 48, 32]} />
          <meshStandardMaterial color="#83b49e" roughness={0.75} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[Math.sin(i * 1.5) * 1.8, Math.cos(i * 1.5) * 1.8, 1.38]}>
            <sphereGeometry args={[0.1, 8, 8]} />
            <meshStandardMaterial color="#e8eedc" />
          </mesh>
        ))}
      </group>
      <group ref={runner}>
        {/* Stylized prototype semi-truck aligned along +X */}
        <mesh position={[-0.14, 0.17, 0]}>
          <boxGeometry args={[0.52, 0.22, 0.18]} />
          <meshStandardMaterial color="#f6faf1" />
        </mesh>
        <mesh position={[0.24, 0.16, 0]}>
          <boxGeometry args={[0.18, 0.22, 0.17]} />
          <meshStandardMaterial color="#48a854" />
        </mesh>
        <mesh position={[0.32, 0.19, 0]}>
          <boxGeometry args={[0.04, 0.08, 0.15]} />
          <meshStandardMaterial color="#162319" />
        </mesh>
        {[-0.31, -0.22, 0.14, 0.28].map((wx, idx) => (
          <group
            key={wx}
            ref={(el) => {
              wheelRefs.current[idx] = el;
            }}
            position={[wx, 0.045, 0]}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.045, 0.045, 0.2, 16]} />
              <meshStandardMaterial color="#1f2937" />
            </mesh>
          </group>
        ))}
      </group>
    </>
  );
}

export function PrototypeScene(props: PrototypeProps) {
  return (
    <Canvas
      orthographic
      camera={{ position: [0, 0, 9], zoom: 100, near: 0.1, far: 30 }}
      dpr={[1, 1.5]}
      frameloop={props.active ? "always" : "never"}
      gl={{ antialias: true, alpha: true }}
    >
      <ambientLight intensity={1.4} />
      <directionalLight position={[-3, 5, 6]} intensity={3} />
      <World motion={props.motion} auto={props.auto} reduced={props.reduced} />
    </Canvas>
  );
}
