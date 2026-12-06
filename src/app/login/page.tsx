import { Alert, AuthShell } from "@/components/ui";
import { LoginForm } from "./login-form";

const MESSAGES: Record<string, string> = {
  geblokkeerd: "Je account is geblokkeerd. Neem contact op met de beheerder.",
  link: "De link is verlopen of ongeldig. Vraag een nieuwe aan.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { melding } = await searchParams;
  const message = typeof melding === "string" ? MESSAGES[melding] : undefined;
  return (
    <AuthShell title="Inloggen">
      <div className="flex flex-col gap-4">
        {message ? <Alert tone="warning">{message}</Alert> : null}
        <LoginForm />
        <p className="text-xs text-gray-500">
          Alleen voor medewerkers van Borgen Tax die door de beheerder zijn uitgenodigd.
        </p>
      </div>
    </AuthShell>
  );
}
