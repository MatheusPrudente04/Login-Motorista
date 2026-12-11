import { useContext, useEffect, useState } from "react";
import {
  BufferAttribute,
  Color,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  SkinnedMesh,
  SphereGeometry,
  Texture,
  Vector3,
} from "three";
import { AssetBaseContext, surface } from "./assets";

export interface SurfaceData {
  width: number;
  height: number;
  radii: number[];
}

export interface PlanetAsset {
  scene: Object3D;
  surface: SurfaceData;
}

export function disposeScene(scene: Object3D): void {
  const textures = new Set<Texture>();
  const materials = new Set<MeshStandardMaterial>();
  const geometries = new Set<Mesh["geometry"]>();
  const skeletons = new Set<SkinnedMesh["skeleton"]>();

  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    geometries.add(node.geometry);
    if (node instanceof SkinnedMesh) skeletons.add(node.skeleton);
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value instanceof Texture) textures.add(value);
      }
    }
  });

  geometries.forEach((geometry) => geometry.dispose());
  skeletons.forEach((skeleton) => skeleton.dispose());
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => {
    texture.dispose();
    if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap) {
      texture.image.close();
    }
  });
}

export function surfaceRadius(surfaceData: SurfaceData, x: number, y: number, z: number): number {
  const u = ((((Math.atan2(x, z) / (2 * Math.PI)) % 1) + 1) % 1) * surfaceData.width;
  const v = (Math.acos(Math.max(-1, Math.min(1, y))) / Math.PI) * (surfaceData.height - 1);
  const x0 = Math.floor(u);
  const x1 = (x0 + 1) % surfaceData.width;
  const y0 = Math.floor(v);
  const y1 = Math.min(y0 + 1, surfaceData.height - 1);
  const tx = u - x0;
  const ty = v - y0;
  const a =
    surfaceData.radii[y0 * surfaceData.width + x0] * (1 - tx) +
    surfaceData.radii[y0 * surfaceData.width + x1] * tx;
  const b =
    surfaceData.radii[y1 * surfaceData.width + x0] * (1 - tx) +
    surfaceData.radii[y1 * surfaceData.width + x1] * tx;
  return a * (1 - ty) + b * ty;
}

/**
 * Smooths out sudden building/cloud spikes from the raw planet heightmap so the 3D truck
 * glides smoothly across gentle rolling hills with zero hops or vertical jitter.
 */
function smoothSurfaceData(raw: SurfaceData): SurfaceData {
  const { width, height, radii } = raw;
  // 1. Clamp out sharp cloud/roof spikes above 0.99 and deep trenches below 0.94
  let current = radii.map((r) => Math.max(0.945, Math.min(0.988, r)));

  // 2. Multi-pass wrap-around spatial smoothing (6 passes) for silky-smooth curvature
  for (let pass = 0; pass < 6; pass++) {
    const next = new Array<number>(current.length);
    for (let y = 0; y < height; y++) {
      const yPrev = Math.max(0, y - 1);
      const yNext = Math.min(height - 1, y + 1);
      for (let x = 0; x < width; x++) {
        const xPrev = (x - 1 + width) % width;
        const xNext = (x + 1) % width;
        const c = current[y * width + x] * 4;
        const n =
          current[yPrev * width + x] +
          current[yNext * width + x] +
          current[y * width + xPrev] +
          current[y * width + xNext];
        const d =
          (current[yPrev * width + xPrev] +
            current[yPrev * width + xNext] +
            current[yNext * width + xPrev] +
            current[yNext * width + xNext]) *
          0.5;
        next[y * width + x] = (c + n + d) / 10;
      }
    }
    current = next;
  }

  // 3. Compress vertical relief into a gentle, smooth road-friendly range [0.968, 0.986]
  const base = 0.968;
  const compressed = current.map((r) => {
    const t = Math.max(0, Math.min(1, (r - 0.945) / 0.043));
    return base + t * 0.018;
  });

  return { width, height, radii: compressed };
}

function buildBrandedPlanet(surfaceData: SurfaceData): Group {
  const group = new Group();
  const geo = new SphereGeometry(1, 112, 56);
  const pos = geo.attributes.position as BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const dir = new Vector3();

  // Color palette aligned with the green logistics app branding
  const cOcean = new Color("#8ab8a6");
  const cShallow = new Color("#a8cfbb");
  const cShore = new Color("#e7dfc5");
  const cMeadow = new Color("#7ec377");
  const cForest = new Color("#4ea456");
  const cHighland = new Color("#3c8b47");
  const tmp = new Color();

  const treeSpots: Vector3[] = [];
  const depotSpots: Vector3[] = [];

  for (let i = 0; i < pos.count; i++) {
    dir.fromBufferAttribute(pos, i).normalize();
    const r = surfaceRadius(surfaceData, dir.x, dir.y, dir.z);
    pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);

    const t = (r - 0.968) / 0.018; // normalized 0..1 elevation
    if (t < 0.22) {
      tmp.copy(cOcean).lerp(cShallow, t / 0.22);
    } else if (t < 0.32) {
      tmp.copy(cShallow).lerp(cShore, (t - 0.22) / 0.1);
    } else if (t < 0.45) {
      tmp.copy(cShore).lerp(cMeadow, (t - 0.32) / 0.13);
    } else if (t < 0.78) {
      tmp.copy(cMeadow).lerp(cForest, (t - 0.45) / 0.33);
      if (i % 67 === 0 && t > 0.54 && treeSpots.length < 38) {
        treeSpots.push(dir.clone().multiplyScalar(r));
      }
      if (i % 241 === 0 && t > 0.48 && t < 0.65 && depotSpots.length < 8) {
        depotSpots.push(dir.clone().multiplyScalar(r));
      }
    } else {
      tmp.copy(cForest).lerp(cHighland, Math.min(1, (t - 0.78) / 0.22));
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute("color", new BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const terrainMat = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.02,
  });
  const terrain = new Mesh(geo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Subtle low-profile foliage clusters on continental interiors
  if (treeSpots.length > 0) {
    const foliageGeo = new SphereGeometry(0.022, 10, 8);
    const foliageMat = new MeshStandardMaterial({
      color: "#3f8e48",
      roughness: 0.88,
      metalness: 0,
    });
    const trees = new InstancedMesh(foliageGeo, foliageMat, treeSpots.length);
    const dummy = new Object3D();
    const up = new Vector3(0, 1, 0);
    treeSpots.forEach((spot, idx) => {
      const n = spot.clone().normalize();
      dummy.position.copy(spot).addScaledVector(n, 0.011);
      dummy.quaternion.setFromUnitVectors(up, n);
      dummy.scale.set(1, 0.85, 1).multiplyScalar(0.72 + ((idx * 13) % 8) * 0.04);
      dummy.updateMatrix();
      trees.setMatrixAt(idx, dummy.matrix);
    });
    trees.instanceMatrix.needsUpdate = true;
    trees.computeBoundingSphere();
    group.add(trees);
  }

  // Tiny warm kraft-cardboard / cream logistics parcel hubs scattered on continents
  if (depotSpots.length > 0) {
    const hubGeo = new SphereGeometry(0.018, 6, 4);
    const hubMat = new MeshStandardMaterial({
      color: "#d4ab74",
      roughness: 0.75,
      metalness: 0.05,
    });
    const hubs = new InstancedMesh(hubGeo, hubMat, depotSpots.length);
    const dummy = new Object3D();
    const up = new Vector3(0, 1, 0);
    depotSpots.forEach((spot, idx) => {
      const n = spot.clone().normalize();
      dummy.position.copy(spot).addScaledVector(n, 0.008);
      dummy.quaternion.setFromUnitVectors(up, n);
      dummy.scale.set(1.1, 0.55, 0.9);
      dummy.updateMatrix();
      hubs.setMatrixAt(idx, dummy.matrix);
    });
    hubs.instanceMatrix.needsUpdate = true;
    hubs.computeBoundingSphere();
    group.add(hubs);
  }

  // Ultra-soft, flattened orbital cloud wisps (gentle and non-undulating)
  const cloudGeo = new SphereGeometry(0.052, 12, 8);
  const cloudMat = new MeshStandardMaterial({
    color: "#f8fbf3",
    roughness: 0.95,
    metalness: 0,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const cloudCount = 12;
  const clouds = new InstancedMesh(cloudGeo, cloudMat, cloudCount);
  const dummy = new Object3D();
  const up = new Vector3(0, 1, 0);
  for (let i = 0; i < cloudCount; i++) {
    const phi = (i / cloudCount) * Math.PI * 2;
    const lat = Math.sin(i * 1.9) * 0.65;
    const n = new Vector3(
      Math.cos(phi) * Math.cos(lat),
      Math.sin(lat),
      Math.sin(phi) * Math.cos(lat),
    ).normalize();
    dummy.position.copy(n).multiplyScalar(1.065);
    dummy.quaternion.setFromUnitVectors(up, n);
    dummy.scale.set(1.6, 0.24, 0.95);
    dummy.updateMatrix();
    clouds.setMatrixAt(i, dummy.matrix);
  }
  clouds.instanceMatrix.needsUpdate = true;
  clouds.computeBoundingSphere();
  group.add(clouds);

  return group;
}

export function usePlanetAsset(onReady?: (ready: boolean) => void): PlanetAsset | null {
  const base = useContext(AssetBaseContext);
  const [asset, setAsset] = useState<PlanetAsset | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    let disposed = false;
    let scene: Object3D | undefined;

    onReady?.(false);

    fetch(surface, { signal: abort.signal })
      .then((res) => res.json() as Promise<SurfaceData>)
      .then((rawSurface) => {
        if (disposed) return;
        const smoothed = smoothSurfaceData(rawSurface);
        const planetGroup = buildBrandedPlanet(smoothed);
        scene = planetGroup;
        setAsset({ scene: planetGroup, surface: smoothed });
        onReady?.(true);
      })
      .catch(() => {
        // Fallback minimal smooth sphere if inline fetch fails
        if (disposed) return;
        const fallbackSurface: SurfaceData = {
          width: 32,
          height: 16,
          radii: new Array(32 * 16).fill(0.975),
        };
        const planetGroup = buildBrandedPlanet(fallbackSurface);
        scene = planetGroup;
        setAsset({ scene: planetGroup, surface: fallbackSurface });
        onReady?.(true);
      });

    return () => {
      disposed = true;
      abort.abort();
      if (scene) disposeScene(scene);
    };
  }, [onReady, base]);

  return asset;
}
