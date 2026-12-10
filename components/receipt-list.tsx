"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState } from "@/components/states";
import { PurchaseCard } from "@/components/receipt-card";
import { CATEGORIES } from "@/lib/categories";
import { isoToDisplay, toIso, todayIso } from "@/lib/dates";
import { normalize } from "@/lib/text";
import type { ReceiptDto } from "@/lib/receipts";

const ALL = "all";

const MONTHS = [
  "Jaanuar", "Veebruar", "Märts", "Aprill", "Mai", "Juuni",
  "Juuli", "August", "September", "Oktoober", "November", "Detsember",
];

/**
 * Groups entries (already newest first) by month and, inside a month, by
 * purchase: same seller, date and person who added it.
 */
function groupByMonth(list: ReceiptDto[]) {
  const months = new Map<string, Map<string, ReceiptDto[]>>();
  for (const r of list) {
    const month = r.purchaseDate.slice(0, 7);
    const key = JSON.stringify([r.purchaseDate, r.seller.toLowerCase(), r.addedById]);
    const purchases = months.get(month) ?? new Map<string, ReceiptDto[]>();
    months.set(month, purchases);
    // Entries arrive newest first; prepend to keep the order they were added in.
    purchases.set(key, [r, ...(purchases.get(key) ?? [])]);
  }
  return [...months].map(([month, purchases]) => {
    const entries = [...purchases.values()].flat();
    const cents = entries.reduce((sum, r) => sum + Math.round(Number(r.total ?? 0) * 100), 0);
    return {
      month,
      title: `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`,
      count: entries.length,
      sum: cents ? (cents / 100).toFixed(2) : null,
      purchases: [...purchases],
    };
  });
}

export function ReceiptList({ expiryNotice }: { expiryNotice: boolean }) {
  const router = useRouter();
  const [receipts, setReceipts] = useState<ReceiptDto[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/receipts");
      if (res.status === 401) return router.replace("/login");
      if (!res.ok) return setFailed(true);
      setReceipts(await res.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const visible = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return (receipts ?? []).filter((r) => {
      if (category !== ALL && r.category !== category) return false;
      if (from && r.purchaseDate < from) return false;
      if (to && r.purchaseDate > to) return false;
      const hay = normalize(`${r.seller} ${r.content}`);
      return words.every((w) => hay.includes(w));
    });
  }, [receipts, query, category, from, to]);

  const months = useMemo(() => groupByMonth(visible), [visible]);

  // Optional notice (off by default) for receipts that expire within 30 days.
  const expiringSoon = useMemo(() => {
    if (!expiryNotice || !receipts) return [];
    const today = todayIso();
    const limit = new Date();
    limit.setDate(limit.getDate() + 30);
    const limitIso = toIso(limit);
    return receipts.filter((r) => r.retainUntil >= today && r.retainUntil <= limitIso);
  }, [expiryNotice, receipts]);

  const filtering = query.trim() !== "" || category !== ALL || from !== "" || to !== "";

  if (failed) return <ErrorState />;
  if (!receipts) return <p className="text-sm text-muted">Laen tšekke...</p>;

  if (receipts.length === 0) {
    return (
      <EmptyState
        title="Tšekke veel pole"
        text="Pildista oma esimene tšekk ja see on alati käepärast, kui seda vaja läheb."
        action={
          <Link href="/lisa">
            <Button>Lisa tšekk</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {expiringSoon.length > 0 && (
        <div role="status" className="space-y-2 rounded-lg border border-primary bg-primary-soft p-4 text-sm">
          <p className="font-medium">Need tšekid kustutatakse 30 päeva jooksul:</p>
          <ul className="space-y-1">
            {expiringSoon.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {r.seller} – {r.content} ({isoToDisplay(r.retainUntil)})
                </span>
                <Link href={`/tsekk/${r.id}`} className="font-medium text-primary-dark underline">
                  Pikenda säilitusaega
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Otsi müüja või ostu järgi"
            aria-label="Otsi tšekke"
            className="pl-10"
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <Select
            value={category}
            onValueChange={setCategory}
            options={[{ value: ALL, label: "Kõik kategooriad" }, ...CATEGORIES.map((c) => ({ value: c, label: c }))]}
            ariaLabel="Kategooria"
          />
          <DatePicker value={from} onChange={setFrom} placeholder="Alates" ariaLabel="Alates kuupäevast" />
          <DatePicker value={to} onChange={setTo} placeholder="Kuni" ariaLabel="Kuni kuupäevani" />
        </div>
        {filtering && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQuery("");
              setCategory(ALL);
              setFrom("");
              setTo("");
            }}
          >
            <X className="h-4 w-4" /> Tühjenda filtrid
          </Button>
        )}
      </div>

      {visible.length === 0 ? (
        <EmptyState title="Midagi ei leitud" text="Proovi teist otsingusõna või eemalda mõni filter." />
      ) : (
        <div className="space-y-6">
          {months.map((m) => (
            <section key={m.month} className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold">{m.title}</h2>
                <p className="text-sm text-muted">
                  {m.count} {m.count === 1 ? "toode" : "toodet"}
                  {m.sum && ` · ${m.sum} €`}
                </p>
              </div>
              <ul className="space-y-3">
                {m.purchases.map(([key, entries]) => (
                  <li key={key}>
                    <PurchaseCard entries={entries} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
