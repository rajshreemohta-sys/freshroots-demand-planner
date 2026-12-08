"use client";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Edges, Line, OrthographicCamera } from "@react-three/drei";
import { memo, useCallback, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import type { SceneSku } from "@/lib/overview";

type V3 = [number, number, number];
type Reg = MutableRefObject<Map<string, THREE.Object3D>>;
export type SceneProps = {
  skus: SceneSku[]; festival: boolean; waiting: number; sent: number; hoverId: string | null; lowest: Set<string>;
  onOver: (id: string) => void; onOut: () => void; onOpen: (skuId: string) => void;
  reg: Reg; els: MutableRefObject<Map<string, HTMLElement>>;
};

function Anchor({ id, reg, position }: { id: string; reg: Reg; position: V3 }) {
  const ref = useCallback((o: THREE.Group | null) => { if (o) reg.current.set(id, o); else reg.current.delete(id); }, [id, reg]);
  return <group ref={ref} position={position} />;
}

function Projector({ reg, els }: { reg: Reg; els: MutableRefObject<Map<string, HTMLElement>> }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    reg.current.forEach((obj, id) => {
      const el = els.current.get(id);
      if (!el) return;
      obj.getWorldPosition(v).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width, y = (-v.y * 0.5 + 0.5) * size.height;
      const dx = Number(el.dataset.dx ?? 0), dy = Number(el.dataset.dy ?? 0);
      if (el.dataset.align === "left") {
        const flip = x + dx + el.offsetWidth > size.width - 8;
        const cy = Math.min(Math.max(y + dy, el.offsetHeight / 2 + 8), size.height - el.offsetHeight / 2 - 8);
        el.style.transform = `translate(${flip ? x - dx : x + dx}px, ${cy}px) translate(${flip ? "-100%" : "0"}, -50%)`;
      } else el.style.transform = `translate(${x + dx}px, ${y + dy}px) translate(-50%, -50%)`;
      el.style.visibility = "visible";
    });
  });
  return null;
}

const PAL = { peach: "#FFD8BE", butter: "#FFF1B8", mint: "#CDEFD8", lavender: "#E3DCFA", sky: "#D6EAF8" };
const FLOOR_C = new THREE.Color("#EFE9DF");
const UNIT = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const EDGES = new THREE.EdgesGeometry(UNIT);
const EDGE_MAT = new THREE.LineBasicMaterial({ color: "#1F1F1F", transparent: true, opacity: 0.22 });
const mat = (c: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, ...o });
const COLS = 4, DX = 1.7, DZ = 3.0, ROW0 = -2.6;
const XMIN = -10.5, XMAX = 10.4, ZMIN = -4.4;
function extents(skus: SceneSku[]) {
  const rows = Math.max(1, Math.ceil(skus.filter((s) => !s.perishable).length / COLS), Math.ceil(skus.filter((s) => s.perishable).length / 2));
  const zmax = ROW0 + (rows - 1) * DZ + 2.4;
  return { zmax, cx: (XMIN + XMAX) / 2, cz: (ZMIN + zmax) / 2, W: XMAX - XMIN, D: zmax - ZMIN };
}

function Bx({ p, s, m, rot, cast = true }: { p: V3; s: V3; m: THREE.Material; rot?: V3; cast?: boolean }) {
  return <mesh geometry={UNIT} material={m} position={p} scale={s} rotation={rot} castShadow={cast} receiveShadow />;
}
function Cy({ p, s, m, rot, cast = true }: { p: V3; s: V3; m: THREE.Material; rot?: V3; cast?: boolean }) {
  return <mesh geometry={CYL} material={m} position={p} scale={s} rotation={rot} castShadow={cast} receiveShadow />;
}

function DropBox({ p, s, m, delay }: { p: V3; s: V3; m: THREE.Material; delay: number }) {
  const ref = useRef<THREE.Mesh>(null!);
  const done = useRef(false);
  useFrame(({ clock }) => {
    if (done.current) return;
    const k = Math.min(1, (clock.elapsedTime - delay) / 0.6);
    if (k <= 0) { ref.current.visible = false; return; }
    ref.current.visible = true;
    ref.current.position.y = p[1] + Math.pow(1 - k, 3) * 5;
    if (k >= 1) done.current = true;
  });
  return (
    <mesh ref={ref} geometry={UNIT} material={m} position={p} scale={s} castShadow receiveShadow visible={false}>
      <lineSegments geometry={EDGES} material={EDGE_MAT} />
    </mesh>
  );
}

type RackProps = {
  sku: SceneSku; pos: [number, number]; index: number; hoverId: string | null; lowest: boolean; hoverable: boolean;
  onOver: (id: string) => void; onOut: () => void; onOpen: (id: string) => void; reg: Reg;
};

const Rack = memo(function Rack({ sku, pos, index, hoverId, lowest, hoverable, onOver, onOut, onOpen, reg }: RackProps) {
  const hovered = hoverId === sku.sku_id;
  const dimmed = hoverId !== null && !hovered;
  const lift = useRef<THREE.Group>(null!);
  const bob = useRef<THREE.Group>(null!);
  const amt = useRef(0);

  const m = useMemo(() => {
    const tone = sku.state === "stockout" ? PAL.peach : sku.state === "overstock" ? PAL.lavender : PAL.mint;
    const box = [0, 0.07, 0.14].map((t) => mat(new THREE.Color(tone).lerp(new THREE.Color("#ffffff"), t).getStyle()));
    const frame = mat("#D8C9AF", sku.state === "stockout" ? { emissive: "#FFB88A", emissiveIntensity: 0.35 } : {});
    const board = mat("#EADFCB");
    const back = mat("#F6F0E5");
    const pallet = mat("#D9C29B");
    const sign = mat("#FFFFFF");
    const note = mat(PAL.butter, { emissive: "#FFE27A", emissiveIntensity: 0.25 });
    const glow = new THREE.MeshBasicMaterial({ color: PAL.peach, transparent: true, opacity: 0.75 });
    return { box, frame, board, back, pallet, sign, note, glow, list: [...box, frame, board, back, pallet, sign] };
  }, [sku.state]);
  const bases = useMemo(() => m.list.map((x) => x.color.clone()), [m]);

  useFrame((_, dt) => {
    const target = dimmed ? 0.72 : 0;
    if (Math.abs(target - amt.current) > 0.002) {
      amt.current += (target - amt.current) * Math.min(1, dt * 8);
      m.list.forEach((x, i) => x.color.copy(bases[i]).lerp(FLOOR_C, amt.current));
    }
    const y = hovered ? 0.3 : 0;
    lift.current.position.y += (y - lift.current.position.y) * Math.min(1, dt * 10);
    if (bob.current) bob.current.position.y = Math.sin(performance.now() / 600 + index) * 0.07;
  });

  const filled = Math.round(Math.min(1, sku.cover / sku.max) * 12);
  const shelfBoxes = Math.min(12, sku.state === "stockout" ? Math.min(2, filled) : filled);
  const slots = useMemo(() => Array.from({ length: shelfBoxes }, (_, k) => {
    const l = Math.floor(k / 4), s = k % 4;
    return { p: [(s - 1.5) * 0.36, 0.35 + l * 0.6 + 0.19, 0.02] as V3, tone: (k + l) % 3 };
  }), [shelfBoxes]);
  const extra = sku.state === "overstock" ? Math.max(2, Math.min(8, Math.round((sku.cover - sku.max) / 2) + 2)) : 0;
  const pallets = useMemo(() => Array.from({ length: extra }, (_, i) => {
    const pal = Math.floor(i / 4) % 2, col = i % 2, lvl = Math.floor((i % 4) / 2);
    return { p: [(pal ? 0.5 : -0.5) + (col ? 0.22 : -0.22), 0.1 + lvl * 0.38 + 0.19, 1.15] as V3, tone: i % 3 };
  }), [extra]);
  const bs: V3 = [0.32, 0.34, 0.42];
  const delay = 0.15 + index * 0.06;

  return (
    <group position={[pos[0], 0, pos[1]]}>
      {sku.state === "stockout" && <mesh geometry={CYL} material={m.glow} position={[0, 0.011, 0.35]} scale={[2.3, 0.01, 1.7]} />}
      <group ref={lift}>
        {([-0.72, 0.72] as const).flatMap((x) => ([-0.27, 0.27] as const).map((z) => <Bx key={`${x}${z}`} p={[x, 0.95, z]} s={[0.07, 1.9, 0.07]} m={m.frame} />))}
        {[0.3, 0.9, 1.5].map((y) => <Bx key={y} p={[0, y, 0]} s={[1.5, 0.05, 0.62]} m={m.board} />)}
        <Bx p={[0, 0.95, -0.29]} s={[1.46, 1.8, 0.02]} m={m.back} />
        <Bx p={[0, 2.1, 0.02]} s={[1.46, 0.3, 0.06]} m={m.sign} />
        <Anchor id={`sign:${sku.sku_id}`} reg={reg} position={[0, 2.1, 0.08]} />
        <Anchor id={`rack:${sku.sku_id}`} reg={reg} position={[0.55, 1.2, 0.3]} />
        {slots.map((s, k) => <DropBox key={k} p={s.p} s={bs} m={m.box[s.tone]} delay={delay + k * 0.035} />)}
        {pallets.length > 0 && [-0.5, 0.5].map((x) => <Bx key={x} p={[x, 0.05, 1.15]} s={[0.9, 0.1, 0.9]} m={m.pallet} />)}
        {pallets.map((s, k) => <DropBox key={`p${k}`} p={s.p} s={bs} m={m.box[s.tone]} delay={delay + 0.3 + k * 0.05} />)}
        {sku.exception && (
          <group position={[0.42, 1.78, 0.34]} rotation={[0, 0, 0.18]}>
            <Bx p={[0, 0, 0]} s={[0.34, 0.34, 0.015]} m={m.note} cast={false} />
          </group>
        )}
        <group ref={bob} position={[0, 0, 0]}>
          {sku.state === "stockout" && <Anchor id={`bub:${sku.sku_id}`} reg={reg} position={[0, 2.75, 0.1]} />}
          {lowest && <Anchor id={`chip:${sku.sku_id}`} reg={reg} position={[0, 3.55, 0.1]} />}
        </group>
        {hovered && (
          <mesh geometry={UNIT} position={[0, 1.05, 0]} scale={[1.62, 2.15, 0.72]} raycast={() => null}>
            <meshBasicMaterial visible={false} />
            <Edges color="#1F1F1F" />
          </mesh>
        )}
      </group>
      <mesh geometry={UNIT} position={[0, 1.0, 0.3]} scale={[1.75, 2.05, 1.3]}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); onOver(sku.sku_id); if (hoverable) document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { onOut(); document.body.style.cursor = ""; }}
        onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (sku.pending) onOpen(sku.sku_id); }}>
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
});

function Truck({ mode }: { mode: "dock" | "leaving" }) {
  const g = useRef<THREE.Group>(null!);
  const x = useRef(7.3);
  const t0 = useRef<number | null>(null);
  const ms = useMemo(() => ({ body: mat("#FFFFFF"), cab: mat(PAL.sky), wheel: mat("#6E675B"), glass: mat("#BFD9EA"), stripe: mat(PAL.peach) }), []);
  useFrame(({ clock }, dt) => {
    if (mode === "dock") { t0.current = null; x.current += (7.3 - x.current) * Math.min(1, dt * 1.6); }
    else {
      t0.current ??= clock.elapsedTime;
      const t = clock.elapsedTime - t0.current - 1.4;
      if (t > 0) x.current += (2 + t * 5) * dt;
    }
    g.current.position.x = x.current;
    g.current.position.y = 0.34 + Math.sin(clock.elapsedTime * 3) * 0.006;
    g.current.visible = x.current < 40;
  });
  return (
    <group ref={g} position={[7.3, 0.34, -0.9]}>
      <Bx p={[0, 0.95, 0]} s={[2.7, 1.5, 1.7]} m={ms.body} />
      <Bx p={[0, 0.5, 0.86]} s={[2.7, 0.18, 0.02]} m={ms.stripe} cast={false} />
      <Bx p={[1.85, 0.7, 0]} s={[1.0, 1.1, 1.6]} m={ms.cab} />
      <Bx p={[2.2, 0.95, 0]} s={[0.35, 0.5, 1.5]} m={ms.glass} />
      {([-0.8, 0.9, 1.9] as const).flatMap((wx) => ([-0.85, 0.85] as const).map((wz) => <Cy key={`${wx}${wz}`} p={[wx, 0.1, wz]} s={[0.5, 0.2, 0.5]} rot={[Math.PI / 2, 0, 0]} m={ms.wheel} />))}
    </group>
  );
}

function Forklift({ p }: { p: V3 }) {
  const ms = useMemo(() => ({ body: mat("#FFD98E"), dark: mat("#8C8577"), wheel: mat("#6E675B") }), []);
  return (
    <group position={p} rotation={[0, 0.55, 0]}>
      <Bx p={[0, 0.42, 0]} s={[1.1, 0.5, 0.65]} m={ms.body} />
      <Bx p={[-0.45, 1.05, 0.28]} s={[0.05, 0.8, 0.05]} m={ms.dark} />
      <Bx p={[-0.45, 1.05, -0.28]} s={[0.05, 0.8, 0.05]} m={ms.dark} />
      <Bx p={[0, 1.45, 0]} s={[0.9, 0.05, 0.65]} m={ms.dark} />
      <Bx p={[0.62, 0.9, 0]} s={[0.06, 1.5, 0.4]} m={ms.dark} />
      <Bx p={[0.82, 0.12, 0.15]} s={[0.6, 0.05, 0.1]} m={ms.dark} />
      <Bx p={[0.82, 0.12, -0.15]} s={[0.6, 0.05, 0.1]} m={ms.dark} />
      {([-0.35, 0.4] as const).flatMap((wx) => ([-0.34, 0.34] as const).map((wz) => <Cy key={`${wx}${wz}`} p={[wx, 0.17, wz]} s={[0.34, 0.14, 0.34]} rot={[Math.PI / 2, 0, 0]} m={ms.wheel} />))}
    </group>
  );
}

function StringLights({ x0, x1, z, phase }: { x0: number; x1: number; z: number; phase: number }) {
  const g = useRef<THREE.Group>(null!);
  const pts = useMemo(() => Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [x0 + (x1 - x0) * t, -0.7 * Math.sin(Math.PI * t), 0] as V3; }), [x0, x1]);
  const cols = [PAL.peach, PAL.butter, PAL.mint, PAL.lavender, PAL.sky];
  const bulbs = useMemo(() => cols.map((c) => new THREE.MeshBasicMaterial({ color: c })), []); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ clock }) => { g.current.rotation.x = Math.sin(clock.elapsedTime * 0.9 + phase) * 0.025; });
  return (
    <group ref={g} position={[0, 3.7, z]}>
      <Line points={pts} color="#9A9184" lineWidth={1} />
      {pts.filter((_, i) => i % 2 === 1).map((p, i) => <mesh key={i} position={[p[0], p[1] - 0.09, 0]} material={bulbs[i % 5]}><sphereGeometry args={[0.1, 6, 6]} /></mesh>)}
    </group>
  );
}

function World({ skus, festival, waiting, sent, hoverId, lowest, onOver, onOut, onOpen, reg }: SceneProps) {

  const { main, cold } = useMemo(() => ({ main: skus.filter((s) => !s.perishable), cold: skus.filter((s) => s.perishable) }), [skus]);
  const pos = useMemo(() => {
    const m = new Map<string, [number, number]>();
    main.forEach((s, i) => m.set(s.sku_id, [(i % COLS - (COLS - 1) / 2) * DX - 0.6, ROW0 + Math.floor(i / COLS) * DZ]));
    cold.forEach((s, i) => m.set(s.sku_id, [-9.0 + (i % 2) * DX, ROW0 + Math.floor(i / 2) * DZ]));
    return m;
  }, [main, cold]);

  const { zmax, cx, cz, W, D } = extents(skus);
  const xmin = XMIN, zmin = ZMIN;
  const coldRows = Math.max(1, Math.ceil(cold.length / 2));
  const cR = -5.8, cL = -10.2, cB = -4.1, cF = ROW0 + (coldRows - 1) * DZ + 2.3;
  const ms = useMemo(() => ({
    floor: mat("#F3EDE2"), wall: mat("#FBF8F2"), cold: mat("#DCEEF8"), post: mat("#CFC4AE"), dock: mat("#E9DFCB"),
    carton: mat("#EDD3A1"), tape: mat("#F7E3B5"),
    glass: new THREE.MeshPhysicalMaterial({ color: "#E6F3FB", transparent: true, opacity: 0.3, roughness: 0.2, depthWrite: false }),
    frost: new THREE.MeshPhysicalMaterial({ color: "#FFFFFF", transparent: true, opacity: 0.55, roughness: 0.6, depthWrite: false }),
  }), []);

  const sway = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => { sway.current.rotation.y = Math.sin(clock.elapsedTime * 0.22) * 0.03; });

  const dockBoxes = Math.min(8, waiting);
  const mode = waiting > 0 || sent === 0 ? "dock" : "leaving";
  const none = () => null;

  return (
    <group ref={sway} position={[cx, 0, cz]}>
      <group position={[-cx, 0, -cz]}>
        <Bx p={[cx, -0.15, cz]} s={[W, 0.3, D]} m={ms.floor} cast={false} />
        <Bx p={[cx, 1.2, zmin - 0.1]} s={[W, 2.4, 0.2]} m={ms.wall} />
        <Bx p={[xmin - 0.1, 1.2, cz]} s={[0.2, 2.4, D]} m={ms.wall} />

        {skus.map((s, i) => (
          <Rack key={s.sku_id} sku={s} pos={pos.get(s.sku_id)!} index={i} hoverId={hoverId} lowest={lowest.has(s.sku_id)}
            hoverable={s.pending} onOver={onOver} onOut={onOut} onOpen={onOpen} reg={reg} />
        ))}

        {cold.length > 0 && (
          <group>
            <Bx p={[(cL + cR) / 2, 0.012, (cB + cF) / 2]} s={[cR - cL, 0.02, cF - cB]} m={ms.cold} cast={false} />
            <mesh geometry={UNIT} material={ms.glass} position={[(cL + cR) / 2, 1.2, cF]} scale={[cR - cL, 2.4, 0.05]} raycast={none} />
            <mesh geometry={UNIT} material={ms.frost} position={[(cL + cR) / 2, 0.5, cF]} scale={[cR - cL, 1.0, 0.06]} raycast={none} />
            <mesh geometry={UNIT} material={ms.glass} position={[cR, 1.2, (cB + cF) / 2]} scale={[0.05, 2.4, cF - cB]} raycast={none} />
            <mesh geometry={UNIT} material={ms.frost} position={[cR, 0.5, (cB + cF) / 2]} scale={[0.06, 1.0, cF - cB]} raycast={none} />
            <Bx p={[(cL + cR) / 2, 2.4, cF]} s={[cR - cL, 0.06, 0.08]} m={ms.post} cast={false} />
            <Bx p={[cR, 2.4, (cB + cF) / 2]} s={[0.08, 0.06, cF - cB]} m={ms.post} cast={false} />
            <Bx p={[cR, 1.2, cF]} s={[0.1, 2.4, 0.1]} m={ms.post} cast={false} />
            <Anchor id="cold" reg={reg} position={[(cL + cR) / 2, 2.8, cF]} />
          </group>
        )}

        <group>
          <Bx p={[4.6, 0.175, -0.9]} s={[2.2, 0.35, 3.8]} m={ms.dock} />
          {Array.from({ length: dockBoxes }, (_, i) => (
            <DropBox key={i} p={[4.05 + (i % 2) * 0.62, 0.55, -2.3 + Math.floor(i / 2) * 0.75]} s={[0.46, 0.4, 0.46]} m={ms.carton} delay={0.4 + i * 0.07} />
          ))}
          <Anchor id="dock" reg={reg} position={[4.6, 1.6, -2.4]} />
          <Truck mode={mode} />
        </group>

        <Forklift p={[4.8, 0, 3.7]} />

        {festival && (
          <group>
            {([xmin + 0.5, 3.4] as const).flatMap((x) => ([zmin + 0.4, zmax - 0.4] as const).map((z) => <Bx key={`${x}${z}`} p={[x, 1.85, z]} s={[0.08, 3.7, 0.08]} m={ms.post} />))}
            {([xmin + 0.5, 3.4] as const).map((x) => <Bx key={x} p={[x, 3.7, cz]} s={[0.08, 0.08, D - 0.8]} m={ms.post} />)}
            {[zmin + 1.2, cz, zmax - 1.2].map((z, i) => <StringLights key={z} x0={xmin + 0.5} x1={3.4} z={z} phase={i * 1.7} />)}
          </group>
        )}
      </group>
    </group>
  );
}

function Rig({ cx, cz, span }: { cx: number; cz: number; span: number }) {
  const { size } = useThree();
  const zoom = Math.min(size.width / (span * 0.707 + 0.8), size.height / (span * 0.408 + 3.2));
  return <OrthographicCamera makeDefault position={[cx + 30, 30, cz + 30]} zoom={zoom} near={-100} far={200} onUpdate={(c) => c.lookAt(cx, 0.8, cz)} />;
}

export default function WarehouseScene(props: SceneProps) {
  const { cx, cz, W, D } = extents(props.skus);
  return (
    <Canvas flat shadows="percentage" dpr={[1, 1.75]} gl={{ antialias: true, alpha: true }} onPointerMissed={() => { document.body.style.cursor = ""; }}>
      <Rig cx={cx} cz={cz} span={W + D} />
      <ambientLight intensity={1.5} color="#FFF4E6" />
      <hemisphereLight args={["#FFF8EC", "#E9DFCC", 0.8]} />
      <directionalLight position={[10, 18, 7]} intensity={1.5} color="#FFE9CC" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-radius={5}
        shadow-camera-left={-20} shadow-camera-right={20} shadow-camera-top={16} shadow-camera-bottom={-16} shadow-camera-near={1} shadow-camera-far={60} />
      <Projector reg={props.reg} els={props.els} />
      <World {...props} />
    </Canvas>
  );
}
