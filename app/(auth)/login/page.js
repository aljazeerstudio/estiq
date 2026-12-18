import { Suspense } from "react";
import { AuthFrame } from "@/components/auth-frame";
import { SignInForm } from "@/components/sign-in-form";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <AuthFrame
      eyebrow="Workspace sign-in"
      headline={["Every lead.", "Every visit.", "Every unit."]}
      points={["Leads from every portal, scored and assigned", "Site visits, follow-ups and WhatsApp in one place", "Inventory, bookings and collections, live"]}
    >
      <Suspense>
        <SignInForm endpoint="/auth/login" home="/dashboard" passwordPage="/change-password" title="Welcome back" subtitle="Use the email your company admin or Estiq set up for you." />
      </Suspense>
    </AuthFrame>
  );
}
