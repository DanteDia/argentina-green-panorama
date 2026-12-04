// Shown the moment a link is tapped, while the page loads: the click answers at once instead of freezing.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando" className="animate-pulse space-y-4">
      <div className="h-8 w-2/3 rounded-full bg-[var(--line)]" />
      <div className="h-4 w-1/2 rounded-full bg-[var(--line)]" />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card h-28" /><div className="card h-28" /><div className="card h-28" />
      </div>
      <div className="card h-48" />
    </div>
  );
}
