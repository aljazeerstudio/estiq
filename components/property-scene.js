"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { resolveLayout } from "@/lib/layouts";
import { label, levelName, PARKING_STATUSES, PARKING_TYPES, UNIT_STATUSES } from "@/lib/realestate";
import { money } from "@/lib/format";

// A live 3D "digital twin" of a project, generated from its real units. Each unit is a block coloured
// by availability; towers, villas or plots are laid out according to the project's chosen layout.
// Plain three.js: instanced meshes for units (one draw call), merged edge lines for the architectural
// outline, fog, drifting particles, orbit + hover + click. Colours come from the theme's CSS tokens.

const STATUS_VAR = { available: "--c1", booked: "--c2", sold: "--c3", hold: "--c4", blocked: "--c0" };

function readTheme() {
  const css = getComputedStyle(document.documentElement);
  const get = (v) => new THREE.Color(css.getPropertyValue(v).trim() || "#888");
  return {
    dark: document.documentElement.classList.contains("dark"),
    bg: get("--bg"),
    surface: get("--surface"),
    ink: get("--ink"),
    ink3: get("--ink-3"),
    accent: get("--accent"),
    status: Object.fromEntries(Object.entries(STATUS_VAR).map(([k, v]) => [k, get(v)])),
  };
}

const easeOut = (t) => 1 - Math.pow(1 - t, 4);

// ---------- Layout: where each unit sits ----------

function groupTowers(units) {
  const towers = new Map();
  for (const u of units) {
    const key = u.tower || "";
    if (!towers.has(key)) towers.set(key, new Map());
    const floors = towers.get(key);
    if (!floors.has(u.floor)) floors.set(u.floor, []);
    floors.get(u.floor).push(u);
  }
  return [...towers.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

const BAY_W = 0.78;
const BAY_D = 1.55;
const AISLE = 1.2;

/**
 * Lays parking bays out on each level inside a footprint: rows of bays facing each other across
 * driving aisles. Returns the bays and, per level, the area they actually need (to size basements).
 */
function placeBays(slots, foot, floorH) {
  const bays = [];
  const needs = {};
  const byLevel = new Map();
  for (const s of slots) {
    if (!byLevel.has(s.level)) byLevel.set(s.level, []);
    byLevel.get(s.level).push(s);
  }
  const width = foot.x1 - foot.x0;
  const perRow = Math.max(4, Math.floor((width - 0.6) / (BAY_W + 0.08)));
  for (const [level, list] of byLevel) {
    const sorted = [...list].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
    const rows = Math.ceil(sorted.length / perRow);
    sorted.forEach((s, i) => {
      const row = Math.floor(i / perRow);
      const col = i % perRow;
      // Rows pair up back to back; each pair is followed by an aisle.
      const z = foot.z0 + 0.4 + row * BAY_D + Math.floor((row + 1) / 2) * AISLE + BAY_D / 2;
      const x = foot.x0 + 0.4 + col * (BAY_W + 0.08) + BAY_W / 2;
      bays.push({ slot: s, x, y: level * floorH, z, w: BAY_W, d: BAY_D * 0.92 });
    });
    needs[level] = { depth: 0.8 + rows * BAY_D + Math.floor(rows / 2) * AISLE + (rows % 2 ? AISLE : 0), width };
  }
  return { bays, needs };
}

/** Returns { cells: [{ unit, x, y, z, w, h, d, roof? }], bays: [...], extras: [{ kind, ... }] } */
function buildLayout(units, layout, parking = []) {
  const cells = [];
  const extras = [];
  const type = layout.type;
  const basements = Math.max(0, Number(layout.basements ?? 0), ...parking.map((s) => (s.level < 0 ? -s.level : 0)));

  if (["highrise", "midrise", "commercial"].includes(type)) {
    const FLOOR = type === "highrise" ? 1.05 : 1.2;
    const W = 1.7;
    const D = 1.5;
    let cursor = 0;
    for (const [tower, floors] of groupTowers(units)) {
      const perFloor = Math.max(...[...floors.values()].map((l) => l.length));
      const perSide = Math.ceil(perFloor / 2);
      const width = perSide * W;
      const depth = 2 * D + 1.4; // two rows of units around a core
      const podium = Math.max(0, Number(layout.podiumFloors ?? 0));
      const minFloor = Math.min(...floors.keys());
      for (const [floor, list] of floors) {
        const sorted = [...list].sort((a, b) => a.unitNo.localeCompare(b.unitNo, undefined, { numeric: true }));
        const level = floor - minFloor;
        const isPodium = type === "commercial" && level < podium;
        const spread = isPodium ? 1.35 : 1;
        sorted.forEach((u, i) => {
          const row = i < perSide ? 0 : 1;
          const col = row === 0 ? i : i - perSide;
          const x = cursor + (col + 0.5) * W * spread - (isPodium ? (width * (spread - 1)) / 2 : 0);
          const z = row === 0 ? -D / 2 - 0.7 : D / 2 + 0.7;
          cells.push({ unit: u, x, y: level * FLOOR + FLOOR / 2 + (podium && type !== "commercial" ? podium * FLOOR : 0), z: z * (isPodium ? 1.25 : 1), w: W * spread * 0.94, h: FLOOR * 0.86, d: D * (isPodium ? 1.25 : 1) * 0.94 });
        });
      }
      const levels = floors.size + (type !== "commercial" ? podium : 0);
      extras.push({ kind: "shell", x: cursor + width / 2, y: (levels * FLOOR) / 2, z: 0, w: width + 0.5, h: levels * FLOOR + 0.3, d: depth + 0.6 });
      extras.push({ kind: "core", x: cursor + width / 2, y: (levels * FLOOR + 1.2) / 2 - basements * FLOOR / 2, z: 0, w: Math.min(width * 0.35, 2.2), h: levels * FLOOR + 1.2 + basements * FLOOR, d: 1.1 });
      // Parking on the ground / podium decks leaves those floors open (stilts), not solid.
      const openPodium = parking.some((s) => s.level >= 0 && s.level < podium);
      if (podium && type !== "commercial") extras.push({ kind: openPodium ? "stilt" : "podium", x: cursor + width / 2, y: (podium * FLOOR) / 2, z: 0, w: width + 3, h: podium * FLOOR, d: depth + 3 });
      extras.push({ kind: "label", text: tower ? `Tower ${tower}` : "", x: cursor + width / 2, y: levels * FLOOR + 2.2, z: 0 });
      cursor += width + (type === "highrise" ? 7 : 5);
    }
    const siteEnd = cursor - (type === "highrise" ? 7 : 5);
    // The site footprint: every tower plus the podium margin.
    const foot = { x0: -1.5, x1: siteEnd + 1.5, z0: -(2 * D + 1.4) / 2 - 1.5, z1: (2 * D + 1.4) / 2 + 1.5 };
    const { bays, needs } = placeBays(parking, foot, FLOOR);
    // Basements: as deep as the deepest level with parking needs, never smaller than the site.
    for (let b = 1; b <= basements; b++) {
      const need = needs[-b];
      const z1 = Math.max(foot.z1, need ? foot.z0 + need.depth + 0.8 : foot.z1);
      extras.push({ kind: "basement", level: -b, x: (foot.x0 + foot.x1) / 2, y: -(b - 0.5) * FLOOR, z: (foot.z0 + z1) / 2, w: foot.x1 - foot.x0, h: FLOOR, d: z1 - foot.z0 });
    }
    // Ground parking that overflows the stilts spills into an open lot.
    if (needs[0] && foot.z0 + needs[0].depth > foot.z1) extras.push({ kind: "lot", x: (foot.x0 + foot.x1) / 2, z: (foot.z0 + foot.z0 + needs[0].depth) / 2, w: foot.x1 - foot.x0, d: needs[0].depth });
    extras.push({ kind: "ground", size: Math.max(40, cursor * 1.8), hollow: basements > 0 });
    return { cells, bays, extras, basements, floorH: FLOOR };
  }

  // Villas, gated community, plots: a masterplan grid.
  const sorted = [...units].sort((a, b) => (a.tower + a.unitNo).localeCompare(b.tower + b.unitNo, undefined, { numeric: true }));
  const n = sorted.length;
  const cols = layout.columns || Math.max(2, Math.ceil(Math.sqrt(n * 1.6)));
  const plot = type === "plots";
  const GAP = plot ? 3.9 : 5.2;
  const ROAD = plot ? 2.2 : 3;
  sorted.forEach((u, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const x = c * GAP;
    const z = r * GAP + Math.floor(r / 2) * ROAD;
    if (plot) cells.push({ unit: u, x, y: 0.09, z, w: GAP * 0.88, h: 0.18, d: GAP * 0.88 });
    else cells.push({ unit: u, x, y: 1.05, z, w: 3, h: 2.1, d: 3.3, roof: true });
  });
  const rows = Math.ceil(n / cols);
  const spanX = (cols - 1) * GAP;
  const spanZ = (rows - 1) * GAP + Math.floor((rows - 1) / 2) * ROAD;
  for (let r = 1; r < rows; r += 2) {
    const z = r * GAP + Math.floor(r / 2) * ROAD + GAP / 2 + ROAD / 2 - 0.2;
    extras.push({ kind: "road", x: spanX / 2, z, w: spanX + GAP * 2, d: ROAD * 0.8 });
  }
  extras.push({ kind: "road", x: spanX + GAP + 0.6, z: spanZ / 2, w: ROAD * 0.8, d: spanZ + GAP * 2 });
  if (type === "gated") {
    const pad = GAP * 1.4;
    extras.push({ kind: "wall", x0: -pad, x1: spanX + pad + GAP, z0: -pad, z1: spanZ + pad });
    extras.push({ kind: "clubhouse", x: -pad + 3.2, z: spanZ + pad - 4 });
    extras.push({ kind: "pool", x: -pad + 3.2, z: spanZ + pad - 9 });
  }
  // Parking for villas and plots: a basement under the site, or an open lot in front of it.
  const foot = { x0: -GAP / 2, x1: spanX + GAP / 2, z0: -GAP / 2, z1: spanZ + GAP / 2 };
  const ground = parking.filter((s) => s.level >= 0).map((s) => ({ ...s, level: 0 }));
  const below = parking.filter((s) => s.level < 0);
  const lotFoot = { ...foot, z0: spanZ + GAP * 1.6, z1: spanZ + GAP * 1.6 + 6 };
  const lot = placeBays(ground, lotFoot, 2.2);
  const under = placeBays(below, foot, 2.2);
  if (ground.length) extras.push({ kind: "lot", x: (lotFoot.x0 + lotFoot.x1) / 2, z: lotFoot.z0 + lot.needs[0].depth / 2, w: lotFoot.x1 - lotFoot.x0, d: lot.needs[0].depth });
  for (let b = 1; b <= basements; b++) {
    const need = under.needs[-b];
    const z1 = Math.max(foot.z1, need ? foot.z0 + need.depth + 0.8 : foot.z1);
    extras.push({ kind: "basement", level: -b, x: (foot.x0 + foot.x1) / 2, y: -(b - 0.5) * 2.2, z: (foot.z0 + z1) / 2, w: foot.x1 - foot.x0, h: 2.2, d: z1 - foot.z0 });
  }
  extras.push({ kind: "ground", size: Math.max(50, Math.max(spanX, spanZ) * 2.6), hollow: basements > 0 });
  return { cells, bays: [...lot.bays, ...under.bays], extras, basements, floorH: 2.2 };
}

// ---------- Scene ----------

export function PropertyScene({ units, parking, project, floor = null, onSelect, compact = false, className, height = 520 }) {
  const mount = useRef(null);
  const tip = useRef(null);
  const api = useRef({});
  // This component only renders in the browser (loaded with ssr: false), so WebGL can be probed once.
  const [failed] = useState(() => {
    try {
      return !document.createElement("canvas").getContext("webgl2");
    } catch {
      return true;
    }
  });
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const el = mount.current;
    if (!el || !units?.length || failed) return;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";

    const layout = resolveLayout(project, units);
    const { cells, bays, extras, basements } = buildLayout(units, layout, parking ?? []);
    let theme = readTheme();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(compact ? 32 : 36, 1, 0.1, 2000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    // With basements the camera may dip lower to look under the (translucent) ground.
    controls.maxPolarAngle = Math.PI * (basements ? 0.56 : 0.47);
    controls.minPolarAngle = Math.PI * 0.12;
    controls.autoRotate = !reduce;
    controls.autoRotateSpeed = compact ? 0.6 : 0.35;
    controls.enableZoom = !compact;
    controls.enablePan = !compact;

    // Lights: soft sky + a key light; no shadows (cheap, and the edges carry the form).
    const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.1);
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(30, 60, 20);
    const rim = new THREE.DirectionalLight(0xffffff, 0.5);
    rim.position.set(-40, 20, -30);
    scene.add(hemi, key, rim);

    // Bounds and framing
    const box = new THREE.Box3();
    for (const c of cells) box.expandByPoint(new THREE.Vector3(c.x, c.y + c.h, c.z)).expandByPoint(new THREE.Vector3(c.x, 0, c.z));
    for (const b of bays) box.expandByPoint(new THREE.Vector3(b.x, b.y, b.z));
    for (const e of extras) if (e.kind === "basement") box.expandByPoint(new THREE.Vector3(e.x, e.y - e.h / 2, e.z));
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.y * 1.1, size.z, 8);
    controls.target.set(center.x, Math.max(box.min.y + size.y * 0.42, basements ? 0 : 1.5), center.z);
    const dist = radius * (compact ? 1.9 : 1.75);
    camera.position.set(center.x + dist * 0.75, Math.max(size.y * 0.75, radius * 0.6), center.z + dist * 0.9);
    controls.minDistance = radius * 0.5;
    controls.maxDistance = radius * 4;
    scene.fog = new THREE.Fog(theme.bg, dist * 0.9, dist * 3.2);

    const disposables = [];
    const track = (o) => (disposables.push(o), o);

    // Ground: a plane and a faint grid that fades into the fog.
    const groundSize = extras.find((e) => e.kind === "ground")?.size ?? 60;
    // Over basements the ground is see-through, so the levels below stay visible.
    const ground = new THREE.Mesh(
      track(new THREE.PlaneGeometry(groundSize * 3, groundSize * 3)),
      track(new THREE.MeshStandardMaterial({ color: theme.surface, roughness: 1, transparent: basements > 0, opacity: basements > 0 ? 0.5 : 1, depthWrite: basements === 0 }))
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(center.x, -0.01, center.z);
    scene.add(ground);
    const grid = new THREE.GridHelper(groundSize * 3, Math.round(groundSize * 1.5), theme.ink3, theme.ink3);
    grid.material.transparent = true;
    grid.material.opacity = theme.dark ? 0.08 : 0.1;
    grid.position.set(center.x, 0, center.z);
    track(grid.geometry);
    track(grid.material);
    scene.add(grid);

    // Units: one instanced mesh.
    const unitGeo = track(new THREE.BoxGeometry(1, 1, 1));
    unitGeo.translate(0, 0.5, 0); // grow from the floor up
    const unitMat = track(new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.08, transparent: true, opacity: 0.94 }));
    const mesh = new THREE.InstancedMesh(unitGeo, unitMat, cells.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);

    // Pitched roofs for villas.
    let roofs = null;
    const roofCells = cells.filter((c) => c.roof);
    if (roofCells.length) {
      const roofGeo = track(new THREE.ConeGeometry(0.75, 0.55, 4, 1));
      roofGeo.rotateY(Math.PI / 4);
      roofGeo.translate(0, 0.275, 0);
      roofs = new THREE.InstancedMesh(roofGeo, track(new THREE.MeshStandardMaterial({ roughness: 0.7 })), roofCells.length);
      scene.add(roofs);
    }

    // Architectural edges: every unit's box outline merged into one line set.
    const edgeTemplate = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    const tpl = edgeTemplate.attributes.position.array;
    const edgePos = new Float32Array(cells.length * tpl.length);
    const edgeGeo = track(new THREE.BufferGeometry());
    edgeGeo.setAttribute("position", new THREE.BufferAttribute(edgePos, 3));
    const edgeMat = track(new THREE.LineBasicMaterial({ transparent: true }));
    const edges = new THREE.LineSegments(edgeGeo, edgeMat);
    scene.add(edges);
    edgeTemplate.dispose();

    // Context: glass shells, cores, podiums, roads, walls, clubhouse.
    const glassMat = track(new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.06, roughness: 0.1, metalness: 0, depthWrite: false }));
    const solidMat = track(new THREE.MeshStandardMaterial({ roughness: 0.9 }));
    const roadMat = track(new THREE.MeshStandardMaterial({ roughness: 1 }));
    const poolMat = track(new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.85 }));
    const lineMat = track(new THREE.LineBasicMaterial({ transparent: true }));
    const slabMat = track(new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }));
    const context = new THREE.Group();
    const addBox = (w, h, d, x, y, z, mat, outline = true) => {
      const g = track(new THREE.BoxGeometry(w, h, d));
      const m = new THREE.Mesh(g, mat);
      m.position.set(x, y, z);
      context.add(m);
      if (outline) {
        const l = new THREE.LineSegments(track(new THREE.EdgesGeometry(g)), lineMat);
        l.position.copy(m.position);
        context.add(l);
      }
      return m;
    };
    for (const e of extras) {
      if (e.kind === "shell") addBox(e.w, e.h, e.d, e.x, e.y, e.z, glassMat);
      if (e.kind === "core") addBox(e.w, e.h, e.d, e.x, e.y, e.z, solidMat, false);
      if (e.kind === "podium") addBox(e.w, e.h, e.d, e.x, e.y, e.z, solidMat);
      if (e.kind === "stilt") {
        // Open ground / podium parking: glass volume, a slab on top and columns at the corners.
        addBox(e.w, e.h, e.d, e.x, e.y, e.z, glassMat);
        addBox(e.w, 0.12, e.d, e.x, e.y + e.h / 2 - 0.06, e.z, solidMat);
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) addBox(0.25, e.h, 0.25, e.x + sx * (e.w / 2 - 0.3), e.y, e.z + sz * (e.d / 2 - 0.3), solidMat, false);
      }
      if (e.kind === "basement") {
        addBox(e.w, e.h, e.d, e.x, e.y, e.z, glassMat);
        addBox(e.w, 0.1, e.d, e.x, e.y - e.h / 2 + 0.05, e.z, slabMat, false);
      }
      if (e.kind === "lot") addBox(e.w, 0.04, e.d, e.x, 0.02, e.z, roadMat, false);
      if (e.kind === "road") addBox(e.w, 0.04, e.d, e.x, 0.02, e.z, roadMat, false);
      if (e.kind === "clubhouse") addBox(5, 2.6, 3.4, e.x, 1.3, e.z, solidMat);
      if (e.kind === "pool") addBox(5, 0.08, 3, e.x, 0.05, e.z, poolMat, false);
      if (e.kind === "wall") {
        const h = 1.1;
        const t = 0.25;
        const lenX = e.x1 - e.x0;
        const lenZ = e.z1 - e.z0;
        addBox(lenX, h, t, e.x0 + lenX / 2, h / 2, e.z0, solidMat);
        addBox(t, h, lenZ, e.x0, h / 2, e.z0 + lenZ / 2, solidMat);
        addBox(t, h, lenZ, e.x1, h / 2, e.z0 + lenZ / 2, solidMat);
        // Front wall with a gate opening in the middle.
        const gate = 4;
        const side = (lenX - gate) / 2;
        addBox(side, h, t, e.x0 + side / 2, h / 2, e.z1, solidMat);
        addBox(side, h, t, e.x1 - side / 2, h / 2, e.z1, solidMat);
      }
    }
    scene.add(context);

    // Parking bays: one instanced mesh. Free bays are painted outlines on the floor; an allotted bay
    // carries a parked car block. Colours: available = slot 1, allotted = slot 2, blocked = neutral.
    const BAY_COLOR = { available: "available", allotted: "booked", blocked: "blocked" };
    let bayMesh = null;
    if (bays.length) {
      const g = track(new THREE.BoxGeometry(1, 1, 1));
      g.translate(0, 0.5, 0);
      bayMesh = new THREE.InstancedMesh(g, track(new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 })), bays.length);
      scene.add(bayMesh);
    }

    // Particles drifting upward through the scene, accent-tinted.
    const P = compact ? 160 : 360;
    const pPos = new Float32Array(P * 3);
    const pSpeed = new Float32Array(P);
    const spread = radius * 1.6;
    for (let i = 0; i < P; i++) {
      pPos[i * 3] = center.x + (Math.random() - 0.5) * spread;
      pPos[i * 3 + 1] = Math.random() * (size.y + 12);
      pPos[i * 3 + 2] = center.z + (Math.random() - 0.5) * spread;
      pSpeed[i] = 0.004 + Math.random() * 0.012;
    }
    const pGeo = track(new THREE.BufferGeometry());
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pMat = track(new THREE.PointsMaterial({ size: 0.09, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    const points = new THREE.Points(pGeo, pMat);
    scene.add(points);

    // ---------- Colours (theme-aware) ----------
    let hovered = -1;
    let isolate = floor;
    const tmpColor = new THREE.Color();
    function paint() {
      theme = readTheme();
      scene.fog.color.copy(theme.bg);
      ground.material.color.copy(theme.bg).lerp(theme.surface, 0.5);
      grid.material.color.copy(theme.ink3);
      edgeMat.color.copy(theme.ink);
      edgeMat.opacity = theme.dark ? 0.32 : 0.38;
      lineMat.color.copy(theme.ink);
      lineMat.opacity = theme.dark ? 0.22 : 0.28;
      glassMat.color.copy(theme.dark ? theme.accent : theme.ink3);
      solidMat.color.copy(theme.surface).lerp(theme.ink3, theme.dark ? 0.25 : 0.18);
      roadMat.color.copy(theme.bg).lerp(theme.ink, theme.dark ? 0.06 : 0.12);
      poolMat.color.copy(theme.accent);
      pMat.color.copy(theme.accent);
      pMat.blending = theme.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      pMat.opacity = theme.dark ? 0.55 : 0.35;
      hemi.color.set(0xffffff);
      hemi.groundColor.copy(theme.bg);
      cells.forEach((c, i) => {
        tmpColor.copy(theme.status[c.unit.status] ?? theme.ink3);
        const dimmed = isolate !== null && c.unit.floor !== isolate;
        if (dimmed) tmpColor.lerp(theme.bg, 0.86);
        if (i === hovered) tmpColor.lerp(theme.dark ? new THREE.Color(1, 1, 1) : theme.ink, 0.45);
        mesh.setColorAt(i, tmpColor);
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (roofs) {
        roofCells.forEach((c, i) => {
          tmpColor.copy(theme.surface).lerp(theme.ink, theme.dark ? 0.15 : 0.55);
          if (isolate !== null && c.unit.floor !== isolate) tmpColor.lerp(theme.bg, 0.8);
          roofs.setColorAt(i, tmpColor);
        });
        if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;
      }
      slabMat.color.copy(theme.surface).lerp(theme.ink3, theme.dark ? 0.2 : 0.3);
      if (bayMesh) {
        bays.forEach((b, i) => {
          tmpColor.copy(theme.status[BAY_COLOR[b.slot.status]] ?? theme.ink3);
          if (isolate !== null && b.slot.level !== isolate) tmpColor.lerp(theme.bg, 0.86);
          if (cells.length + i === hovered) tmpColor.lerp(theme.dark ? new THREE.Color(1, 1, 1) : theme.ink, 0.45);
          bayMesh.setColorAt(i, tmpColor);
        });
        if (bayMesh.instanceColor) bayMesh.instanceColor.needsUpdate = true;
      }
    }

    // ---------- Matrices (with the rise-from-ground intro) ----------
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const start = performance.now();
    const order = cells.map((c) => c.y / Math.max(1, size.y) + (Math.abs(c.x - center.x) + Math.abs(c.z - center.z)) / (radius * 4));
    let introDone = reduce;
    function place(now) {
      let pending = false;
      cells.forEach((c, i) => {
        const t = introDone ? 1 : Math.min(1, Math.max(0, (now - start - order[i] * 900) / 900));
        if (t < 1) pending = true;
        const k = easeOut(t);
        const lift = i === hovered ? 0.06 : 0;
        p.set(c.x, c.y - c.h / 2 + lift, c.z);
        s.set(c.w, Math.max(0.0001, c.h * k), c.d);
        m4.compose(p, q, s);
        mesh.setMatrixAt(i, m4);
        for (let j = 0; j < tpl.length; j += 3) {
          edgePos[i * tpl.length + j] = c.x + tpl[j] * c.w;
          edgePos[i * tpl.length + j + 1] = c.y - c.h / 2 + lift + (tpl[j + 1] + 0.5) * c.h * k;
          edgePos[i * tpl.length + j + 2] = c.z + tpl[j + 2] * c.d;
        }
      });
      if (roofs) {
        roofCells.forEach((c, i) => {
          const idx = cells.indexOf(c);
          const t = introDone ? 1 : Math.min(1, Math.max(0, (now - start - order[idx] * 900 - 500) / 700));
          p.set(c.x, c.y + c.h / 2, c.z);
          s.set(c.w * 1.25 * easeOut(t) + 0.0001, 1.6 * easeOut(t) + 0.0001, c.d * 1.1 * easeOut(t) + 0.0001);
          m4.compose(p, q, s);
          roofs.setMatrixAt(i, m4);
        });
        roofs.instanceMatrix.needsUpdate = true;
      }
      mesh.instanceMatrix.needsUpdate = true;
      edgeGeo.attributes.position.needsUpdate = true;
      mesh.computeBoundingSphere();
      if (!pending) introDone = true;
    }

    if (bayMesh) {
      bays.forEach((b, i) => {
        const car = b.slot.status === "allotted";
        p.set(b.x, b.y + 0.02, b.z);
        s.set(car ? b.w * 0.74 : b.w, car ? 0.42 : 0.05, car ? b.d * 0.78 : b.d);
        m4.compose(p, q, s);
        bayMesh.setMatrixAt(i, m4);
      });
      bayMesh.instanceMatrix.needsUpdate = true;
      bayMesh.computeBoundingSphere();
    }

    paint();
    place(performance.now());

    // ---------- Interaction ----------
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerInside = false;
    let downAt = null;
    const onMove = (e) => {
      const r = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      pointerInside = true;
      if (tip.current) {
        tip.current.style.left = `${e.clientX - r.left + 14}px`;
        tip.current.style.top = `${e.clientY - r.top + 14}px`;
      }
    };
    const onLeave = () => {
      pointerInside = false;
      setHover(-1);
    };
    const onDown = (e) => (downAt = [e.clientX, e.clientY]);
    const onUp = (e) => {
      if (!downAt) return;
      const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
      downAt = null;
      if (moved >= 5 || hovered < 0) return;
      if (hovered < cells.length) onSelectRef.current?.(cells[hovered].unit);
      else onSelectRef.current?.({ ...bays[hovered - cells.length].slot, isParking: true });
    };
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerleave", onLeave);
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);
    controls.addEventListener("start", () => (controls.autoRotate = false));

    function setHover(i) {
      if (i === hovered) return;
      hovered = i;
      paint();
      if (introDone) place(performance.now());
      renderer.domElement.style.cursor = i >= 0 ? "pointer" : "grab";
      const t = tip.current;
      if (!t) return;
      if (i < 0) {
        t.style.opacity = "0";
        return;
      }
      const [a, b, c] = t.children;
      if (i >= cells.length) {
        const slot = bays[i - cells.length].slot;
        a.textContent = `Parking ${slot.code} · ${levelName(slot.level)}`;
        b.textContent = `${label(PARKING_TYPES, slot.type)}${slot.bookingNo ? ` · ${slot.bookingNo}` : ""}`;
        c.textContent = `${slot.price ? money(slot.price) + " · " : ""}${label(PARKING_STATUSES, slot.status)}`;
      } else {
        const u = cells[i].unit;
        a.textContent = `${u.tower ? u.tower + "-" : ""}${u.unitNo}${u.floor ? ` · floor ${u.floor}` : ""}`;
        b.textContent = `${u.configuration ?? ""}${u.areaSqft ? ` · ${u.areaSqft} sq ft` : ""}`;
        c.textContent = `${money(u.price)} · ${label(UNIT_STATUSES, u.status)}`;
      }
      t.style.opacity = "1";
    }

    // ---------- Resize & theme ----------
    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    const mo = new MutationObserver(paint);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    // ---------- Loop ----------
    let raf;
    let visible = true;
    const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    io.observe(el);
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (!visible) return;
      controls.update();
      if (!introDone) place(now);
      if (pointerInside) {
        raycaster.setFromCamera(pointer, camera);
        // First hit that isn't dimmed by floor isolation: a unit, or a parking bay (index after the units).
        const hits = raycaster.intersectObjects(bayMesh ? [mesh, bayMesh] : [mesh], false);
        let idx = -1;
        for (const hit of hits) {
          if (hit.instanceId === undefined) continue;
          if (hit.object === mesh) {
            if (isolate === null || cells[hit.instanceId].unit.floor === isolate) idx = hit.instanceId;
          } else if (isolate === null || bays[hit.instanceId].slot.level === isolate) idx = cells.length + hit.instanceId;
          if (idx >= 0) break;
        }
        setHover(idx);
      }
      if (!reduce) {
        const arr = pGeo.attributes.position.array;
        for (let i = 0; i < P; i++) {
          arr[i * 3 + 1] += pSpeed[i];
          if (arr[i * 3 + 1] > size.y + 14) arr[i * 3 + 1] = 0;
        }
        pGeo.attributes.position.needsUpdate = true;
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    api.current = {
      setFloor(f) {
        isolate = f;
        paint();
      },
    };

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      io.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerleave", onLeave);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      mesh.dispose();
      roofs?.dispose();
      bayMesh?.dispose();
      for (const d of disposables) d.dispose?.();
      renderer.dispose();
      renderer.domElement.remove();
    };
    // Rebuild only when the inventory or layout changes; floor isolation is applied live below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [units, parking, project?.layout, project?.type, compact, failed]);

  useEffect(() => {
    api.current.setFloor?.(floor);
  }, [floor]);

  if (failed) {
    return <div className={className} style={{ height }}><p className="flex h-full items-center justify-center text-sm text-ink-3">3D view needs WebGL, which this browser has turned off.</p></div>;
  }

  return (
    <div className={className} style={{ height, position: "relative" }}>
      <div ref={mount} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      <div ref={tip} className="pointer-events-none absolute z-10 border border-line-strong bg-surface px-3 py-2 text-xs opacity-0 transition-opacity duration-150" style={{ minWidth: 150 }}>
        <div className="label text-ink-3" />
        <div className="mt-1" />
        <div className="tabular mt-0.5" />
      </div>
    </div>
  );
}
