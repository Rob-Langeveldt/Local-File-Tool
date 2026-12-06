import Link from "next/link";
import { getCurrentUser, ROLE_LABELS } from "@/lib/auth";
import { signOut } from "@/app/login/actions";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser();
  return (
    <>
      <header className="bg-petrol text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
          <Link href="/" className="text-lg font-bold tracking-widest">
            BORGEN<span className="font-normal">TAX</span>
            <span className="ml-3 text-sm font-normal tracking-normal opacity-80">Local File</span>
          </Link>
          <nav className="flex gap-4 text-sm">
            <Link href="/" className="hover:underline">Dossiers</Link>
            {user.isSuperuser ? (
              <>
                <Link href="/beheer/teksten" className="hover:underline">Tekstbibliotheek</Link>
                <Link href="/beheer/gebruikers" className="hover:underline">Gebruikers</Link>
                <Link href="/beheer/audit" className="hover:underline">Audit-log</Link>
              </>
            ) : null}
          </nav>
          <div className="ml-auto flex items-center gap-4 text-sm">
            <span>
              {user.fullName ?? user.email} <span className="opacity-70">· {ROLE_LABELS[user.role]}</span>
            </span>
            <form action={signOut}>
              <button type="submit" className="rounded border border-white/60 px-3 py-1 hover:bg-white/10">
                Uitloggen
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
    </>
  );
}
