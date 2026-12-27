export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`nyrven-shimmer rounded-sm bg-light-secondary dark:bg-dark-surface-raised ${className}`}
    />
  );
}

export function CardSkeleton() {
  return (
    <div className="rounded-md border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
      <div className="flex items-center justify-between gap-md">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <Skeleton className="mt-lg h-4 w-full" />
      <Skeleton className="mt-sm h-4 w-3/4" />
      <div className="mt-xl flex items-center justify-between">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-8 w-24 rounded" />
      </div>
    </div>
  );
}
