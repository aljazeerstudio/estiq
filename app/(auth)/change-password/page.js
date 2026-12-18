import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AuthFrame } from "@/components/auth-frame";
import { ChangePasswordForm } from "@/components/sign-in-form";

export const metadata = { title: "Choose a password" };
export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const ctx = await getCurrentUser();
  if (!ctx) redirect("/session-ended");
  return (
    <AuthFrame eyebrow={ctx.org.name} headline={["One last", "step."]} points={["Temporary passwords expire on first use", "5 wrong attempts lock the account for 15 minutes", "Changing it signs out every other device"]}>
      <ChangePasswordForm endpoint="/auth/password" home="/dashboard" forced={ctx.user.mustChangePassword} />
    </AuthFrame>
  );
}
