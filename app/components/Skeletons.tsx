import { cn } from "../lib/utils";

function Bone({ className }: { className?: string }) {
	return (
		<div
			aria-hidden="true"
			className={cn("animate-pulse rounded-md bg-surface-soft", className)}
		/>
	);
}

/** Crisp 2px top progress bar shown immediately during any route or filter transition. */
export function TopProgressBar({ active }: { active: boolean }) {
	if (!active) return null;
	return (
		<div
			aria-hidden="true"
			className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2.5px] overflow-hidden bg-accent/15"
		>
			<div className="hf-progress-bar h-full w-full bg-accent" />
		</div>
	);
}

/** Skeleton for the homepage news stream (keeps Spotlight & Sidebar rock-solid on tab switch). */
export function NewsStreamSkeleton({ count = 5 }: { count?: number }) {
	return (
		<div className="space-y-6" role="status" aria-label="Loading">
			<div>
				<div className="mb-2.5 flex items-center gap-2">
					<Bone className="h-3.5 w-24" />
					<Bone className="h-3 w-6" />
				</div>
				<div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
					{Array.from({ length: count }).map((_, idx) => (
						<div key={idx} className="px-5 py-5 sm:px-6">
							<div className="flex items-center gap-2">
								<Bone className="h-4 w-4 rounded-[4px]" />
								<Bone className="h-3.5 w-24" />
								<Bone className="h-3 w-10" />
								<Bone className="ml-auto h-4 w-8 rounded" />
							</div>
							<Bone className="mt-3 h-5 w-[86%]" />
							<Bone className="mt-2.5 h-3.5 w-full" />
							<Bone className="mt-1.5 h-3.5 w-2/3" />
							<div className="mt-3.5 flex items-center gap-3">
								<Bone className="h-3 w-16" />
								<Bone className="h-3 w-14" />
								<Bone className="ml-auto h-3 w-10" />
							</div>
						</div>
					))}
				</div>
			</div>
		</div>
	);
}

/** Skeleton for data tables (/leaderboards, /datasets). */
export function TableSkeleton({ rows = 7 }: { rows?: number }) {
	return (
		<div
			role="status"
			aria-label="Loading"
			className="overflow-hidden rounded-xl border border-border bg-surface"
		>
			<div className="flex items-center gap-4 border-b border-border px-4 py-3">
				<Bone className="h-3 w-28" />
				<Bone className="h-3 w-24" />
				<Bone className="ml-auto h-3 w-14" />
				<Bone className="h-3 w-14" />
				<Bone className="hidden h-3 w-20 sm:block" />
			</div>
			<div className="divide-y divide-border">
				{Array.from({ length: rows }).map((_, idx) => (
					<div key={idx} className="flex items-center gap-4 px-4 py-3.5">
						<Bone className="h-5 w-5 shrink-0 rounded-[5px]" />
						<Bone className="h-4 w-36" />
						<Bone className="h-4 w-28" />
						<Bone className="ml-auto h-4 w-12" />
						<Bone className="h-4 w-16" />
						<Bone className="hidden h-4 w-24 sm:block" />
					</div>
				))}
			</div>
		</div>
	);
}

function PageHeaderSkeleton() {
	return (
		<div className="mb-6 border-b border-border pb-4">
			<div className="flex items-start gap-3.5">
				<Bone className="mt-0.5 h-9 w-9 shrink-0 rounded-lg" />
				<div className="flex-1 space-y-2">
					<Bone className="h-7 w-44" />
					<Bone className="h-4 w-96 max-w-full" />
				</div>
			</div>
		</div>
	);
}

function CardsGridSkeleton({ count = 6 }: { count?: number }) {
	return (
		<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{Array.from({ length: count }).map((_, idx) => (
				<div key={idx} className="rounded-xl border border-border bg-surface p-5">
					<div className="flex items-center justify-between gap-3">
						<div className="flex items-center gap-3">
							<Bone className="h-8 w-8 rounded-lg" />
							<div className="space-y-1.5">
								<Bone className="h-4 w-28" />
								<Bone className="h-3 w-20" />
							</div>
						</div>
						<Bone className="h-5 w-12 rounded" />
					</div>
					<Bone className="mt-4 h-3.5 w-full" />
					<Bone className="mt-2 h-3.5 w-4/5" />
					<div className="mt-5 flex items-center justify-between border-t border-border/70 pt-3">
						<Bone className="h-3 w-16" />
						<Bone className="h-3 w-12" />
					</div>
				</div>
			))}
		</div>
	);
}

/**
 * Route-aware full-page skeleton shown immediately when navigating between top-level
 * pages so menu clicks feel instantaneous instead of freezing until D1 responds.
 */
export function RouteSkeleton({ pathname }: { pathname: string }) {
	if (pathname === "/") {
		return (
			<div className="space-y-8" role="status" aria-label="Loading">
				{/* Spotlight 1 + 2 skeleton */}
				<div className="overflow-hidden rounded-xl border border-border bg-surface">
					<div className="flex items-center justify-between border-b border-border px-5 py-3">
						<Bone className="h-3.5 w-20" />
						<Bone className="h-3.5 w-16" />
					</div>
					<div className="grid divide-y divide-border lg:grid-cols-12 lg:divide-x lg:divide-y-0">
						<div className="p-5 sm:p-6 lg:col-span-7">
							<Bone className="mb-4 aspect-[16/9] w-full rounded-lg sm:aspect-[2.35/1]" />
							<Bone className="h-3.5 w-36" />
							<Bone className="mt-3 h-6 w-11/12" />
							<Bone className="mt-2 h-4 w-4/5" />
						</div>
						<div className="divide-y divide-border lg:col-span-5">
							{[0, 1].map((i) => (
								<div key={i} className="p-5 sm:px-6">
									<Bone className="h-3.5 w-32" />
									<Bone className="mt-2.5 h-5 w-11/12" />
									<Bone className="mt-2 h-3.5 w-5/6" />
								</div>
							))}
						</div>
					</div>
				</div>

				{/* Stream + Sidebar skeleton */}
				<div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
					<NewsStreamSkeleton count={4} />
					<div className="space-y-5">
						<div className="rounded-xl border border-border bg-surface p-4 space-y-3">
							<Bone className="h-4 w-28" />
							{[0, 1, 2, 3].map((i) => (
								<div key={i} className="flex items-center justify-between gap-2 pt-1">
									<Bone className="h-4 w-32" />
									<Bone className="h-4 w-12" />
								</div>
							))}
						</div>
						<div className="rounded-xl border border-border bg-surface p-4 space-y-2.5">
							<Bone className="h-4 w-24" />
							<Bone className="h-3.5 w-full" />
							<Bone className="h-3.5 w-5/6" />
							<Bone className="h-3.5 w-2/3" />
						</div>
					</div>
				</div>
			</div>
		);
	}

	if (pathname.startsWith("/leaderboards") || pathname.startsWith("/datasets")) {
		return (
			<div role="status" aria-label="Loading">
				<PageHeaderSkeleton />
				<div className="mb-6 flex items-center gap-2">
					<Bone className="h-8 w-52 rounded-lg" />
					<Bone className="ml-auto h-8 w-36 rounded-lg" />
				</div>
				<TableSkeleton rows={8} />
			</div>
		);
	}

	if (
		pathname.startsWith("/models") ||
		pathname.startsWith("/simulators") ||
		pathname === "/topics"
	) {
		return (
			<div role="status" aria-label="Loading">
				<PageHeaderSkeleton />
				<CardsGridSkeleton count={6} />
			</div>
		);
	}

	if (pathname.startsWith("/hot")) {
		return (
			<div role="status" aria-label="Loading">
				<PageHeaderSkeleton />
				<div className="space-y-6">
					<div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
						<div className="flex flex-col gap-5 lg:flex-row lg:items-center">
							<div className="flex-1 space-y-3">
								<Bone className="h-4 w-44" />
								<Bone className="h-6 w-11/12" />
								<Bone className="h-4 w-4/5" />
							</div>
							<Bone className="aspect-[16/9] w-full rounded-lg lg:aspect-[16/10] lg:w-72" />
						</div>
					</div>
					<NewsStreamSkeleton count={4} />
				</div>
			</div>
		);
	}

	// Default stream/article skeleton (/digest, /papers, /topics/:slug, /news/:hash, /glossary, /about)
	return (
		<div className="max-w-4xl" role="status" aria-label="Loading">
			<PageHeaderSkeleton />
			<NewsStreamSkeleton count={5} />
		</div>
	);
}
