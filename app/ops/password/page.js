import { redirect } from "next/navigation";
import { getOpsAdmin } from "@/lib/ops";
import { AuthFrame } from "@/components/auth-frame";
import { ChangePasswordForm } from "@/components/sign-in-form";

export const metadata = { title: "Ops password", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function OpsPasswordPage() {
  const admin = await getOpsAdmin();
  if (!admin) redirect("/ops/session-ended");
  return (
    <AuthFrame product="Ops" eyebrow="Estiq Ops" headline={["Secure", "your access."]} points={["Changing it signs out other devices", "5 wrong attempts lock for 15 minutes", "Sessions last 12 hours"]}>
      <ChangePasswordForm endpoint="/ops/password" home="/ops" forced={admin.mustChangePassword} />
    </AuthFrame>
  );
}
