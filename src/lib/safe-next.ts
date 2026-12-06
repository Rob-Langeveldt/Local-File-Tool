const ALLOWED = ["/", "/account/wachtwoord"];

/** Alleen interne, bekende doelen; voorkomt open redirects. */
export function safeNext(value: unknown): string {
  return typeof value === "string" && ALLOWED.includes(value) ? value : "/";
}
