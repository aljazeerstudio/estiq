"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { IdCard, Plus, Search } from "lucide-react";
import { useApi } from "@/lib/api";
import { date, moneyShort } from "@/lib/format";
import { Button, Empty, ErrorState, Input, Loading, PageHeader, Table, Td, Th, Tr, useUrlFlag } from "@/components/ui";
import { CustomerForm } from "@/components/forms";
import { useSession } from "@/components/session";

export default function CustomersPage() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [creating, setCreating] = useUrlFlag(params, router, "new", "/customers");
  const { data, error, refetch, isLoading } = useApi(`/customers${term ? `?q=${encodeURIComponent(term)}` : ""}`, { placeholderData: (p) => p });

  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const withBookings = data?.filter((c) => c.bookings > 0).length ?? 0;

  return (
    <>
      <PageHeader
        index={2}
        section="Sales"
        title="Customers"
        description="Buyers who've booked, or are about to: their units, payment schedules and history."
        actions={
          session.can("customers", "manage") && (
            <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
              New customer
            </Button>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or email" className="pl-9" aria-label="Search customers" />
        </div>
        {data && (
          <span className="label ml-auto text-ink-3">
            {data.length} customers · {withBookings} with bookings
          </span>
        )}
      </div>
      <div className="border border-line bg-surface">
        {isLoading && <Loading />}
        {error && <ErrorState error={error} retry={refetch} />}
        {data?.length === 0 && <Empty icon={IdCard} title="No customers yet" body="Convert a lead when they're ready to book, or add one directly." />}
        {data?.length > 0 && (
          <Table>
            <thead>
              <tr>
                <Th>Customer</Th>
                <Th>City</Th>
                <Th>Relationship manager</Th>
                <Th align="right">Bookings</Th>
                <Th align="right">Value</Th>
                <Th align="right">Since</Th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <Tr key={c.id} onClick={() => router.push(`/customers/${c.id}`)}>
                  <Td>
                    <div className="font-medium">{c.name}</div>
                    <div className="text-xs text-ink-3">{c.phone ?? c.email ?? "—"}</div>
                  </Td>
                  <Td className="text-ink-2">{c.city ?? "—"}</Td>
                  <Td className="text-ink-2">{c.owner ?? "—"}</Td>
                  <Td align="right">{c.bookings || "—"}</Td>
                  <Td align="right">{c.value ? moneyShort(c.value, session.currency) : "—"}</Td>
                  <Td align="right" className="text-xs text-ink-3">
                    {date(c.createdAt, { day: "numeric", month: "short", year: "numeric" })}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
      <CustomerForm open={creating} onClose={() => setCreating(false)} onSaved={(row) => router.push(`/customers/${row.id}`)} />
    </>
  );
}
