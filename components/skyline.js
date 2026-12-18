"use client";

import dynamic from "next/dynamic";

/** Client-only wrapper so server components can place the WebGL skyline. */
export const Skyline = dynamic(() => import("@/components/skyline-scene").then((m) => m.SkylineScene), { ssr: false });
