"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, MessageCircle, Plus, Search, Send } from "lucide-react";
import { api, useAction, useApi } from "@/lib/api";
import { relative, time } from "@/lib/format";
import { planFor } from "@/lib/plans";
import { leadStatus } from "@/lib/realestate";
import { Badge, Button, Empty, ErrorState, Input, Label, Loading, Modal, PageHeader, Upgrade, cx } from "@/components/ui";
import { RecordPicker } from "@/components/pickers";
import { useSession } from "@/components/session";

function Thread({ leadId, templates, onBack }) {
  const session = useSession();
  const { data, error, isLoading } = useApi(`/whatsapp/${leadId}`, { refetchInterval: 3000 });
  const [text, setText] = useState("");
  const end = useRef(null);
  const send = useAction((body) => api.post(`/whatsapp/${leadId}`, body), { invalidate: ["/whatsapp", "/badges", `/leads/${leadId}`], onSuccess: () => setText("") });
  const count = data?.messages.length ?? 0;

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [count]);

  if (isLoading) return <Loading />;
  if (error) return <ErrorState error={error} />;

  const fill = (body) =>
    body
      .replaceAll("{name}", data.lead.name.split(" ")[0])
      .replaceAll("{project}", data.lead.project ?? "our project")
      .replaceAll("{agent}", session.user.name.split(" ")[0])
      .replaceAll("{company}", session.org.name);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <button onClick={onBack} className="p-1 text-ink-3 hover:text-ink md:hidden" aria-label="Back to conversations">
          <ArrowLeft size={16} />
        </button>
        <div className="min-w-0 flex-1">
          <Link href={`/leads/${leadId}`} className="font-medium hover:text-accent-ink">
            {data.lead.name}
          </Link>
          <p className="text-xs text-ink-3">
            {data.lead.phone} · {data.lead.project ?? "No project"}
          </p>
        </div>
        <Badge tone={leadStatus(data.lead.status).tone}>{leadStatus(data.lead.status).label}</Badge>
      </div>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-bg px-4 py-5">
        {data.messages.length === 0 && <p className="py-10 text-center text-sm text-ink-3">No messages yet. Start with a template below.</p>}
        {data.messages.map((m) => (
          <div key={m.id} className={cx("flex", m.direction === "out" ? "justify-end" : "justify-start")}>
            <div className={cx("fade-up max-w-[78%] border px-3.5 py-2.5 text-sm", m.direction === "out" ? "border-ink bg-ink text-inverse" : "border-line bg-surface")}>
              <p className="whitespace-pre-wrap">{m.body}</p>
              <p className={cx("mt-1.5 font-mono text-[0.62rem]", m.direction === "out" ? "text-inverse/60" : "text-ink-3")}>
                {time(m.createdAt)}
                {m.direction === "out" && m.user ? ` · ${m.user.split(" ")[0]}` : ""}
              </p>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>

      {session.can("whatsapp", "manage") && (
        <form
          className="border-t border-line p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) send.mutate({ body: text });
          }}
        >
          <div className="mb-2 flex flex-wrap gap-1.5">
            {templates.map((t) => (
              <button key={t.name} type="button" onClick={() => setText(fill(t.body))} className="border border-line px-2 py-1 text-xs text-ink-2 hover:border-ink-3">
                {t.name}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (text.trim()) send.mutate({ body: text });
                }
              }}
              rows={2}
              placeholder="Type a message (Enter to send)"
              className="min-h-11 flex-1 resize-none border border-line-strong bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <Button type="submit" variant="primary" icon={Send} loading={send.isPending} disabled={!text.trim()} aria-label="Send" className="h-auto" />
          </div>
          {send.error && <p className="mt-2 text-xs text-bad">{send.error.message}</p>}
        </form>
      )}
    </div>
  );
}

export default function WhatsAppPage() {
  const session = useSession();
  const params = useSearchParams();
  const allowed = session.hasFeature("whatsapp");
  const { data, error, isLoading } = useApi(allowed ? "/whatsapp/conversations" : null, { refetchInterval: 8000 });
  const [active, setActive] = useState(params.get("lead"));
  const [q, setQ] = useState("");
  const [starting, setStarting] = useState(false);
  const [picked, setPicked] = useState(null);

  const rows = useMemo(() => (data?.rows ?? []).filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()) || r.phone?.includes(q)), [data, q]);

  if (!allowed) {
    return (
      <>
        <PageHeader index={4} section="Engage" title="WhatsApp" />
        <Upgrade feature="WhatsApp inbox" message={`Talk to buyers on WhatsApp from inside Estiq, with templates and every message on the lead's timeline. Included in ${planFor("whatsapp").name} and Elite.`} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        index={4}
        section="Engage"
        title="WhatsApp"
        description="Conversations with leads, logged on their timeline."
        meta={
          <Badge dashed dot={false}>
            Demo mode · messages stay in Estiq, replies are simulated
          </Badge>
        }
        actions={
          session.can("whatsapp", "manage") && (
            <Button variant="primary" icon={Plus} onClick={() => setStarting(true)}>
              New conversation
            </Button>
          )
        }
      />
      {error && <ErrorState error={error} />}
      <div className="grid h-[calc(100vh-300px)] min-h-[520px] border border-line bg-surface md:grid-cols-[320px_1fr]">
        <aside className={cx("flex min-h-0 flex-col border-r border-line", active && "hidden md:flex")}>
          <div className="border-b border-line p-3">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search conversations" className="h-9 pl-9" />
            </div>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {isLoading && <Loading />}
            {data && rows.length === 0 && <li className="px-4 py-8 text-center text-sm text-ink-3">No conversations</li>}
            {rows.map((r) => (
              <li key={r.leadId}>
                <button onClick={() => setActive(r.leadId)} className={cx("w-full border-b border-l-2 border-b-line px-4 py-3 text-left transition-colors hover:bg-surface-2", active === r.leadId ? "border-l-accent bg-surface-2" : "border-l-transparent")}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={cx("truncate text-sm", r.unread > 0 && "font-semibold")}>{r.name}</span>
                    <span className="shrink-0 font-mono text-[0.65rem] text-ink-3">{relative(r.at)}</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-ink-3">
                      {r.direction === "out" ? "You: " : ""}
                      {r.body}
                    </span>
                    {r.unread > 0 && <span className="shrink-0 bg-accent px-1.5 font-mono text-[0.65rem] text-on-accent">{r.unread}</span>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <section className={cx("min-h-0", !active && "hidden md:block")}>
          {active ? (
            <Thread key={active} leadId={active} templates={data?.templates ?? []} onBack={() => setActive(null)} />
          ) : (
            <Empty icon={MessageCircle} title="Pick a conversation" body="Or start one with any lead that has a phone number." className="h-full" />
          )}
        </section>
      </div>

      <Modal
        open={starting}
        onClose={() => setStarting(false)}
        title="New conversation"
        width={460}
        footer={
          <Button
            variant="primary"
            disabled={!picked}
            onClick={() => {
              setActive(picked.id);
              setStarting(false);
            }}
          >
            Open chat
          </Button>
        }
      >
        <Label className="mb-2 block">Lead</Label>
        <RecordPicker kind="leads" name="lead" onChange={setPicked} />
      </Modal>
    </>
  );
}
