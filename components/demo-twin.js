"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { LAYOUTS } from "@/lib/layouts";
import { Legend, SERIES } from "@/components/charts";
import { cx } from "@/lib/cx";

const PropertyScene = dynamic(() => import("@/components/property-scene").then((m) => m.PropertyScene), { ssr: false });

// Sample inventory for the website's live demo (not real data).
function sampleUnits(type) {
  let s = 7;
  const r = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const pick = () => {
    const x = r();
    return x < 0.46 ? "available" : x < 0.72 ? "booked" : x < 0.9 ? "sold" : "hold";
  };
  const units = [];
  if (type === "highrise" || type === "commercial") {
    for (const tower of type === "highrise" ? ["A", "B"] : ["C"]) {
      for (let f = 1; f <= (type === "highrise" ? 16 : 9); f++) {
        for (let n = 1; n <= 4; n++) units.push({ id: `${tower}${f}${n}`, tower, unitNo: `${f}0${n}`, floor: f, configuration: n % 2 ? "3 BHK" : "2 BHK", areaSqft: n % 2 ? 1650 : 1210, price: (n % 2 ? 13800000 : 9600000) + f * 90000, status: pick() });
      }
    }
  } else {
    const count = type === "plots" ? 48 : 30;
    for (let i = 1; i <= count; i++) units.push({ id: `V${i}`, tower: "", unitNo: String(i).padStart(2, "0"), floor: 0, configuration: type === "plots" ? "Plot" : "4 BHK Villa", areaSqft: type === "plots" ? 2400 : 3200, price: type === "plots" ? 7200000 : 31000000, status: pick() });
  }
  return units;
}

const SHOWN = ["highrise", "gated", "plots", "commercial"];

export function DemoTwin() {
  const [type, setType] = useState("highrise");
  const units = useMemo(() => sampleUnits(type), [type]);
  const project = useMemo(() => ({ type: "apartments", layout: { type, podiumFloors: type === "commercial" ? 2 : 1, columns: type === "plots" ? 8 : 6 } }), [type]);
  const count = (st) => units.filter((u) => u.status === st).length;

  return (
    <div className="border border-line">
      <div className="flex flex-wrap border-b border-line">
        {SHOWN.map((k, i) => (
          <button
            key={k}
            onClick={() => setType(k)}
            className={cx("flex-1 border-r border-line px-4 py-3 text-left transition-colors last:border-r-0", type === k ? "bg-surface-2" : "hover:bg-surface-2/60")}
          >
            <span className={cx("label block", type === k ? "text-accent-ink" : "text-ink-3")}>{String(i + 1).padStart(2, "0")}</span>
            <span className="mt-1 block text-sm">{LAYOUTS.find((l) => l.key === k).label}</span>
          </button>
        ))}
      </div>
      <div className="relative bg-bg">
        <PropertyScene key={type} units={units} project={project} height={560} onSelect={() => {}} />
        <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-3">
          <Legend
            className="border border-line bg-surface/85 px-3 py-2 backdrop-blur"
            items={[
              { label: "Available", value: count("available"), color: SERIES[0] },
              { label: "Booked", value: count("booked"), color: SERIES[1] },
              { label: "Sold", value: count("sold"), color: SERIES[2] },
              { label: "Hold", value: count("hold"), color: SERIES[3] },
            ]}
          />
          <span className="label border border-line bg-surface/85 px-3 py-2 text-ink-3 backdrop-blur">Sample project · drag to orbit · hover a unit</span>
        </div>
      </div>
    </div>
  );
}
