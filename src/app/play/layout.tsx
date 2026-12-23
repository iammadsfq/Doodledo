export default function PlayLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-zinc-100">
      <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white sm:border-x sm:border-zinc-200">
        {children}
      </div>
    </div>
  );
}
