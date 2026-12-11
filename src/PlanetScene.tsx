import { MutableRefObject, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  ACESFilmicToneMapping,
  Group,
  MathUtils,
  OrthographicCamera,
  PMREMGenerator,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { AdaptiveResolution } from "./AdaptiveResolution";
import { createGlobeMotion, stepGlobeMotion } from "./globeMotion";
import { MotionState } from "./motion";
import { surfaceRadius, usePlanetAsset } from "./planetAsset";
import { PrototypeScene } from "./PrototypeScene";
import { isSoftwareGl, renderQuality } from "./renderQuality";
import { createSurfaceMotion, stepSurface } from "./surfaceMotion";
import { Truck } from "./Truck";

const up = new Vector3(0, 1, 0);

export interface PlanetSceneProps {
  motion: MutableRefObject<MotionState>;
  active: boolean;
  auto: boolean;
  reduced: boolean;
  prototype?: boolean;
  onReady?: (ready: boolean) => void;
}

function StudioEnvironment() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    scene.environment = target.texture;
    room.dispose();
    pmrem.dispose();
    return () => {
      scene.environment = null;
      target.dispose();
    };
  }, [gl, scene]);

  return null;
}

function ResponsiveCamera() {
  const { size, camera } = useThree();
  useEffect(() => {
    const ortho = camera as OrthographicCamera;
    const small = size.width < 700;
    ortho.zoom = small
      ? Math.min(size.width / 5.45, size.height / 5.15)
      : size.width / 5.25;
    ortho.updateProjectionMatrix();
  }, [size.width, size.height, camera]);
  return null;
}

function World({ motion, auto, reduced, onReady }: PlanetSceneProps) {
  const planet = useRef<Group>(null);
  const runner = useRef<Group>(null);
  const asset = usePlanetAsset();
  const [truckReady, setTruckReady] = useState(false);

  useEffect(() => {
    onReady?.(!!asset && truckReady);
  }, [asset, truckReady, onReady]);

  const radius = useRef(2.19);
  const radiusReady = useRef(false);
  const surface = useRef(createSurfaceMotion());
  const globe = useMemo(createGlobeMotion, []);
  const frame = useMemo(
    () => ({
      screenUp: new Vector3(),
      localVelocity: new Vector3(),
      cameraFront: new Vector3(),
      inverseRunner: new Quaternion(),
    }),
    [],
  );

  const size = useThree((state) => state.size);
  const small = size.width < 700;
  const zoom = small
    ? Math.min(size.width / 5.45, size.height / 5.15)
    : size.width / 5.25;
  const centerY = small ? -0.26 : (size.height / zoom) * 0.19 - 2.17;

  useFrame(({ camera }, delta) => {
    if (!asset || !truckReady || !planet.current || !runner.current) return;
    const m = motion.current;
    const elapsed = Math.min(delta, 0.05);
    const count = Math.ceil(elapsed / (1 / 120));
    frame.screenUp.copy(up).applyQuaternion(camera.quaternion);
    for (let i = 0; i < count; i++) {
      const dt = elapsed / count;
      stepGlobeMotion(globe, m, dt, auto, reduced);
      stepSurface(surface.current, m, globe.orientation, frame.screenUp, dt, reduced, !auto);
    }
    planet.current.quaternion.copy(globe.orientation);
    const s = surface.current;
    const targetR =
      surfaceRadius(asset.surface, s.current.x, s.current.y, s.current.z) * 2.25 + 6e-3;
    if (!radiusReady.current) {
      radius.current = targetR;
      radiusReady.current = true;
    } else {
      radius.current = MathUtils.damp(radius.current, targetR, 6.5, elapsed);
    }
    runner.current.position.copy(s.worldNormal).multiplyScalar(radius.current);
    runner.current.quaternion.setFromUnitVectors(up, s.worldNormal);
    frame.inverseRunner.copy(runner.current.quaternion).invert();
    frame.cameraFront
      .set(0, 0, 1)
      .applyQuaternion(camera.quaternion)
      .applyQuaternion(frame.inverseRunner);
    m.cameraHeading = Math.atan2(frame.cameraFront.x, frame.cameraFront.z);
    if (s.velocity.lengthSq() > 1e-3) {
      frame.localVelocity.copy(s.worldVelocity).applyQuaternion(frame.inverseRunner);
      m.heading = Math.atan2(-frame.localVelocity.z, frame.localVelocity.x);
    }
  }, -1);

  return (
    <group position={[0, centerY, 0]}>
      <group ref={planet} scale={2.25}>
        {asset && <primitive object={asset.scene} dispose={null} />}
      </group>
      <group ref={runner} visible={!!asset && truckReady}>
        <Truck motion={motion} paused={!auto} reduced={reduced} onReady={setTruckReady} />
      </group>
    </group>
  );
}

export default function PlanetScene(props: PlanetSceneProps) {
  const lowPower = renderQuality === "low";
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    if (props.prototype) props.onReady?.(true);
  }, [props.prototype, props.onReady]);

  if (props.prototype) return <PrototypeScene {...props} />;

  if (contextLost) {
    return (
      <div className="scene-fallback">
        <p>3D display paused — graphics context was interrupted.</p>
        <button onClick={() => setContextLost(false)}>Restore 3D view</button>
      </div>
    );
  }

  return (
    <Canvas
      orthographic
      shadows={!isSoftwareGl}
      camera={{ position: [0, 0, 9], zoom: 150, near: 0.1, far: 30 }}
      dpr={isSoftwareGl ? 1 : lowPower ? [1, 1.25] : [1, 2]}
      frameloop={props.active ? "always" : "never"}
      gl={{
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: lowPower ? "low-power" : "high-performance",
      }}
      onCreated={({ gl }) => {
        gl.outputColorSpace = SRGBColorSpace;
        gl.toneMapping = ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        const canvas = gl.domElement;
        canvas.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          setContextLost(true);
        });
        canvas.addEventListener("webglcontextrestored", () => {
          setContextLost(false);
        });
      }}
    >
      <StudioEnvironment />
      <ResponsiveCamera />
      <AdaptiveResolution active={props.active} />
      <ambientLight intensity={0.72} />
      <hemisphereLight args={["#f8fcf3", "#7aa689", 1.35]} />
      <directionalLight
        position={[-3, 5, 5]}
        intensity={2.35}
        color="#fffbf0"
        castShadow={!isSoftwareGl}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        shadow-camera-left={-3.5}
        shadow-camera-right={3.5}
        shadow-camera-top={3.5}
        shadow-camera-bottom={-3.5}
        shadow-camera-near={0.5}
        shadow-camera-far={16}
      />
      <directionalLight position={[3, 2, -2]} intensity={1.55} color="#d6f0dc" />
      <World {...props} />
    </Canvas>
  );
}
