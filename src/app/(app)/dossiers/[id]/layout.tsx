import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LockKeeper } from "./lock-keeper";

/**
 * De vergrendeling wordt hier, op dossierniveau, vastgehouden. Zo blijft hij
 * staan als je binnen het dossier naar een andere pagina gaat (bijvoorbeeld het
 * controleverslag van een import) en wordt hij pas vrijgegeven als je het
 * dossier verlaat.
 */
export default async function DossierLayout({ children, params }: LayoutProps<"/dossiers/[id]">) {
  const { id } = await params;
  const user = await getCurrentUser();
  let holds = false;
  if (user.canEdit) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("acquire_dossier_lock", { p_dossier_id: id });
    holds = (data as { acquired: boolean }[] | null)?.[0]?.acquired === true;
  }
  return (
    <>
      {holds ? <LockKeeper dossierId={id} /> : null}
      {children}
    </>
  );
}
