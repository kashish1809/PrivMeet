// Loading placeholders in the shape of the Meetings list and the meeting page.

import { Card, Skeleton } from "../ui";

/** Grey rows in the shape of the Meetings list, while the first request runs. */
export function ListSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-2">
      <span className="sr-only">Loading meetings…</span>
      {[0, 1, 2, 3].map((i) => (
        <Card key={i} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
          <Skeleton className="size-9 shrink-0" rounded="rounded-lg" />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-48 max-w-full" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </span>
          <Skeleton className="h-5 w-24 shrink-0" rounded="rounded-full" />
        </Card>
      ))}
    </div>
  );
}

/** The meeting page's shape: header, tabs, the main card and the right column. */
export function DetailSkeleton() {
  return (
    <div role="status" className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <span className="sr-only">Loading meeting…</span>
      <Skeleton className="h-4 w-40" />
      <div className="flex items-center gap-4">
        <Skeleton className="size-12 shrink-0" rounded="rounded-xl" />
        <span className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-6 w-72 max-w-full" />
          <Skeleton className="h-4 w-56 max-w-full" />
        </span>
      </div>
      <Skeleton className="h-9 w-80 max-w-full" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="flex flex-col gap-3 px-5 py-5">
          <Skeleton className="h-4 w-32" />
          {["w-full", "w-11/12", "w-4/5", "w-2/3"].map((width) => (
            <Skeleton key={width} className={`h-3 ${width}`} />
          ))}
        </Card>
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3 px-5 py-5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-3/4" />
          </Card>
          <Card className="flex flex-col gap-3 px-5 py-5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-6 w-full" />
          </Card>
        </div>
      </div>
    </div>
  );
}
