import { Suspense } from "react";
import { AuthFrame } from "@/components/auth-frame";
import { SignInForm } from "@/components/sign-in-form";

export const metadata = { title: "Estiq Ops", robots: { index: false } };

export default function OpsLoginPage() {
  return (
    <AuthFrame product="Ops" eyebrow="Estiq Ops" headline={["Every client.", "Every plan.", "One console."]} points={["Create client workspaces and their admin logins", "Free trials, plans, renewals and MRR", "Follow up every trial that ends"]}>
      <Suspense>
        <SignInForm endpoint="/ops/login" home="/ops" passwordPage="/ops/password" title="Ops console" subtitle="For the Estiq team only." />
      </Suspense>
    </AuthFrame>
  );
}
