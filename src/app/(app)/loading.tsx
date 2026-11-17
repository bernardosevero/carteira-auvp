import { Skeleton } from "@/components/ui/skeleton";
// Also wraps the sibling routes of the (app) group, so the skeleton is generic.

export default function Loading() {
  return (
    <div className="flex flex-col gap-4" aria-busy>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-9 w-48" />
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-20 w-full" />
      ))}
    </div>
  );
}
