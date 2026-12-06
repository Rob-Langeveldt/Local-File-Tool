import { AuthShell, Button } from "@/components/ui";
import { confirmEmailLink } from "./actions";

/**
 * Tussenpagina voor links uit uitnodigings- en herstelmails. De link zelf doet
 * niets; pas de knop verbruikt de eenmalige code. Zo kan een virusscanner die
 * de link vooraf opent de uitnodiging niet ongeldig maken.
 */
export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const params = await searchParams;
  const value = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const type = value("type");
  const title = type === "recovery" ? "Nieuw wachtwoord instellen" : "Account activeren";

  return (
    <AuthShell title={title}>
      <form action={confirmEmailLink} className="flex flex-col gap-4">
        <input type="hidden" name="token_hash" value={value("token_hash")} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="next" value={value("next")} />
        <p className="text-sm">Klik op de knop om verder te gaan. Daarna stel je je wachtwoord in.</p>
        <Button type="submit">Doorgaan</Button>
      </form>
    </AuthShell>
  );
}
