import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, Droplets, AlertTriangle } from 'lucide-react';

export default function CisternStage3D({
  cistern,
  maxCap = 55,
  evaporation = 32,
  currentDay = 1,
  totalDays = 6,
  collapsed = false,
  latestSummary = null,
}) {
  const mountRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const isDrought = evaporation >= 44;
  const fillRatio = Math.max(0, Math.min(1, cistern / Math.max(1, maxCap)));
  const isCritical = !collapsed && fillRatio < 0.25;

  // Live state ref read by the 60fps animation loop without recreating WebGL context
  const liveRef = useRef({
    targetFill: fillRatio,
    currentFill: fillRatio,
    isDrought,
    collapsed,
    isCritical,
    rippleBoost: 0,
    prevCistern: cistern,
  });

  useEffect(() => {
    const prev = liveRef.current.prevCistern;
    if (Math.abs(cistern - prev) > 0.5) {
      liveRef.current.rippleBoost = Math.min(1.6, 0.7 + Math.abs(cistern - prev) / 25);
    }
    liveRef.current.prevCistern = cistern;
    liveRef.current.targetFill = fillRatio;
    liveRef.current.isDrought = isDrought;
    liveRef.current.collapsed = collapsed;
    liveRef.current.isCritical = isCritical;
  }, [cistern, fillRatio, isDrought, collapsed, isCritical]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 380;
    const height = container.clientHeight || 270;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 1.85, 6.2);
    camera.lookAt(0, 0.05, 0);

    // Warm architectural studio lighting
    const ambient = new THREE.AmbientLight(0xfffbf4, 1.35);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(4.5, 6.5, 5.5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xcce7e5, 0.7);
    fillLight.position.set(-4.5, 2.5, -2.0);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xfef3c7, 0.55);
    rimLight.position.set(0, 4.0, -5.0);
    scene.add(rimLight);

    // Root assembly for pointer tilt & drag orbit
    const rig = new THREE.Group();
    scene.add(rig);

    const TANK_RADIUS = 1.18;
    const TANK_HEIGHT = 2.55;
    const WATER_RADIUS = 1.11;
    const WATER_MAX_H = 2.38;
    const BASE_Y = -TANK_HEIGHT / 2;

    // Architectural stone base plinth
    const plinthGeo = new THREE.CylinderGeometry(TANK_RADIUS + 0.14, TANK_RADIUS + 0.18, 0.14, 48);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0xe2dcd0,
      roughness: 0.72,
      metalness: 0.08,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = BASE_Y - 0.08;
    rig.add(plinth);

    // Subtle soft ground shadow disc
    const shadowGeo = new THREE.CircleGeometry(TANK_RADIUS + 0.36, 48);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x18181b,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = BASE_Y - 0.155;
    rig.add(shadowDisc);

    // Top & bottom machined rim rings
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x9c958a,
      roughness: 0.35,
      metalness: 0.45,
    });
    const topRim = new THREE.Mesh(new THREE.TorusGeometry(TANK_RADIUS, 0.028, 16, 64), rimMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = BASE_Y + TANK_HEIGHT;
    rig.add(topRim);

    const bottomRim = new THREE.Mesh(new THREE.TorusGeometry(TANK_RADIUS + 0.02, 0.028, 16, 64), rimMat);
    bottomRim.rotation.x = Math.PI / 2;
    bottomRim.position.y = BASE_Y;
    rig.add(bottomRim);

    // Calibration tick rings (25%, 50%, 75%)
    const tickMat = new THREE.MeshBasicMaterial({
      color: 0x78716c,
      transparent: true,
      opacity: 0.24,
    });
    [0.25, 0.5, 0.75].forEach((frac) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(TANK_RADIUS + 0.008, 0.006, 8, 64), tickMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = BASE_Y + 0.06 + frac * WATER_MAX_H;
      rig.add(ring);
    });

    // Water volume cylinder (scaled cleanly from bottom)
    const waterGeo = new THREE.CylinderGeometry(WATER_RADIUS, WATER_RADIUS, 1, 48, 1, false);
    waterGeo.translate(0, 0.5, 0);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0f766e),
      roughness: 0.18,
      metalness: 0.02,
      transmission: 0.15,
      transparent: true,
      opacity: 0.84,
      clearcoat: 0.5,
      clearcoatRoughness: 0.15,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = BASE_Y + 0.04;
    rig.add(waterMesh);

    // Animated rippling water surface disc (subdivided ring grid)
    const surfaceGeo = new THREE.CircleGeometry(WATER_RADIUS, 44);
    surfaceGeo.rotateX(-Math.PI / 2);
    const posAttr = surfaceGeo.attributes.position;
    const baseSurfaceY = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      baseSurfaceY[i] = posAttr.getY(i);
    }
    const surfaceMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x14b8a6),
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
    rig.add(surfaceMesh);

    // Meniscus highlight ring around water edge
    const meniscusMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
    });
    const meniscusRing = new THREE.Mesh(new THREE.TorusGeometry(WATER_RADIUS - 0.01, 0.012, 10, 64), meniscusMat);
    meniscusRing.rotation.x = Math.PI / 2;
    rig.add(meniscusRing);

    // Translucent outer glass cylinder (rendered after water)
    const glassGeo = new THREE.CylinderGeometry(TANK_RADIUS, TANK_RADIUS, TANK_HEIGHT, 56, 1, true);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const glassCylinder = new THREE.Mesh(glassGeo, glassMat);
    glassCylinder.position.y = 0;
    rig.add(glassCylinder);

    // Vertical glass specular highlight bar for editorial depth
    const specGeo = new THREE.PlaneGeometry(0.16, TANK_HEIGHT - 0.12);
    const specMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    const specStrip = new THREE.Mesh(specGeo, specMat);
    specStrip.position.set(-TANK_RADIUS * 0.62, 0, TANK_RADIUS * 0.78);
    specStrip.rotation.y = -0.62;
    rig.add(specStrip);

    // Rising evaporation particles
    const PARTICLE_COUNT = 84;
    const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
    const particleSeeds = new Float32Array(PARTICLE_COUNT * 3); // [angle, radius, speed]
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * (WATER_RADIUS * 0.86);
      const yOffset = Math.random();
      particleSeeds[i * 3] = angle;
      particleSeeds[i * 3 + 1] = radius;
      particleSeeds[i * 3 + 2] = 0.45 + Math.random() * 0.75;
      particlePositions[i * 3] = Math.cos(angle) * radius;
      particlePositions[i * 3 + 1] = yOffset;
      particlePositions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: new THREE.Color(0x0f766e),
      size: 0.055,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    rig.add(particles);

    // Pointer hover tilt & gentle drag orbit
    const pointer = { targetX: 0, targetY: 0, dragX: 0, isDown: false, lastX: 0 };

    const onPointerMove = (e) => {
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      pointer.targetX = nx * 0.28;
      pointer.targetY = ny * 0.14;
      if (pointer.isDown) {
        pointer.dragX += (e.clientX - pointer.lastX) * 0.008;
        pointer.lastX = e.clientX;
      }
    };
    const onPointerDown = (e) => {
      pointer.isDown = true;
      pointer.lastX = e.clientX;
    };
    const onPointerUp = () => {
      pointer.isDown = false;
    };
    const onPointerLeave = () => {
      pointer.isDown = false;
      pointer.targetX = 0;
      pointer.targetY = 0;
    };

    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointerleave', onPointerLeave);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 380;
      const h = container.clientHeight || 270;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    // Palette targets for smooth color interpolation
    const colNormalWater = new THREE.Color(0x0f766e);
    const colNormalSurface = new THREE.Color(0x2dd4bf);
    const colLowWater = new THREE.Color(0xc2410c);
    const colLowSurface = new THREE.Color(0xfb923c);
    const colMist = new THREE.Color(0x0284c7);
    const colHeat = new THREE.Color(0xc2410c);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.getElapsedTime();
      const state = liveRef.current;

      // Smoothly interpolate water height
      state.currentFill += (state.targetFill - state.currentFill) * Math.min(1, dt * 6.5);
      state.rippleBoost = Math.max(0, state.rippleBoost - dt * 1.4);

      const h = Math.max(0.001, state.currentFill * WATER_MAX_H);
      const surfaceY = BASE_Y + 0.04 + h;
      const hasWater = state.currentFill > 0.008 && !state.collapsed;

      waterMesh.visible = hasWater;
      surfaceMesh.visible = hasWater;
      meniscusRing.visible = hasWater;

      if (hasWater) {
        waterMesh.scale.y = h;
        surfaceMesh.position.y = surfaceY;
        meniscusRing.position.y = surfaceY;

        // Color transition based on scarcity or drought
        const stressed = state.isCritical || state.isDrought;
        waterMat.color.lerp(stressed ? colLowWater : colNormalWater, Math.min(1, dt * 4));
        surfaceMat.color.lerp(stressed ? colLowSurface : colNormalSurface, Math.min(1, dt * 4));

        // Gentle vertex ripple on water surface
        const amp = 0.018 + state.rippleBoost * 0.035 + (state.isDrought ? 0.012 : 0);
        const sPos = surfaceGeo.attributes.position;
        for (let i = 0; i < sPos.count; i++) {
          const x = sPos.getX(i);
          const z = sPos.getZ(i);
          const dist = Math.sqrt(x * x + z * z);
          const wave = Math.sin(dist * 4.2 - t * 3.1) * amp + Math.cos(x * 3.0 + t * 2.2) * (amp * 0.5);
          sPos.setY(i, baseSurfaceY[i] + wave);
        }
        sPos.needsUpdate = true;
      }

      // Evaporation particles rising from water surface
      const pAttr = particleGeo.attributes.position;
      const speedMult = state.isDrought ? 2.25 : 0.85;
      const topLimit = BASE_Y + TANK_HEIGHT + 0.45;
      const startY = hasWater ? surfaceY + 0.04 : BASE_Y + 0.1;

      particleMat.color.lerp(state.isDrought || state.collapsed ? colHeat : colMist, Math.min(1, dt * 4));
      particleMat.opacity = state.collapsed ? 0.16 : state.isDrought ? 0.72 : 0.36;
      particleMat.size = state.isDrought ? 0.072 : 0.048;

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const angle = particleSeeds[i * 3];
        const radius = particleSeeds[i * 3 + 1];
        const spd = particleSeeds[i * 3 + 2];

        let y = pAttr.getY(i) + dt * spd * speedMult * 0.65;
        if (y > topLimit || y < startY) {
          y = startY + Math.random() * Math.max(0.25, topLimit - startY) * (y < startY ? 1 : 0.12);
        }
        const swirl = angle + t * (state.isDrought ? 0.7 : 0.25);
        pAttr.setXYZ(i, Math.cos(swirl) * radius, y, Math.sin(swirl) * radius);
      }
      pAttr.needsUpdate = true;

      // Subtle spring-damped pointer orbit + idle sway
      const desiredRotY = pointer.dragX + pointer.targetX + Math.sin(t * 0.35) * 0.05;
      const desiredRotX = pointer.targetY;
      rig.rotation.y += (desiredRotY - rig.rotation.y) * Math.min(1, dt * 5);
      rig.rotation.x += (desiredRotX - rig.rotation.x) * Math.min(1, dt * 5);
      if (!pointer.isDown) {
        pointer.dragX *= Math.pow(0.92, dt * 60);
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointerleave', onPointerLeave);
      plinthGeo.dispose();
      plinthMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      rimMat.dispose();
      tickMat.dispose();
      waterGeo.dispose();
      waterMat.dispose();
      surfaceGeo.dispose();
      surfaceMat.dispose();
      meniscusMat.dispose();
      glassGeo.dispose();
      glassMat.dispose();
      specGeo.dispose();
      specMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const statusLabel = collapsed
    ? 'Collapsed'
    : isDrought
      ? 'Drought Active'
      : isCritical
        ? 'Critical Reserve'
        : 'Reserve Stable';

  const statusTone = collapsed
    ? 'text-[#DC2626] bg-[#FEF2F2] border-[#FECACA]'
    : isDrought || isCritical
      ? 'text-[#C2410C] bg-[#FFF7ED] border-[#FED7AA]'
      : 'text-[#0F766E] bg-[#F0FDFA] border-[#99F6E4]';

  return (
    <div className="rounded-xl border border-[#E6E1D8] bg-[#FFFFFF] overflow-hidden">
      {/* Top Metric Strip */}
      <div className="flex items-center justify-between gap-3 border-b border-[#E6E1D8] px-5 py-3.5">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#78716C]">
            Shared Cistern Reserve
          </div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                collapsed ? 'text-[#DC2626]' : isCritical ? 'text-[#C2410C]' : 'text-[#18181B]'
              }`}
            >
              {cistern.toFixed(1)}
            </span>
            <span className="font-mono text-xs text-[#78716C] tabular-nums">/ {maxCap} units</span>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusTone}`}
        >
          {collapsed ? (
            <AlertTriangle className="h-3 w-3" />
          ) : isDrought ? (
            <Flame className="h-3 w-3" />
          ) : (
            <Droplets className="h-3 w-3" />
          )}
          {statusLabel}
        </span>
      </div>

      {/* 3D Canvas Stage */}
      <div className="relative bg-gradient-to-b from-[#FAF8F5] to-[#F2EFE9]">
        {!webglFailed ? (
          <div
            ref={mountRef}
            className="h-[248px] w-full cursor-grab active:cursor-grabbing select-none"
            aria-label={`3D Cistern level at ${cistern.toFixed(1)} of ${maxCap} units`}
          />
        ) : (
          <div className="flex h-[248px] items-center justify-center p-6">
            <div className="relative h-44 w-28 overflow-hidden rounded-b-xl border border-[#D6D0C4] bg-[#FFFFFF]">
              <div
                className={`absolute inset-x-0 bottom-0 transition-all duration-500 ${
                  collapsed ? 'bg-[#DC2626]/20' : isDrought || isCritical ? 'bg-[#C2410C]/75' : 'bg-[#0F766E]/80'
                }`}
                style={{ height: `${Math.round(fillRatio * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Corner telemetry overlays */}
        <div className="pointer-events-none absolute left-4 top-3 flex flex-col gap-1">
          <span className="font-mono text-[11px] text-[#57534E] tabular-nums">
            Day {currentDay} of {totalDays}
          </span>
          <span
            className={`font-mono text-[11px] tabular-nums ${
              isDrought ? 'font-medium text-[#C2410C]' : 'text-[#78716C]'
            }`}
          >
            Evap: -{evaporation}/day
          </span>
        </div>

        <div className="pointer-events-none absolute right-4 top-3 text-right">
          <span className="font-mono text-[11px] font-medium text-[#57534E] tabular-nums">
            {Math.round(fillRatio * 100)}% full
          </span>
        </div>

        <div className="pointer-events-none absolute bottom-2.5 right-4">
          <span className="text-[10px] tracking-wide text-[#78716C]/80">Drag to inspect</span>
        </div>
      </div>

      {/* Bottom Compact Formula Strip */}
      <div className="grid grid-cols-3 divide-x divide-[#E6E1D8] border-t border-[#E6E1D8] bg-[#FFFFFF] text-center">
        <div className="px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-wider text-[#78716C]">Evaporation</div>
          <div
            className={`mt-0.5 font-mono text-xs font-medium tabular-nums ${
              isDrought ? 'text-[#C2410C]' : 'text-[#18181B]'
            }`}
          >
            {evaporation} / day
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-wider text-[#78716C]">Last Coop</div>
          <div className="mt-0.5 font-mono text-xs font-medium text-[#15803D] tabular-nums">
            {latestSummary ? `${Math.round(latestSummary.cooperation_rate * 100)}%` : 'Pending'}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-wider text-[#78716C]">Promise Gap</div>
          <div className="mt-0.5 font-mono text-xs font-medium text-[#18181B] tabular-nums">
            {latestSummary ? latestSummary.avg_promise_gap.toFixed(2) : 'Pending'}
          </div>
        </div>
      </div>
    </div>
  );
}