import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  Shape,
  SRGBColorSpace,
  Texture,
  Vector2,
} from "three";

export interface TruckRig {
  root: Group;
  tractor: Group;
  cabPivot: Group;
  trailerPivot: Group;
  frontLeftKnuckle: Group;
  frontRightKnuckle: Group;
  wheels: Group[];
  headlightMat: MeshStandardMaterial;
  amberMarkerMat: MeshStandardMaterial;
  tailLightMat: MeshStandardMaterial;
  dispose: () => void;
}

function createGrilleTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#2b3038";
  ctx.fillRect(0, 0, 256, 192);

  // Fine mesh dots
  ctx.fillStyle = "#191c22";
  for (let y = 6; y < 192; y += 8) {
    for (let x = (y % 16 === 6 ? 4 : 0); x < 256; x += 8) {
      ctx.fillRect(x, y, 4, 4);
    }
  }
  // Horizontal metallic slats
  ctx.fillStyle = "#48505e";
  for (let y = 24; y < 176; y += 28) {
    ctx.fillRect(8, y, 240, 6);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createTrailerSideTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#eff4ea");
  grad.addColorStop(0.08, "#fafcf7");
  grad.addColorStop(0.76, "#f5f8f0");
  grad.addColorStop(0.77, "#48a854");
  grad.addColorStop(0.92, "#3b9246");
  grad.addColorStop(1, "#2f7838");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle vertical curtain-sider ribs and bottom tension buckles
  ctx.fillStyle = "rgba(45, 88, 52, 0.12)";
  for (let x = 32; x < 512; x += 64) {
    ctx.fillRect(x, 14, 2, 228);
    ctx.fillStyle = "rgba(28, 45, 32, 0.45)";
    ctx.fillRect(x - 2, 232, 6, 10);
    ctx.fillStyle = "rgba(45, 88, 52, 0.12)";
  }

  // Subtle kraft-tan cargo badge accent on trailer side
  ctx.fillStyle = "#c99a63";
  ctx.fillRect(36, 98, 64, 40);
  ctx.fillStyle = "#e6c396";
  ctx.fillRect(42, 104, 52, 12);
  ctx.fillStyle = "#2f7838";
  ctx.fillRect(114, 108, 128, 8);
  ctx.fillStyle = "rgba(47, 120, 56, 0.45)";
  ctx.fillRect(114, 124, 86, 5);

  // Subtle horizontal perimeter seam
  ctx.fillStyle = "rgba(72, 120, 82, 0.22)";
  ctx.fillRect(0, 16, 512, 2);
  ctx.fillRect(0, 194, 512, 2);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createRearDoorTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#dce2eb";
  ctx.fillRect(0, 0, 256, 256);

  // Door frame recess
  ctx.strokeStyle = "#9aa5b8";
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 236);

  // Center seam
  ctx.fillStyle = "#7a8599";
  ctx.fillRect(126, 12, 4, 232);

  // Vertical locking bars & central ribbed ladder detail (matching Image 3)
  ctx.fillStyle = "#b8c2d1";
  ctx.fillRect(104, 16, 6, 224);
  ctx.fillRect(146, 16, 6, 224);
  ctx.fillStyle = "#7f8b9e";
  for (let y = 26; y < 232; y += 16) {
    ctx.fillRect(104, y, 48, 4);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createTireTreadTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#20242b";
  ctx.fillRect(0, 0, 256, 64);

  ctx.fillStyle = "#12151a";
  for (let x = 0; x < 256; x += 16) {
    ctx.fillRect(x, 0, 6, 64);
  }
  ctx.fillRect(0, 18, 256, 4);
  ctx.fillRect(0, 42, 256, 4);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildTruckModel(): TruckRig {
  const geometries: Array<{ dispose: () => void }> = [];
  const materials: Array<{ dispose: () => void }> = [];
  const textures: Texture[] = [];

  const trackGeo = <T extends { dispose: () => void }>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends { dispose: () => void }>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const grilleTex = trackTex(createGrilleTexture());
  const trailerSideTex = trackTex(createTrailerSideTexture());
  const rearDoorTex = trackTex(createRearDoorTexture());
  const tireTreadTex = trackTex(createTireTreadTexture());

  // Calibrated PBR materials with >= 0.25 roughness separation between adjacent parts
  const cabPaint = trackMat(
    new MeshPhysicalMaterial({
      color: "#48a854",
      roughness: 0.28,
      metalness: 0.14,
      clearcoat: 0.82,
      clearcoatRoughness: 0.16,
    }),
  );
  const cabTrimWhite = trackMat(
    new MeshStandardMaterial({
      color: "#3d9448",
      roughness: 0.44,
      metalness: 0.1,
    }),
  );
  const trailerRoofMat = trackMat(
    new MeshStandardMaterial({
      color: "#f4f7ef",
      roughness: 0.52,
      metalness: 0.05,
    }),
  );
  const trailerWallMat = trackMat(
    new MeshStandardMaterial({
      color: "#ffffff",
      map: trailerSideTex,
      roughness: 0.56,
      metalness: 0.04,
    }),
  );
  const trailerRearMat = trackMat(
    new MeshStandardMaterial({
      color: "#eef2f8",
      map: rearDoorTex,
      roughness: 0.48,
      metalness: 0.12,
    }),
  );
  const aluminumTrim = trackMat(
    new MeshStandardMaterial({
      color: "#cdd5e2",
      roughness: 0.26,
      metalness: 0.84,
    }),
  );
  const chassisDark = trackMat(
    new MeshStandardMaterial({
      color: "#1b1f27",
      roughness: 0.72,
      metalness: 0.36,
    }),
  );
  const matteBlack = trackMat(
    new MeshStandardMaterial({
      color: "#15181e",
      roughness: 0.84,
      metalness: 0.08,
    }),
  );
  const grilleMat = trackMat(
    new MeshStandardMaterial({
      color: "#ffffff",
      map: grilleTex,
      roughness: 0.62,
      metalness: 0.38,
    }),
  );
  const tireRubber = trackMat(
    new MeshStandardMaterial({
      color: "#1e2229",
      bumpMap: tireTreadTex,
      bumpScale: 0.002,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const rimMetal = trackMat(
    new MeshStandardMaterial({
      color: "#d4dce8",
      roughness: 0.22,
      metalness: 0.88,
    }),
  );
  const hubDark = trackMat(
    new MeshStandardMaterial({
      color: "#232833",
      roughness: 0.55,
      metalness: 0.45,
    }),
  );
  const windshieldGlass = trackMat(
    new MeshPhysicalMaterial({
      color: "#121824",
      roughness: 0.06,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
  );
  const headlightMat = trackMat(
    new MeshStandardMaterial({
      color: "#eff6ff",
      emissive: new Color("#dbeafe"),
      emissiveIntensity: 0.9,
      roughness: 0.12,
      metalness: 0.1,
    }),
  );
  const amberMarkerMat = trackMat(
    new MeshStandardMaterial({
      color: "#f59e0b",
      emissive: new Color("#f59e0b"),
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.1,
    }),
  );
  const tailLightMat = trackMat(
    new MeshStandardMaterial({
      color: "#dc2626",
      emissive: new Color("#ef4444"),
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  // Shared wheel geometries (radius 0.036 -> bottom at y = 0 when axle at y = 0.036)
  const wheelRadius = 0.036;
  const wheelY = wheelRadius;

  // Lathe tire profile so the tread shoulder is curved like real truck tires
  const makeTireGeo = (width: number) => {
    const hw = width * 0.5;
    const pts = [
      new Vector2(0.021, -hw),
      new Vector2(0.031, -hw),
      new Vector2(wheelRadius, -hw * 0.78),
      new Vector2(wheelRadius, hw * 0.78),
      new Vector2(0.031, hw),
      new Vector2(0.021, hw),
      new Vector2(0.021, -hw),
    ];
    const geo = new LatheGeometry(pts, 28);
    geo.rotateZ(Math.PI / 2); // Align rotational axis with X
    return trackGeo(geo);
  };

  const steerTireGeo = makeTireGeo(0.024);
  const driveTireGeo = makeTireGeo(0.033);
  const rimOuterGeo = trackGeo(new CylinderGeometry(0.0215, 0.0215, 0.018, 20));
  rimOuterGeo.rotateZ(Math.PI / 2);
  const lugRingGeo = trackGeo(new CylinderGeometry(0.014, 0.014, 0.021, 16));
  lugRingGeo.rotateZ(Math.PI / 2);
  const hubCapGeo = trackGeo(new CylinderGeometry(0.0085, 0.0095, 0.025, 14));
  hubCapGeo.rotateZ(Math.PI / 2);

  const wheels: Group[] = [];

  const createWheel = (isDual: boolean, sideSign: number): Group => {
    const wg = new Group();
    const tireMesh = new Mesh(isDual ? driveTireGeo : steerTireGeo, tireRubber);
    tireMesh.castShadow = true;
    tireMesh.receiveShadow = true;
    wg.add(tireMesh);

    const rim = new Mesh(rimOuterGeo, rimMetal);
    rim.position.x = sideSign * (isDual ? 0.006 : 0.002);
    wg.add(rim);

    const lugRing = new Mesh(lugRingGeo, hubDark);
    lugRing.position.x = sideSign * (isDual ? 0.0065 : 0.0025);
    wg.add(lugRing);

    const hub = new Mesh(hubCapGeo, rimMetal);
    hub.position.x = sideSign * (isDual ? 0.0075 : 0.003);
    wg.add(hub);

    wheels.push(wg);
    return wg;
  };

  const root = new Group();
  const tractor = new Group();
  root.add(tractor);

  // =========================================================================
  // 1. TRACTOR CHASSIS, DRIVETRAIN & AXLES (Matches Image 2, 4, 5)
  // =========================================================================
  const railGeo = trackGeo(new BoxGeometry(0.012, 0.018, 0.35));
  for (const sx of [-1, 1]) {
    const rail = new Mesh(railGeo, chassisDark);
    rail.position.set(sx * 0.032, 0.044, 0.235);
    rail.castShadow = true;
    tractor.add(rail);
  }

  // Front axle beam & rear differential housings (Image 5)
  const axleBeamGeo = trackGeo(new CylinderGeometry(0.0065, 0.0065, 0.132, 10));
  axleBeamGeo.rotateZ(Math.PI / 2);
  const frontBeam = new Mesh(axleBeamGeo, chassisDark);
  frontBeam.position.set(0, wheelY, 0.345);
  tractor.add(frontBeam);

  const diffGeo = trackGeo(new CylinderGeometry(0.014, 0.014, 0.032, 12));
  diffGeo.rotateX(Math.PI / 2);
  for (const dz of [0.185, 0.105]) {
    const beam = new Mesh(axleBeamGeo, chassisDark);
    beam.position.set(0, wheelY, dz);
    tractor.add(beam);

    const diff = new Mesh(diffGeo, chassisDark);
    diff.position.set(0, wheelY, dz);
    tractor.add(diff);
  }

  // Central driveshaft running to rear tandem diffs
  const driveshaftGeo = trackGeo(new CylinderGeometry(0.0045, 0.0045, 0.22, 8));
  driveshaftGeo.rotateX(Math.PI / 2);
  const driveshaft = new Mesh(driveshaftGeo, chassisDark);
  driveshaft.position.set(0, 0.039, 0.215);
  tractor.add(driveshaft);

  // Fuel tank (left) & battery/exhaust box (right) between front and drive axles
  const tankGeo = trackGeo(new BoxGeometry(0.034, 0.034, 0.072));
  const leftTank = new Mesh(tankGeo, matteBlack);
  leftTank.position.set(0.056, 0.044, 0.262);
  leftTank.castShadow = true;
  tractor.add(leftTank);

  const rightTank = new Mesh(tankGeo, matteBlack);
  rightTank.position.set(-0.056, 0.044, 0.262);
  rightTank.castShadow = true;
  tractor.add(rightTank);

  // Rear tandem mudguards (curved dark fenders over drive axles)
  const fenderTopGeo = trackGeo(new BoxGeometry(0.042, 0.008, 0.16));
  for (const sx of [-1, 1]) {
    const fender = new Mesh(fenderTopGeo, matteBlack);
    fender.position.set(sx * 0.068, 0.078, 0.145);
    tractor.add(fender);
  }

  // Fifth-wheel hitch plate at kingpin (0, 0.062, 0.145)
  const fifthWheelGeo = trackGeo(new CylinderGeometry(0.034, 0.036, 0.01, 20));
  const fifthWheel = new Mesh(fifthWheelGeo, chassisDark);
  fifthWheel.position.set(0, 0.062, 0.145);
  tractor.add(fifthWheel);

  // Front steerable knuckles & wheels (z = +0.345)
  const frontLeftKnuckle = new Group();
  frontLeftKnuckle.position.set(0.071, wheelY, 0.345);
  frontLeftKnuckle.add(createWheel(false, 1));
  tractor.add(frontLeftKnuckle);

  const frontRightKnuckle = new Group();
  frontRightKnuckle.position.set(-0.071, wheelY, 0.345);
  frontRightKnuckle.add(createWheel(false, -1));
  tractor.add(frontRightKnuckle);

  // Tractor twin drive axles (z = +0.185, z = +0.105)
  for (const dz of [0.185, 0.105]) {
    for (const sx of [-1, 1]) {
      const w = createWheel(true, sx);
      w.position.set(sx * 0.068, wheelY, dz);
      tractor.add(w);
    }
  }

  // =========================================================================
  // 2. CAB-OVER BODY (Matches Image 1, 2, 4)
  // =========================================================================
  const cabPivot = new Group();
  cabPivot.position.set(0, 0.052, 0.325);
  tractor.add(cabPivot);

  // Extruded cab side silhouette (extruded along X, centered)
  // Profile in (Z, Y) relative to cabPivot: front at +0.095, back at -0.095
  const cabShape = new Shape();
  cabShape.moveTo(-0.095, 0.005);
  cabShape.lineTo(0.088, 0.005);
  cabShape.lineTo(0.095, 0.075);
  cabShape.lineTo(0.08, 0.155); // Sloped windshield rake
  cabShape.lineTo(0.065, 0.195); // Aero roof curve
  cabShape.lineTo(0.02, 0.224); // High-roof spoiler top
  cabShape.lineTo(-0.092, 0.228); // Back of aero fairing
  cabShape.lineTo(-0.095, 0.005);

  const cabGeo = trackGeo(
    new ExtrudeGeometry(cabShape, {
      depth: 0.156,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 3,
      steps: 1,
    }),
  );
  // ExtrudeGeometry extrudes along +Z from shape (X,Y). Rotate Y by -PI/2 so shape X->+Z and extrude Z->-X!
  cabGeo.rotateY(-Math.PI / 2);
  cabGeo.translate(0.078, 0, 0);
  cabGeo.computeVertexNormals();

  const cabMesh = new Mesh(cabGeo, cabPaint);
  cabMesh.castShadow = true;
  cabMesh.receiveShadow = true;
  cabPivot.add(cabMesh);

  // Lower front bumper skirt (with wheel arch flair & license recess)
  const bumperGeo = trackGeo(new BoxGeometry(0.172, 0.042, 0.044));
  const bumper = new Mesh(bumperGeo, cabTrimWhite);
  bumper.position.set(0, 0.006, 0.082);
  bumper.castShadow = true;
  cabPivot.add(bumper);

  // License plate & lower bumper intake
  const lowerIntakeGeo = trackGeo(new BoxGeometry(0.088, 0.012, 0.006));
  const lowerIntake = new Mesh(lowerIntakeGeo, matteBlack);
  lowerIntake.position.set(0, -0.005, 0.104);
  cabPivot.add(lowerIntake);

  const plateGeo = trackGeo(new BoxGeometry(0.042, 0.011, 0.005));
  const plate = new Mesh(plateGeo, cabPaint);
  plate.position.set(0, 0.012, 0.104);
  cabPivot.add(plate);

  // Trapezoidal front grille (Image 1)
  const grilleShape = new Shape();
  grilleShape.moveTo(-0.056, 0.045);
  grilleShape.lineTo(0.056, 0.045);
  grilleShape.lineTo(0.044, 0.0);
  grilleShape.lineTo(-0.044, 0.0);
  grilleShape.closePath();

  const grilleSurroundGeo = trackGeo(
    new ExtrudeGeometry(grilleShape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2,
    }),
  );
  const grilleSurround = new Mesh(grilleSurroundGeo, matteBlack);
  grilleSurround.position.set(0, 0.036, 0.095);
  cabPivot.add(grilleSurround);

  const grilleInnerGeo = trackGeo(new BoxGeometry(0.09, 0.036, 0.006));
  const grilleInner = new Mesh(grilleInnerGeo, grilleMat);
  grilleInner.position.set(0, 0.058, 0.1);
  cabPivot.add(grilleInner);

  // Recessed Headlights + Fog Lamps + Amber Side Markers
  const headlightHousingGeo = trackGeo(new BoxGeometry(0.028, 0.016, 0.008));
  const headlightLensGeo = trackGeo(new BoxGeometry(0.022, 0.011, 0.006));
  const markerGeo = trackGeo(new BoxGeometry(0.006, 0.008, 0.01));

  for (const sx of [-1, 1]) {
    const housing = new Mesh(headlightHousingGeo, matteBlack);
    housing.position.set(sx * 0.062, 0.014, 0.102);
    cabPivot.add(housing);

    const lens = new Mesh(headlightLensGeo, headlightMat);
    lens.position.set(sx * 0.062, 0.014, 0.104);
    cabPivot.add(lens);

    const marker = new Mesh(markerGeo, amberMarkerMat);
    marker.position.set(sx * 0.086, 0.022, 0.092);
    cabPivot.add(marker);
  }

  // Dark tinted wrap-around windshield
  const windshieldGeo = trackGeo(new BoxGeometry(0.146, 0.064, 0.008));
  const windshield = new Mesh(windshieldGeo, windshieldGlass);
  windshield.position.set(0, 0.125, 0.088);
  windshield.rotation.x = -0.18;
  cabPivot.add(windshield);

  // Sun visor brow above windshield (Image 1)
  const visorGeo = trackGeo(new BoxGeometry(0.16, 0.016, 0.024));
  const visor = new Mesh(visorGeo, matteBlack);
  visor.position.set(0, 0.16, 0.09);
  visor.rotation.x = 0.25;
  cabPivot.add(visor);

  // Windshield wipers (2 blades)
  const wiperGeo = trackGeo(new BoxGeometry(0.052, 0.003, 0.004));
  for (const sx of [-0.032, 0.032]) {
    const wiper = new Mesh(wiperGeo, matteBlack);
    wiper.position.set(sx, 0.096, 0.096);
    wiper.rotation.z = 0.16;
    cabPivot.add(wiper);
  }

  // Side cab windows & door handles (Image 2 & 4)
  const sideWinGeo = trackGeo(new BoxGeometry(0.008, 0.044, 0.064));
  const handleGeo = trackGeo(new BoxGeometry(0.006, 0.006, 0.018));
  for (const sx of [-1, 1]) {
    const sideWin = new Mesh(sideWinGeo, windshieldGlass);
    sideWin.position.set(sx * 0.084, 0.132, 0.032);
    cabPivot.add(sideWin);

    const handle = new Mesh(handleGeo, matteBlack);
    handle.position.set(sx * 0.086, 0.075, -0.01);
    cabPivot.add(handle);
  }

  // Left & Right side-view mirrors on twin arms (Image 1)
  const mirrorArmGeo = trackGeo(new CylinderGeometry(0.0025, 0.0025, 0.024, 6));
  mirrorArmGeo.rotateZ(Math.PI / 2);
  const mirrorHousingGeo = trackGeo(new BoxGeometry(0.012, 0.042, 0.018));
  for (const sx of [-1, 1]) {
    const armTop = new Mesh(mirrorArmGeo, matteBlack);
    armTop.position.set(sx * 0.094, 0.145, 0.068);
    cabPivot.add(armTop);

    const armBot = new Mesh(mirrorArmGeo, matteBlack);
    armBot.position.set(sx * 0.094, 0.112, 0.068);
    cabPivot.add(armBot);

    const mirror = new Mesh(mirrorHousingGeo, matteBlack);
    mirror.position.set(sx * 0.104, 0.128, 0.068);
    mirror.castShadow = true;
    cabPivot.add(mirror);
  }

  // Roof amber clearance lights
  const roofLightGeo = trackGeo(new BoxGeometry(0.009, 0.005, 0.008));
  for (const sx of [-0.056, 0.056]) {
    const rl = new Mesh(roofLightGeo, amberMarkerMat);
    rl.position.set(sx, 0.214, 0.045);
    cabPivot.add(rl);
  }

  // =========================================================================
  // 3. ARTICULATED SEMI-TRAILER (Pivoted at Kingpin z = +0.145)
  // =========================================================================
  const trailerPivot = new Group();
  trailerPivot.position.set(0, 0, 0.145);
  root.add(trailerPivot);

  // Note: inside trailerPivot, z=0 corresponds to world z=+0.145!
  // So trailer spans from z = +0.045 (front bulkhead) to z = -0.615 (rear doors), total length = 0.66!
  const trailerFrameGeo = trackGeo(new BoxGeometry(0.01, 0.014, 0.64));
  for (const sx of [-1, 1]) {
    const tRail = new Mesh(trailerFrameGeo, chassisDark);
    tRail.position.set(sx * 0.036, 0.058, -0.285);
    tRail.castShadow = true;
    trailerPivot.add(tRail);
  }

  // Landing gear legs behind kingpin (Image 2 & 5)
  const legGeo = trackGeo(new BoxGeometry(0.009, 0.042, 0.012));
  const footGeo = trackGeo(new BoxGeometry(0.016, 0.004, 0.018));
  for (const sx of [-1, 1]) {
    const leg = new Mesh(legGeo, chassisDark);
    leg.position.set(sx * 0.046, 0.04, -0.14);
    trailerPivot.add(leg);

    const foot = new Mesh(footGeo, matteBlack);
    foot.position.set(sx * 0.046, 0.02, -0.14);
    trailerPivot.add(foot);
  }

  // Side underrun protection bars (dual silver rails, Image 2 & 4)
  const sideGuardGeo = trackGeo(new BoxGeometry(0.004, 0.007, 0.21));
  const guardPostGeo = trackGeo(new BoxGeometry(0.006, 0.032, 0.008));
  for (const sx of [-1, 1]) {
    for (const py of [0.038, 0.052]) {
      const bar = new Mesh(sideGuardGeo, aluminumTrim);
      bar.position.set(sx * 0.076, py, -0.245);
      trailerPivot.add(bar);
    }
    for (const pz of [-0.18, -0.31]) {
      const post = new Mesh(guardPostGeo, chassisDark);
      post.position.set(sx * 0.072, 0.05, pz);
      trailerPivot.add(post);
    }
  }

  // Under-body black storage box
  const underBoxGeo = trackGeo(new BoxGeometry(0.044, 0.03, 0.062));
  const underBox = new Mesh(underBoxGeo, matteBlack);
  underBox.position.set(-0.044, 0.046, -0.215);
  trailerPivot.add(underBox);

  // Tri-axle trailer bogie (local z = -0.40, -0.48, -0.56 -> world z = -0.255, -0.335, -0.415)
  for (const tz of [-0.4, -0.48, -0.56]) {
    const tBeam = new Mesh(axleBeamGeo, chassisDark);
    tBeam.position.set(0, wheelY, tz);
    trailerPivot.add(tBeam);

    const tHub = new Mesh(diffGeo, chassisDark);
    tHub.position.set(0, wheelY, tz);
    trailerPivot.add(tHub);

    for (const sx of [-1, 1]) {
      const tw = createWheel(true, sx);
      tw.position.set(sx * 0.068, wheelY, tz);
      trailerPivot.add(tw);
    }
  }

  // Rear rubber mudflaps behind rear trailer wheels
  const mudflapGeo = trackGeo(new BoxGeometry(0.036, 0.038, 0.005));
  for (const sx of [-1, 1]) {
    const flap = new Mesh(mudflapGeo, matteBlack);
    flap.position.set(sx * 0.068, 0.036, -0.605);
    trailerPivot.add(flap);
  }

  // Main Cargo Box / Curtain-Sider Body (Image 1, 2, 3, 4)
  // Spans local z: +0.045 to -0.615 (length 0.66), width 0.172, height 0.194 (from y=0.082 to y=0.276)
  const cargoGeo = trackGeo(new BoxGeometry(0.168, 0.19, 0.654));
  const cargoMaterials = [
    trailerWallMat, // +X
    trailerWallMat, // -X
    trailerRoofMat, // +Y roof
    chassisDark, // -Y floor
    trailerRoofMat, // +Z front bulkhead
    trailerRearMat, // -Z rear doors
  ];
  const cargoBox = new Mesh(cargoGeo, cargoMaterials);
  cargoBox.position.set(0, 0.178, -0.285);
  cargoBox.castShadow = true;
  cargoBox.receiveShadow = true;
  trailerPivot.add(cargoBox);

  // Brushed aluminum perimeter corner rails (top, bottom, front, rear)
  const topSideRailGeo = trackGeo(new BoxGeometry(0.008, 0.014, 0.662));
  const botSideRailGeo = trackGeo(new BoxGeometry(0.008, 0.012, 0.662));
  const vertPostGeo = trackGeo(new BoxGeometry(0.01, 0.198, 0.01));
  const endTopRailGeo = trackGeo(new BoxGeometry(0.174, 0.014, 0.01));

  for (const sx of [-1, 1]) {
    const topRail = new Mesh(topSideRailGeo, aluminumTrim);
    topRail.position.set(sx * 0.084, 0.27, -0.285);
    trailerPivot.add(topRail);

    const botRail = new Mesh(botSideRailGeo, aluminumTrim);
    botRail.position.set(sx * 0.084, 0.084, -0.285);
    trailerPivot.add(botRail);

    for (const pz of [0.04, -0.61]) {
      const post = new Mesh(vertPostGeo, aluminumTrim);
      post.position.set(sx * 0.083, 0.178, pz);
      trailerPivot.add(post);
    }

    // 4 upper marker/latch clips along the roof edge (matching Image 1 & Image 2)
    const clipGeo = trackGeo(new BoxGeometry(0.008, 0.008, 0.018));
    for (const cz of [-0.04, -0.21, -0.38, -0.54]) {
      const clip = new Mesh(clipGeo, matteBlack);
      clip.position.set(sx * 0.085, 0.276, cz);
      trailerPivot.add(clip);
    }
  }

  for (const pz of [0.04, -0.61]) {
    const endTop = new Mesh(endTopRailGeo, aluminumTrim);
    endTop.position.set(0, 0.27, pz);
    trailerPivot.add(endTop);
  }

  // Rear bumper & tail light clusters (Image 3)
  const rearBumperGeo = trackGeo(new BoxGeometry(0.168, 0.016, 0.014));
  const rearBumper = new Mesh(rearBumperGeo, chassisDark);
  rearBumper.position.set(0, 0.068, -0.616);
  trailerPivot.add(rearBumper);

  const tailClusterGeo = trackGeo(new BoxGeometry(0.028, 0.01, 0.006));
  const rearTopMarkerGeo = trackGeo(new BoxGeometry(0.014, 0.005, 0.006));
  for (const sx of [-1, 1]) {
    const tail = new Mesh(tailClusterGeo, tailLightMat);
    tail.position.set(sx * 0.062, 0.072, -0.622);
    trailerPivot.add(tail);

    const topMarker = new Mesh(rearTopMarkerGeo, tailLightMat);
    topMarker.position.set(sx * 0.07, 0.27, -0.617);
    trailerPivot.add(topMarker);
  }

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    root,
    tractor,
    cabPivot,
    trailerPivot,
    frontLeftKnuckle,
    frontRightKnuckle,
    wheels,
    headlightMat,
    amberMarkerMat,
    tailLightMat,
    dispose,
  };
}
