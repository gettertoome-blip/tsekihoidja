"use client";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { isoToDisplay } from "@/lib/dates";
import type { ReceiptDto } from "@/lib/receipts";

/** One purchase: the receipt photo once, and each of its entries as a row. */
export function PurchaseCard({ entries }: { entries: ReceiptDto[] }) {
  const first = entries[0];
  return (
    <Card className="flex gap-3 p-3">
      <Link href={`/tsekk/${first.id}`} className="shrink-0 self-start">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/receipts/${first.id}/image?thumb=1`}
          alt={`Tšekk: ${first.seller}`}
          loading="lazy"
          className="h-24 w-16 rounded-lg border border-border bg-white object-cover object-top sm:w-20"
        />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">{first.seller}</p>
        <p className="text-xs text-muted">
          {isoToDisplay(first.purchaseDate)} · Lisas: {first.addedBy}
        </p>
        <ul className="mt-1 divide-y divide-border">
          {entries.map((r) => (
            <li key={r.id}>
              <Link href={`/tsekk/${r.id}`} className="flex items-center gap-2 rounded-md py-2 hover:bg-primary-soft">
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">{r.content}</span>
                    {r.total && <span className="whitespace-nowrap font-medium">{r.total} €</span>}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span className="rounded-full bg-primary-soft px-2 py-0.5 text-primary-dark">{r.category}</span>
                    <span>Kustub: {isoToDisplay(r.retainUntil)}</span>
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
