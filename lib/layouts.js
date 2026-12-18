// The physical form of a project, which drives its 3D view. Chosen per project by the workspace.

export const LAYOUTS = [
  { key: "highrise", label: "High-rise towers", hint: "Tall towers, units stacked floor by floor" },
  { key: "midrise", label: "Mid-rise apartments", hint: "Low blocks of 3 to 8 floors" },
  { key: "villas", label: "Villas", hint: "Independent houses in rows" },
  { key: "gated", label: "Gated community", hint: "Villas inside a compound wall with a clubhouse" },
  { key: "plots", label: "Plotted development", hint: "Land parcels with internal roads" },
  { key: "commercial", label: "Commercial / mixed use", hint: "Retail podium with offices above" },
];

/** The layout to draw: the saved one, or a sensible default from the project type and its floors. */
export function resolveLayout(project, units = []) {
  const saved = project?.layout ?? {};
  if (saved.type && LAYOUTS.some((l) => l.key === saved.type)) return { podiumFloors: saved.type === "commercial" ? 2 : 0, columns: null, basements: 0, ...saved };
  const maxFloor = units.reduce((m, u) => Math.max(m, u.floor ?? 0), 0);
  const type =
    project?.type === "villas" ? "gated" : project?.type === "plots" ? "plots" : project?.type === "commercial" ? "commercial" : maxFloor > 8 ? "highrise" : "midrise";
  return { type, podiumFloors: type === "commercial" ? 2 : 0, columns: null, basements: 0 };
}
