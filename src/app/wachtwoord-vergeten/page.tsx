import { AuthShell } from "@/components/ui";
import { ResetForm } from "./reset-form";

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Wachtwoord vergeten">
      <ResetForm />
    </AuthShell>
  );
}
