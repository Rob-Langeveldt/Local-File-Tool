import type { ComponentProps, ReactNode } from "react";

export function Button({ variant = "primary", className = "", ...props }: ComponentProps<"button"> & { variant?: "primary" | "secondary" | "danger" }) {
  const styles = {
    primary: "bg-petrol text-white hover:bg-petrol-dark",
    secondary: "border border-petrol text-petrol bg-white hover:bg-petrol-light",
    danger: "border border-red-700 text-red-700 bg-white hover:bg-red-50",
  }[variant];
  return (
    <button
      {...props}
      className={`rounded px-4 py-2 text-sm font-semibold disabled:opacity-50 ${styles} ${className}`}
    />
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-semibold">{label}</span>
      {children}
      {hint ? <span className="text-xs text-gray-500">{hint}</span> : null}
    </label>
  );
}

export function Input(props: ComponentProps<"input">) {
  return (
    <input
      {...props}
      className={`rounded border border-gray-300 px-3 py-2 focus:border-petrol focus:outline-none ${props.className ?? ""}`}
    />
  );
}

export function Select(props: ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={`rounded border border-gray-300 bg-white px-3 py-2 focus:border-petrol focus:outline-none ${props.className ?? ""}`}
    />
  );
}

export function Alert({ tone = "info", children }: { tone?: "info" | "warning" | "error" | "success"; children: ReactNode }) {
  const styles = {
    info: "border-petrol bg-petrol-light",
    warning: "border-amber-500 bg-amber-50",
    error: "border-red-700 bg-red-50 text-red-900",
    success: "border-green-700 bg-green-50 text-green-900",
  }[tone];
  return <div role={tone === "error" ? "alert" : "status"} className={`rounded border-l-4 px-4 py-3 text-sm ${styles}`}>{children}</div>;
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="rounded border border-gray-200 bg-white p-6 shadow-sm">
      {title ? <h2 className="mb-4 text-lg font-semibold text-petrol">{title}</h2> : null}
      {children}
    </section>
  );
}

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-md">
        <p className="mb-6 text-center text-xl font-bold tracking-widest text-petrol">
          BORGEN<span className="font-normal text-antraciet">TAX</span>
        </p>
        <Card title={title}>{children}</Card>
      </div>
    </main>
  );
}
