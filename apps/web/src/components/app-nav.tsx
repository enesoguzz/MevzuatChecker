"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Üst menü; bulunulan bölüm vurgulanır. */
export function AppNav({ items }: { items: { href: string; label: string }[] }) {
  const pathname = usePathname().replace(/^\/en(?=\/|$)/, "");
  return (
    <nav className="-mx-1 flex flex-wrap gap-1 text-sm font-medium">
      {items.map(({ href, label }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-2 transition",
              active ? "bg-primary/10 text-primary" : "text-slate-600 hover:bg-slate-100",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
