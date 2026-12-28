'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { personalHomeAlias } from '@/lib/owner-personal';
import {
  HOME_ALIAS,
  HOME_MODE_LABEL,
  ZONE_STATUS_LABEL,
  toggleZoneBypass,
  useHomeSecurity,
  zoneArmedInMode,
  zoneStatus,
  type HomeSecurityState,
  type HomeZone,
} from '@/lib/home-security-demo';

/** Floor plan in metres (x: west→east, z: back→front street). Alias home only. */
type RoomDef = {
  id: string;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  zone?: string;
  sensors: { label: string; x: number; z: number }[];
};

type CamDef = { id: string; name: string; location: string; channel: number; x: number; z: number; yaw: number; room: string };

const ROOMS: RoomDef[] = [
  { id: 'garage', name: 'Garage', x: -6, z: -4.5, w: 4, d: 5, zone: 'z2', sensors: [{ label: 'Garage door contact', x: -4, z: 0.3 }] },
  { id: 'bed2', name: 'Bedroom 2', x: -6, z: 0.5, w: 4, d: 4, sensors: [] },
  { id: 'kitchen', name: 'Kitchen', x: -2, z: -4.5, w: 4, d: 4.5, zone: 'z3', sensors: [{ label: 'Kitchen PIR', x: -1.6, z: -4.1 }] },
  { id: 'entrance', name: 'Entrance hall', x: -2, z: 0, w: 3, d: 4.5, zone: 'z1', sensors: [{ label: 'Front door contact', x: -0.5, z: 4.35 }] },
  { id: 'lounge', name: 'Lounge', x: 1, z: 0, w: 5, d: 4.5, zone: 'z4', sensors: [{ label: 'Lounge PIR', x: 5.6, z: 0.4 }] },
  { id: 'bath', name: 'Bathroom', x: 2, z: -4.5, w: 1.6, d: 4.5, sensors: [] },
  { id: 'bed1', name: 'Main bedroom', x: 3.6, z: -4.5, w: 2.4, d: 4.5, sensors: [] },
];

/** Perimeter beam around the plot, treated as its own "room" (the yard). */
const YARD = { id: 'yard', name: 'Yard & perimeter', zone: 'z5', x0: -8, x1: 8, z0: -6.5, z1: 7.5 };
const YARD_SENSORS = [
  { label: 'Beam post NW', x: -7.8, z: -6.3 },
  { label: 'Beam post NE', x: 7.8, z: -6.3 },
  { label: 'Beam post SW', x: -7.8, z: 7.3 },
  { label: 'Beam post SE', x: 7.8, z: 7.3 },
];

const CAMS: CamDef[] = [
  { id: 'c1', name: 'Front gate', location: 'Driveway entrance', channel: 1, x: -4.2, z: 7.2, yaw: Math.PI, room: 'yard' },
  { id: 'c2', name: 'Driveway', location: 'Garage apron', channel: 2, x: -6.2, z: 0.9, yaw: Math.PI * 0.85, room: 'garage' },
  { id: 'c3', name: 'Backyard', location: 'Rear patio', channel: 3, x: 5.8, z: -4.7, yaw: 0, room: 'yard' },
  { id: 'c4', name: 'Garage', location: 'Inside garage', channel: 4, x: -5.7, z: -4.2, yaw: Math.PI * 0.25, room: 'garage' },
];

type RoomState = 'armed' | 'idle' | 'bypassed' | 'open' | 'triggered' | 'none';

const ROOM_COLOR: Record<RoomState, number> = {
  armed: 0x34d399,
  idle: 0x38bdf8,
  bypassed: 0xfbbf24,
  open: 0xfb923c,
  triggered: 0xf87171,
  none: 0x64748b,
};

const STOREY_H = 2.35;
const CORE_H = 3.55;

const ROOM_STATE_LABEL: Record<RoomState, string> = {
  armed: 'Armed',
  idle: 'Not armed',
  bypassed: 'Bypassed',
  open: 'Open',
  triggered: 'Triggered',
  none: 'No sensor',
};

function zoneById(s: HomeSecurityState, id?: string): HomeZone | undefined {
  return id ? s.zones.find((z) => z.id === id) : undefined;
}

function roomState(s: HomeSecurityState, zoneId?: string): RoomState {
  const z = zoneById(s, zoneId);
  if (!z) return 'none';
  const zs = zoneStatus(z);
  if (zs === 'triggered') return 'triggered';
  if (zs === 'bypassed') return 'bypassed';
  if (zs === 'open') return 'open';
  return zoneArmedInMode(z, s.mode) ? 'armed' : 'idle';
}

/** Which room flashes during a home panic. */
function panicRoomId(s: HomeSecurityState): string | null {
  if (!s.panic) return null;
  const z = s.zones.find((x) => x.triggered) ?? s.zones.find((x) => x.name === s.panicZone);
  if (!z) return 'entrance';
  if (z.id === YARD.zone) return YARD.id;
  return ROOMS.find((r) => r.zone === z.id)?.id ?? 'entrance';
}

function roomName(id: string) {
  return id === YARD.id ? YARD.name : ROOMS.find((r) => r.id === id)?.name ?? id;
}

function glassMaterial(hex: number, opacity = 0.16): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity,
    roughness: 0.22,
    metalness: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

function addBoxEdges(mesh: THREE.Mesh, color: number, opacity = 0.78) {
  const lines = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry, 18),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
  );
  lines.userData.roomId = mesh.userData.roomId;
  mesh.add(lines);
  return lines;
}

/**
 * Rotatable, zoomable dark-tech glass model of the (alias) home.
 * Translucent volumes with cyan edges, occupancy cubes by zone status, cameras + sensors,
 * tap a room for details; home panic flashes the affected volume.
 */
export function House3DLayout({ alias, compact = false }: { alias?: string; compact?: boolean }) {
  const s = useHomeSecurity();
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(s);
  const selectedRef = useRef<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [glError, setGlError] = useState(false);
  const [ownerAlias, setOwnerAlias] = useState<string | null>(null);
  stateRef.current = s;
  selectedRef.current = selected;

  useEffect(() => {
    setOwnerAlias(personalHomeAlias(HOME_ALIAS));
  }, []);
  const shownAlias = alias ?? ownerAlias ?? HOME_ALIAS;
  const flashRoom = panicRoomId(s);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch {
      setGlError(true);
      return;
    }
    let disposed = false;
    const width = () => Math.max(host.clientWidth || 0, 240);
    const height = () => Math.max(host.clientHeight || 0, compact ? 260 : 380);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width() / height(), 0.1, 200);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width(), height());
    renderer.setClearColor(0x07090d, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.setAttribute('aria-label', '3D house layout. Drag to rotate, pinch or scroll to zoom, tap a room.');
    renderer.domElement.setAttribute('role', 'img');

    scene.fog = new THREE.FogExp2(0x07090d, 0.028);
    scene.add(new THREE.HemisphereLight(0x9ec9ff, 0x08090c, 0.55));
    const key = new THREE.DirectionalLight(0xb9dcff, 1.05);
    key.position.set(8, 16, 10);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rim.position.set(-10, 8, -6);
    scene.add(rim);
    scene.add(new THREE.AmbientLight(0x1d4ed8, 0.22));

    const pivot = new THREE.Group();
    scene.add(pivot);

    const plat = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.42, 20),
      new THREE.MeshStandardMaterial({ color: 0x101218, roughness: 0.92, metalness: 0.08 }),
    );
    plat.position.set(0, -0.28, 0.4);
    pivot.add(plat);
    addBoxEdges(plat, 0x1e3a5f, 0.35);

    const grid = new THREE.GridHelper(22, 22, 0x1d4e72, 0x121826);
    grid.position.y = 0.0;
    pivot.add(grid);

    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(YARD.x1 - YARD.x0, 0.06, YARD.z1 - YARD.z0),
      new THREE.MeshStandardMaterial({
        color: 0x0d1520,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.04,
        roughness: 1,
      }),
    );
    lawn.position.set((YARD.x0 + YARD.x1) / 2, 0.02, (YARD.z0 + YARD.z1) / 2);
    lawn.userData.roomId = YARD.id;
    pivot.add(lawn);
    addBoxEdges(lawn, 0x38bdf8, 0.28);

    const drive = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.04, 7.2),
      new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.7, metalness: 0.2 }),
    );
    drive.position.set(-4, 0.05, 4);
    pivot.add(drive);

    const floors = new Map<string, THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>>();
    const cubes = new Map<string, THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>>();

    for (const r of ROOMS) {
      const isCore = r.id === 'entrance';
      const h = isCore ? CORE_H : STOREY_H;
      const cx = r.x + r.w / 2;
      const cz = r.z + r.d / 2;
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(r.w - 0.08, h, r.d - 0.08),
        glassMaterial(isCore ? 0x38bdf8 : 0x2563eb, isCore ? 0.2 : 0.13),
      );
      glass.position.set(cx, h / 2 + 0.08, cz);
      glass.userData.roomId = r.id;
      pivot.add(glass);
      addBoxEdges(glass, isCore ? 0x7dd3fc : 0x60a5fa, isCore ? 0.95 : 0.72);

      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(r.w - 0.18, 0.07, r.d - 0.18),
        new THREE.MeshStandardMaterial({
          color: ROOM_COLOR.none,
          emissive: ROOM_COLOR.none,
          emissiveIntensity: 0.35,
          roughness: 0.45,
          metalness: 0.12,
        }),
      );
      floor.position.set(cx, 0.1, cz);
      floor.userData.roomId = r.id;
      pivot.add(floor);
      floors.set(r.id, floor);

      const cube = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.82, 0.82),
        new THREE.MeshStandardMaterial({
          color: ROOM_COLOR.none,
          emissive: ROOM_COLOR.none,
          emissiveIntensity: 1.05,
          roughness: 0.28,
        }),
      );
      cube.position.set(cx, isCore ? 1.55 : 1.05, cz);
      cube.userData.roomId = r.id;
      pivot.add(cube);
      addBoxEdges(cube, 0xe0f2fe, 0.55);
      cubes.set(r.id, cube);

      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(r.w - 0.14, 0.05, r.d - 0.14),
        new THREE.MeshStandardMaterial({
          color: 0x1e3a5f,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.12,
          transparent: true,
          opacity: 0.45,
        }),
      );
      slab.position.set(cx, h + 0.06, cz);
      slab.userData.roomId = r.id;
      pivot.add(slab);
    }

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.7, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.55,
      }),
    );
    door.position.set(-0.5, 0.95, 4.52);
    pivot.add(door);
    addBoxEdges(door, 0x7dd3fc, 0.9);

    const gdoor = new THREE.Mesh(
      new THREE.BoxGeometry(3.05, 1.55, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        emissive: 0x2563eb,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.4,
      }),
    );
    gdoor.position.set(-4, 0.9, 0.52);
    pivot.add(gdoor);
    addBoxEdges(gdoor, 0x60a5fa, 0.7);

    const beamMat = new THREE.MeshStandardMaterial({
      color: ROOM_COLOR.idle,
      emissive: ROOM_COLOR.idle,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.85,
    });
    const beams: [number, number, number, number][] = [
      [(YARD.x0 + YARD.x1) / 2, YARD.z0, YARD.x1 - YARD.x0, 0.08],
      [(YARD.x0 + YARD.x1) / 2, YARD.z1, YARD.x1 - YARD.x0, 0.08],
      [YARD.x0, (YARD.z0 + YARD.z1) / 2, 0.08, YARD.z1 - YARD.z0],
      [YARD.x1, (YARD.z0 + YARD.z1) / 2, 0.08, YARD.z1 - YARD.z0],
    ];
    for (const [bx, bz, w, d] of beams) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), beamMat);
      b.position.set(bx, 0.38, bz);
      b.userData.roomId = YARD.id;
      pivot.add(b);
    }

    const sensorMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.9,
    });
    const sensorGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    for (const r of ROOMS) {
      for (const sn of r.sensors) {
        const m = new THREE.Mesh(sensorGeo, sensorMat);
        m.position.set(sn.x, 1.85, sn.z);
        m.userData.roomId = r.id;
        pivot.add(m);
      }
    }
    for (const sn of YARD_SENSORS) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 1.05, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x38bdf8, emissiveIntensity: 0.2 }),
      );
      post.position.set(sn.x, 0.55, sn.z);
      pivot.add(post);
      const m = new THREE.Mesh(sensorGeo, sensorMat);
      m.position.set(sn.x, 1.12, sn.z);
      m.userData.roomId = YARD.id;
      pivot.add(m);
    }
    const camBodyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.4 });
    const lensMat = new THREE.MeshStandardMaterial({ color: 0x111827, emissive: 0xef4444, emissiveIntensity: 0.85 });
    for (const c of CAMS) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.48), camBodyMat);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.08), lensMat);
      lens.position.z = 0.28;
      g.add(body, lens);
      addBoxEdges(body, 0x38bdf8, 0.55);
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.85, 2.0, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.1,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      cone.rotation.x = -Math.PI / 2;
      cone.position.z = 1.25;
      g.add(cone);
      g.position.set(c.x, 2.05, c.z);
      g.rotation.y = c.yaw;
      g.rotation.x = 0.28;
      g.userData.roomId = c.room;
      pivot.add(g);
    }

    // Orbit state
    let yaw = -0.72;
    let targetYaw = yaw;
    let pitch = 0.88;
    let targetPitch = pitch;
    let dist = compact ? 30 : 28;
    let targetDist = dist;
    const pointers = new Map<number, { x: number; y: number }>();
    let downAt: { x: number; y: number; t: number } | null = null;
    let pinchStart = 0;
    let pinchDist = dist;

    function placeCamera() {
      const r = dist;
      camera.position.set(Math.sin(yaw) * Math.cos(pitch) * r, Math.sin(pitch) * r, Math.cos(yaw) * Math.cos(pitch) * r);
      camera.lookAt(0, 0.9, 0.35);
    }

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    function pick(clientX: number, clientY: number) {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(pivot.children, true);
      for (const h of hits) {
        let o: THREE.Object3D | null = h.object;
        while (o && !o.userData.roomId) o = o.parent;
        if (o?.userData.roomId) {
          const id = o.userData.roomId as string;
          setSelected((cur) => (cur === id ? null : id));
          return;
        }
      }
      setSelected(null);
    }

    function onDown(e: PointerEvent) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      if (pointers.size === 1) downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinchStart = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        pinchDist = targetDist;
        downAt = null;
      }
      renderer.domElement.style.cursor = 'grabbing';
    }
    function onMove(e: PointerEvent) {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const cur = { x: e.clientX, y: e.clientY };
      pointers.set(e.pointerId, cur);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        targetDist = THREE.MathUtils.clamp(pinchDist * (pinchStart / d), 12, 48);
        return;
      }
      targetYaw -= (cur.x - prev.x) * 0.008;
      targetPitch = THREE.MathUtils.clamp(targetPitch + (cur.y - prev.y) * 0.006, 0.35, 1.45);
    }
    function onUp(e: PointerEvent) {
      const start = downAt;
      pointers.delete(e.pointerId);
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      if (start && pointers.size === 0 && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8 && performance.now() - start.t < 600) {
        pick(e.clientX, e.clientY);
      }
      if (pointers.size === 0) {
        downAt = null;
        renderer.domElement.style.cursor = 'grab';
      }
    }
    function onCancel(e: PointerEvent) {
      pointers.delete(e.pointerId);
      downAt = null;
    }
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      targetDist = THREE.MathUtils.clamp(targetDist * (1 + Math.sign(e.deltaY) * 0.1), 12, 48);
    }
    const el = renderer.domElement;
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    el.addEventListener('wheel', onWheel, { passive: false });

    const zoomIn = () => (targetDist = THREE.MathUtils.clamp(targetDist * 0.82, 12, 48));
    const zoomOut = () => (targetDist = THREE.MathUtils.clamp(targetDist * 1.2, 12, 48));
    const reset = () => {
      targetYaw = -0.72;
      targetPitch = 0.88;
      targetDist = compact ? 30 : 28;
    };
    (host as HTMLDivElement & { __house3d?: Record<string, () => void> }).__house3d = { zoomIn, zoomOut, reset };

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            camera.aspect = width() / Math.max(height(), 1);
            camera.updateProjectionMatrix();
            renderer.setSize(width(), height());
          })
        : null;
    ro?.observe(host);

    const color = new THREE.Color();
    let frame = 0;
    const tick = (t: number) => {
      frame = requestAnimationFrame(tick);
      yaw += (targetYaw - yaw) * 0.12;
      pitch += (targetPitch - pitch) * 0.12;
      dist += (targetDist - dist) * 0.12;
      placeCamera();
      const st = stateRef.current;
      const flash = panicRoomId(st);
      const pulse = (Math.sin(t * 0.012) + 1) / 2;
      const sel = selectedRef.current;
      for (const r of ROOMS) {
        const rs = roomState(st, r.zone);
        color.setHex(ROOM_COLOR[rs]);
        const f = floors.get(r.id);
        const c = cubes.get(r.id);
        if (f) {
          f.material.color.copy(color);
          f.material.emissive.copy(color);
          if (flash === r.id) {
            f.material.emissive.setHex(0xef4444);
            f.material.emissiveIntensity = 0.45 + pulse * 0.9;
          } else {
            f.material.emissiveIntensity = sel === r.id ? 0.7 : 0.32;
          }
        }
        if (c) {
          c.material.color.copy(color);
          c.material.emissive.copy(color);
          if (flash === r.id) {
            c.material.emissive.setHex(0xef4444);
            c.material.emissiveIntensity = 0.7 + pulse * 1.1;
            c.position.y = (r.id === 'entrance' ? 1.55 : 1.05) + pulse * 0.12;
          } else {
            c.material.emissiveIntensity = sel === r.id ? 1.15 : 0.8;
            c.position.y = r.id === 'entrance' ? 1.55 : 1.05;
            c.rotation.y = t * 0.00035;
          }
        }
      }
      const ys = roomState(st, YARD.zone);
      beamMat.color.setHex(ROOM_COLOR[ys]);
      beamMat.emissive.setHex(flash === YARD.id ? 0xef4444 : ROOM_COLOR[ys]);
      beamMat.emissiveIntensity = flash === YARD.id ? 0.4 + pulse : sel === YARD.id ? 0.8 : 0.35;
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      void disposed;
      cancelAnimationFrame(frame);
      ro?.disconnect();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
      el.removeEventListener('wheel', onWheel);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      renderer.dispose();
      el.remove();
    };
  }, [compact]);

  const ctl = (name: 'zoomIn' | 'zoomOut' | 'reset') => () =>
    (hostRef.current as (HTMLDivElement & { __house3d?: Record<string, () => void> }) | null)?.__house3d?.[name]?.();

  const detail = useMemo(() => {
    if (!selected) return null;
    const isYard = selected === YARD.id;
    const room = ROOMS.find((r) => r.id === selected);
    const zoneId = isYard ? YARD.zone : room?.zone;
    const zone = zoneById(s, zoneId);
    const rs = roomState(s, zoneId);
    const sensors = isYard ? YARD_SENSORS : room?.sensors ?? [];
    const cams = CAMS.filter((c) => c.room === selected);
    return { isYard, zone, rs, sensors, cams, name: roomName(selected) };
  }, [selected, s]);

  const counts = useMemo(() => {
    const all = [...ROOMS.map((r) => roomState(s, r.zone)), roomState(s, YARD.zone)];
    return {
      armed: all.filter((x) => x === 'armed').length,
      bypassed: all.filter((x) => x === 'bypassed').length,
      triggered: all.filter((x) => x === 'triggered').length,
    };
  }, [s]);

  return (
    <section id="house-3d" className={`house3d${compact ? ' house3d--compact' : ''}${flashRoom ? ' house3d--panic' : ''}`} aria-label="3D house layout">
      <header className="house3d__head">
        <div>
          <p className="house3d__kicker">3D house layout</p>
          <strong>{shownAlias}</strong>
        </div>
        <span className={`house3d__mode house3d__mode--${s.panic ? 'panic' : s.mode.toLowerCase()}`}>
          <i aria-hidden />
          {s.panic ? 'HOME PANIC' : HOME_MODE_LABEL[s.mode]}
        </span>
      </header>
      {flashRoom ? (
        <p className="house3d__alert" role="alert">
          Panic · {roomName(flashRoom)} · control room notified
        </p>
      ) : null}
      <div className="house3d__stage">
        <div ref={hostRef} className="house3d__canvas" />
        {glError ? <p className="house3d__nogl">3D view needs WebGL on this device.</p> : null}
        <div className="house3d__ctl" role="group" aria-label="3D view controls">
          <button type="button" onClick={ctl('zoomIn')} aria-label="Zoom in">+</button>
          <button type="button" onClick={ctl('zoomOut')} aria-label="Zoom out">−</button>
          <button type="button" onClick={ctl('reset')} aria-label="Reset view">⟲</button>
        </div>
        <p className="house3d__hint">Drag to rotate · pinch to zoom · tap a room</p>
      </div>
      <ul className="house3d__legend" aria-label="Legend">
        <li><i style={{ background: '#34d399' }} />Armed <b>{counts.armed}</b></li>
        <li><i style={{ background: '#fbbf24' }} />Bypassed <b>{counts.bypassed}</b></li>
        <li><i style={{ background: '#f87171' }} />Triggered <b>{counts.triggered}</b></li>
        <li><i style={{ background: '#38bdf8' }} />Idle</li>
        <li><i className="house3d__dot-sensor" />Sensor</li>
        <li><i className="house3d__dot-cam" />Camera</li>
      </ul>
      {detail ? (
        <div className={`house3d__detail house3d__detail--${detail.rs}`} aria-live="polite">
          <div className="house3d__detail-head">
            <strong>{detail.name}</strong>
            <span className={`house3d__pill house3d__pill--${detail.rs}`}>{ROOM_STATE_LABEL[detail.rs]}</span>
            <button type="button" className="house3d__x" onClick={() => setSelected(null)} aria-label="Close room details">×</button>
          </div>
          <p className="house3d__detail-line">
            {detail.zone
              ? `Zone ${detail.zone.id.toUpperCase()} · ${detail.zone.name} · ${ZONE_STATUS_LABEL[zoneStatus(detail.zone)]}${detail.zone.bypassed ? '' : zoneArmedInMode(detail.zone, s.mode) ? ' · watched in ' + HOME_MODE_LABEL[s.mode].toLowerCase() : ' · not watched in this mode'}`
              : 'No alarm zone in this room'}
          </p>
          {detail.sensors.length ? (
            <p className="house3d__detail-line">Sensors: {detail.sensors.map((x) => x.label).join(', ')}</p>
          ) : null}
          {detail.cams.length ? (
            <p className="house3d__detail-line">Cameras: {detail.cams.map((c) => `CH ${c.channel} ${c.name}`).join(', ')}</p>
          ) : null}
          {detail.zone ? (
            <button
              type="button"
              className={`house3d__bypass${detail.zone.bypassed ? ' is-on' : ''}`}
              onClick={() => detail.zone && toggleZoneBypass(detail.zone.id)}
              disabled={detail.zone.triggered}
            >
              {detail.zone.bypassed ? 'Remove bypass' : 'Bypass zone'}
            </button>
          ) : null}
        </div>
      ) : (
        <p className="house3d__tip">Tap a room to see its zone, sensors and cameras.</p>
      )}
    </section>
  );
}
