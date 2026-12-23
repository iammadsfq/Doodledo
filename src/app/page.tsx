import Link from "next/link";
import { Smartphone, LayoutDashboard } from "lucide-react";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6 py-12">
      <div className="mb-8">
        <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
          Lo-Fi Prototype
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-900">
          Doodledo
        </h1>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/play"
          className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-400"
        >
          <Smartphone className="h-5 w-5 text-zinc-700" />
          <div>
            <div className="font-semibold text-zinc-900">Child App (PWA)</div>
            <div className="mt-0.5 text-xs text-zinc-500">
              Pairing, Scan, AR, Story, Hunt
            </div>
          </div>
        </Link>

        <Link
          href="/parent"
          className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-400"
        >
          <LayoutDashboard className="h-5 w-5 text-zinc-700" />
          <div>
            <div className="font-semibold text-zinc-900">Parent Portal</div>
            <div className="mt-0.5 text-xs text-zinc-500">
              Gallery, Progress, Privacy
            </div>
          </div>
        </Link>
      </div>

      <p className="mt-6 text-xs text-zinc-500">
        Demo Pairing Code: <span className="font-mono font-semibold text-zinc-800">123456</span>
      </p>
    </main>
  );
}
