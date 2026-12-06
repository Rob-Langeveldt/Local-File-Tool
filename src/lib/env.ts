function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Omgevingsvariabele ${name} ontbreekt. Zie README.md.`);
  }
  return value;
}

export const supabaseUrl = () =>
  required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);

export const supabasePublishableKey = () =>
  required(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );

export const siteUrl = () =>
  (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

export const ALLOWED_EMAIL_DOMAIN = "borgentax.nl";

export function isAllowedEmail(email: string): boolean {
  return new RegExp(`^[^@\\s]+@${ALLOWED_EMAIL_DOMAIN.replace(".", "\\.")}$`, "i").test(
    email.trim(),
  );
}
