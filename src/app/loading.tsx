export default function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper">
      <p
        className="animate-pulse font-serif text-2xl tracking-[0.35em] text-line-strong"
        aria-label="Loading"
      >
        ⁂
      </p>
    </div>
  );
}
