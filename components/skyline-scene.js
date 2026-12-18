"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

// An abstract city for the website and sign-in: instanced towers in fog, architectural edges, lit
// windows as points, a few accent towers, drifting particles. The camera eases toward the pointer
// and, with `scroll`, rises and pushes in as the page scrolls.

function palette(forceDark) {
  const css = getComputedStyle(document.documentElement);
  const dark = forceDark || document.documentElement.classList.contains("dark");
  const v = (name, fallback) => new THREE.Color(forceDark ? fallback : css.getPropertyValue(name).trim() || fallback);
  return {
    dark,
    bg: v("--bg", "#08090b"),
    body: dark ? new THREE.Color("#14171d") : new THREE.Color("#e6e5de"),
    edge: dark ? new THREE.Color("#f4f4f0") : new THREE.Color("#08090b"),
    accent: dark ? new THREE.Color("#6de7ff") : v("--accent", "#0a93b3"),
  };
}

// Deterministic randomness so the skyline is the same on every visit.
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

export function SkylineScene({ className, forceDark = false, scroll = false, density = 1 }) {
  const mount = useRef(null);

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    Object.assign(renderer.domElement.style, { width: "100%", height: "100%", display: "block" });

    let pal = palette(forceDark);
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(pal.bg, 0.028);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
    const base = new THREE.Vector3(0, 9, 42);
    camera.position.copy(base);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.2));
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(-20, 40, 30);
    scene.add(key);

    // City blocks on a grid with streets; taller toward the centre.
    const r = rng(11);
    const towers = [];
    const N = Math.round(26 * density);
    for (let gx = -N; gx <= N; gx++) {
      for (let gz = -N; gz <= 6; gz++) {
        if (gx % 4 === 0 || gz % 5 === 0) continue; // streets
        if (r() < 0.35) continue;
        const dist = Math.hypot(gx * 0.8, gz * 1.1 + 6);
        const h = Math.max(1.2, (r() * 9 + 2) * Math.exp(-dist / 16) * 2.4 + r() * 2);
        towers.push({ x: gx * 2.1, z: gz * 2.1 - 8, w: 1.3 + r() * 0.5, d: 1.3 + r() * 0.5, h });
      }
    }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1 });
    const mesh = new THREE.InstancedMesh(geo, mat, towers.length);
    const m4 = new THREE.Matrix4();
    towers.forEach((t, i) => {
      m4.compose(new THREE.Vector3(t.x, 0, t.z), new THREE.Quaternion(), new THREE.Vector3(t.w, t.h, t.d));
      mesh.setMatrixAt(i, m4);
    });
    scene.add(mesh);

    // Edges of every tower in one draw call; the tallest few get the accent.
    const tpl = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)).attributes.position.array;
    const tallest = new Set([...towers.keys()].sort((a, b) => towers[b].h - towers[a].h).slice(0, 4));
    const makeEdges = (filter) => {
      const list = towers.filter((_, i) => filter(i));
      const pos = new Float32Array(list.length * tpl.length);
      list.forEach((t, i) => {
        for (let j = 0; j < tpl.length; j += 3) {
          pos[i * tpl.length + j] = t.x + tpl[j] * t.w;
          pos[i * tpl.length + j + 1] = (tpl[j + 1] + 0.5) * t.h;
          pos[i * tpl.length + j + 2] = t.z + tpl[j + 2] * t.d;
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      return g;
    };
    const edgeMat = new THREE.LineBasicMaterial({ transparent: true });
    const accentMat = new THREE.LineBasicMaterial({ transparent: true });
    const edges = new THREE.LineSegments(makeEdges((i) => !tallest.has(i)), edgeMat);
    const accentEdges = new THREE.LineSegments(makeEdges((i) => tallest.has(i)), accentMat);
    scene.add(edges, accentEdges);

    // Lit windows: points scattered on tower faces.
    const W = Math.round(1400 * density);
    const wPos = new Float32Array(W * 3);
    for (let i = 0; i < W; i++) {
      const t = towers[Math.floor(r() * towers.length)];
      const face = Math.floor(r() * 2);
      wPos[i * 3] = t.x + (face ? (r() - 0.5) * t.w : t.w / 2 + 0.01);
      wPos[i * 3 + 1] = 0.3 + r() * (t.h - 0.5);
      wPos[i * 3 + 2] = t.z + (face ? t.d / 2 + 0.01 : (r() - 0.5) * t.d);
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute("position", new THREE.BufferAttribute(wPos, 3));
    const wMat = new THREE.PointsMaterial({ size: 0.07, transparent: true, depthWrite: false });
    scene.add(new THREE.Points(wGeo, wMat));

    // Drifting dust.
    const P = 500;
    const pPos = new Float32Array(P * 3);
    for (let i = 0; i < P; i++) {
      pPos[i * 3] = (r() - 0.5) * 90;
      pPos[i * 3 + 1] = r() * 30;
      pPos[i * 3 + 2] = (r() - 0.5) * 70;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({ size: 0.06, transparent: true, depthWrite: false });
    const dust = new THREE.Points(pGeo, pMat);
    scene.add(dust);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial());
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    function paint() {
      pal = palette(forceDark);
      scene.fog.color.copy(pal.bg);
      ground.material.color.copy(pal.bg);
      mat.color.copy(pal.body);
      edgeMat.color.copy(pal.edge);
      edgeMat.opacity = pal.dark ? 0.16 : 0.22;
      accentMat.color.copy(pal.accent);
      accentMat.opacity = 0.9;
      wMat.color.copy(pal.dark ? new THREE.Color("#f4f4f0") : pal.accent);
      wMat.opacity = pal.dark ? 0.55 : 0.4;
      wMat.blending = pal.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      pMat.color.copy(pal.accent);
      pMat.opacity = pal.dark ? 0.6 : 0.35;
    }
    paint();
    const mo = new MutationObserver(paint);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e) => {
      mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove);

    let raf;
    let visible = true;
    const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    io.observe(el);
    const t0 = performance.now();
    const look = new THREE.Vector3(0, 4, -6);
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (!visible) return;
      const t = (now - t0) / 1000;
      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;
      const progress = scroll ? Math.min(1, window.scrollY / Math.max(1, window.innerHeight)) : 0;
      // Intro: the camera settles from high above over the first seconds.
      const intro = reduce ? 1 : 1 - Math.pow(1 - Math.min(1, t / 3.2), 4);
      camera.position.set(
        base.x + mouse.x * 4 + (reduce ? 0 : Math.sin(t * 0.08) * 3),
        base.y + (1 - intro) * 18 - mouse.y * 2 + progress * 10,
        base.z - progress * 16 + (1 - intro) * 10
      );
      camera.lookAt(look.x, look.y + progress * 2, look.z);
      if (!reduce) {
        const arr = pGeo.attributes.position.array;
        for (let i = 0; i < P; i++) {
          arr[i * 3 + 1] += 0.012;
          if (arr[i * 3 + 1] > 30) arr[i * 3 + 1] = 0;
        }
        pGeo.attributes.position.needsUpdate = true;
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      ro.disconnect();
      mo.disconnect();
      io.disconnect();
      [geo, mat, edges.geometry, accentEdges.geometry, edgeMat, accentMat, wGeo, wMat, pGeo, pMat, ground.geometry, ground.material].forEach((d) => d.dispose());
      mesh.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [forceDark, scroll, density]);

  return <div ref={mount} className={className} aria-hidden />;
}
