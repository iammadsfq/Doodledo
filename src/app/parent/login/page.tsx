"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ParentLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (overrideMode?: "demo") => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/parent/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          overrideMode === "demo"
            ? { mode: "demo" }
            : { mode, email, password },
        ),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Gagal masuk.");
        return;
      }
      router.push("/parent");
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <div className="mb-6 flex items-center justify-between">
        <Link href="/" className="text-sm font-semibold text-zinc-900">
          Doodledo
        </Link>
        <Link href="/play" className="text-xs text-zinc-500 underline">
          Child App
        </Link>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-6">
        <h1 className="text-lg font-semibold text-zinc-900">Parent Portal</h1>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1 text-xs">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`rounded-md py-1.5 font-medium ${
              mode === "login" ? "bg-white text-zinc-900" : "text-zinc-500"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => setMode("signup")}
            className={`rounded-md py-1.5 font-medium ${
              mode === "signup" ? "bg-white text-zinc-900" : "text-zinc-500"
            }`}
          >
            Register
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="mt-4 space-y-3"
        >
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-zinc-900"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-zinc-900"
          />

          {error && <p className="text-xs text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-zinc-900 py-2.5 text-sm font-medium text-white disabled:opacity-40"
          >
            {mode === "login" ? "Login" : "Register"}
          </button>
        </form>

        <div className="mt-4 border-t border-zinc-200 pt-4">
          <button
            type="button"
            disabled={loading}
            onClick={() => submit("demo")}
            className="w-full rounded-lg border border-zinc-300 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
          >
            Demo Mode
          </button>
        </div>
      </div>
    </main>
  );
}
