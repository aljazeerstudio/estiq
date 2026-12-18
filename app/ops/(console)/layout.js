import { redirect } from "next/navigation";
import { getOpsAdmin } from "@/lib/ops";
import { OpsShell } from "./shell";

export const dynamic = "force-dynamic";
export const metadata = { title: { default: "Estiq Ops", template: "%s · Estiq Ops" }, robots: { index: false } };

export default async function OpsLayout({ children }) {
  const admin = await getOpsAdmin();
  if (!admin) redirect("/ops/session-ended");
  if (admin.mustChangePassword) redirect("/ops/password");
  return <OpsShell admin={{ id: admin.id, name: admin.name, email: admin.email, role: admin.role }}>{children}</OpsShell>;
}
