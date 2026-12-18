"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useApi } from "@/lib/api";
import { LAYOUTS, resolveLayout } from "@/lib/layouts";
import { moneyShort } from "@/lib/format";
import { Legend, SERIES } from "@/components/charts";
import { Index, Tabs } from "@/components/ui";

const PropertyScene = dynamic(() => import("@/components/property-scene").then((m) => m.PropertyScene), {
  ssr: false,
  loading: () => <div className="h-full" />,
});

/** Dashboard panel: the workspace's projects as live 3D twins, one at a time. */
export function Portfolio3D({ projects, currency }) {
  const [active, setActive] = useState(projects[0]?.id);
  const { data: project } = useApi(active ? `/projects/${active}` : null);
  if (!projects.length) return null;
  const units = project?.units ?? [];
  const count = (s) => units.filter((u) => u.status === s).length;
  const layout = project ? resolveLayout(project, units) : null;
  const available = units.filter((u) => u.status === "available");

  return (
    <section className="border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 pt-2.5">
        <Index n={0} className="pb-2.5">
          Portfolio · live 3D
        </Index>
        <Tabs value={active} onChange={setActive} items={projects.map((p) => ({ value: p.id, label: p.name }))} className="border-b-0" />
      </div>
      <div className="grid lg:grid-cols-[1fr_300px]">
        <div className="relative h-[400px] bg-bg">
          {project && project.id === active && units.length > 0 && <PropertyScene key={active} units={units} project={project} compact height={400} onSelect={() => {}} />}
          {project && units.length === 0 && <p className="flex h-full items-center justify-center text-sm text-ink-3">No units in this project yet.</p>}
        </div>
        <div className="flex flex-col justify-between gap-6 border-t border-line p-5 lg:border-l lg:border-t-0">
          {project && (
            <>
              <div>
                <p className="label text-ink-3">{layout && LAYOUTS.find((l) => l.key === layout.type)?.label}</p>
                <p className="font-display mt-3 text-3xl leading-none">{project.name}</p>
                <p className="mt-2 text-sm text-ink-3">{[project.locality, project.city].filter(Boolean).join(", ")}</p>
              </div>
              <div className="space-y-4">
                <div>
                  <p className="font-display tabular text-5xl leading-none">{count("available")}</p>
                  <p className="label mt-2 text-ink-3">of {units.length} units available</p>
                </div>
                <p className="text-sm text-ink-2">{available.length ? `${moneyShort(available.reduce((s, u) => s + u.price, 0), currency)} of stock to sell` : "Sold out"}</p>
                <Legend
                  items={[
                    { label: "Available", value: count("available"), color: SERIES[0] },
                    { label: "Booked", value: count("booked"), color: SERIES[1] },
                    { label: "Sold", value: count("sold"), color: SERIES[2] },
                    { label: "Hold", value: count("hold"), color: SERIES[3] },
                  ]}
                />
              </div>
              <Link href={`/properties/${project.id}`} className="label inline-flex items-center gap-1.5 border-t border-line pt-4 text-ink hover:text-accent-ink">
                Explore units <ArrowUpRight size={12} />
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
