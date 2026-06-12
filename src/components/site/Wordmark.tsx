import Link from "next/link";

export function Wordmark({
  className = "",
  dark = false,
}: {
  className?: string;
  dark?: boolean;
}) {
  return (
    <Link
      href="/"
      className={`font-serif text-xl font-medium tracking-tight ${
        dark ? "text-paper" : "text-ink"
      } ${className}`}
    >
      Be<span className={dark ? "text-rubric-bright" : "text-rubric"}>‑</span>
      ing
    </Link>
  );
}
