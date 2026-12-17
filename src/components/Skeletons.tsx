import { useTranslations } from "next-intl";

/** Grey placeholders in the shape of each page, shown by the loading.tsx files while the page loads. */

const Block = ({ className = "" }: { className?: string }) => <div className={`rounded-md bg-stone-300/60 ${className}`} />;
const times = (n: number) => Array.from({ length: n }, (_, i) => i);

function Loading({ className, children }: { className: string; children: React.ReactNode }) {
  const t = useTranslations("home");
  return (
    <div role="status" className={`skeleton ${className}`}>
      <span className="sr-only">{t("loading")}</span>
      {children}
    </div>
  );
}

function ProductCards({ count, className }: { count: number; className: string }) {
  return (
    <div className={`grid ${className}`}>
      {times(count).map((i) => (
        <div key={i} className="overflow-hidden rounded-xl border border-stone-200 bg-white">
          <div className="aspect-square bg-stone-200/70" />
          <div className="space-y-2 p-3">
            <Block className="h-3.5" />
            <Block className="h-3.5 w-2/3" />
            <Block className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Results() {
  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <div className="h-12 w-full shrink-0 rounded-xl border border-stone-200 bg-white p-4 lg:h-[32rem] lg:w-64">
        <Block className="h-4 w-20" />
        <div className="mt-6 hidden space-y-4 lg:block">
          {times(10).map((i) => (
            <Block key={i} className="h-4" />
          ))}
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Block className="h-4 w-32" />
          <Block className="h-8 w-40" />
        </div>
        <ProductCards count={10} className="grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" />
      </div>
    </div>
  );
}

function ShopCards({ count }: { count: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {times(count).map((i) => (
        <div key={i} className="rounded-2xl border border-stone-200 bg-white p-4">
          <div className="mb-3 flex items-center gap-3">
            <Block className="h-10 w-10 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Block className="h-4 w-1/2" />
              <Block className="h-3 w-1/3" />
            </div>
          </div>
          <ProductCards count={4} className="grid-cols-2 gap-2" />
        </div>
      ))}
    </div>
  );
}

export function SearchSkeleton() {
  return (
    <Loading className="">
      <Results />
    </Loading>
  );
}

export function CategorySkeleton() {
  return (
    <Loading className="space-y-5">
      <div className="flex items-center gap-3">
        <Block className="h-11 w-11 rounded-xl" />
        <Block className="h-7 w-56" />
      </div>
      <Results />
    </Loading>
  );
}

export function ShopSkeleton() {
  return (
    <Loading className="space-y-6">
      <div className="flex items-center gap-4 rounded-2xl border border-stone-200 bg-white p-5">
        <Block className="h-14 w-14 rounded-lg" />
        <div className="flex-1 space-y-2">
          <Block className="h-7 w-48 max-w-full" />
          <Block className="h-4 w-32" />
        </div>
      </div>
      <Results />
    </Loading>
  );
}

export function ShopsSkeleton() {
  return (
    <Loading className="space-y-5">
      <div className="space-y-2">
        <Block className="h-7 w-48" />
        <Block className="h-4 w-32" />
      </div>
      <Block className="h-8 w-80 max-w-full rounded-full" />
      <ShopCards count={6} />
    </Loading>
  );
}

export function HomeSkeleton() {
  return (
    <Loading className="space-y-12">
      <div className="rounded-3xl bg-ink px-6 py-12 md:px-12 md:py-16">
        <div className="h-9 max-w-md rounded-md bg-white/15" />
        <div className="mt-3 h-5 w-48 rounded-md bg-white/15" />
        <div className="mt-6 h-[3.25rem] max-w-2xl rounded-xl bg-white/15" />
      </div>
      <div>
        <Block className="mb-4 h-7 w-40" />
        <div className="grid auto-rows-[7.5rem] grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {times(12).map((i) => (
            <div key={i} className="rounded-xl border border-stone-200 bg-white p-4">
              <Block className="h-10 w-10 rounded-xl" />
            </div>
          ))}
        </div>
      </div>
      <ShopCards count={3} />
    </Loading>
  );
}
