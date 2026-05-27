/**
 * Collection-notes drawer for a client. Compact list + one-shot add row.
 * Auto-disables itself if the plan doesn't include `collection_notes`.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { datetime } from "../lib/format";
import { useT } from "../lib/i18n";
import Select from "./Select";
import { Card, Spinner } from "./ui";

interface Note {
  id: string;
  client_id: string;
  installment_id: string | null;
  kind: string;
  text: string | null;
  author_id: string | null;
  created_at: string;
}

const KINDS: { value: string; key: string }[] = [
  { value: "called",      key: "note.called" },
  { value: "promised",    key: "note.promised" },
  { value: "unreachable", key: "note.unreachable" },
  { value: "guarantor",   key: "note.guarantor" },
  { value: "other",       key: "note.other" },
];

export default function CollectionNotes({ clientId }: { clientId: string }) {
  const t = useT();
  const qc = useQueryClient();
  const [kind, setKind] = useState("called");
  const [text, setText] = useState("");
  const list = useQuery({
    queryKey: ["notes", clientId],
    queryFn: () => api.get<Note[]>(`/tenant/collection-notes?client_id=${clientId}`).catch((e: any) => {
      // 402 = plan feature missing → return empty list, hide the add form via `gated`
      if (e?.status === 402) return ["__gated__" as any];
      throw e;
    }),
  });
  const gated = Array.isArray(list.data) && (list.data as any)[0] === "__gated__";
  const items = gated ? [] : (list.data as Note[] | undefined);

  const add = useMutation({
    mutationFn: () => api.post("/tenant/collection-notes", { client_id: clientId, kind, text: text || null }),
    onSuccess: () => { setText(""); qc.invalidateQueries({ queryKey: ["notes", clientId] }); },
  });

  if (list.isLoading) return <Spinner />;
  if (gated) return null;

  return (
    <Card className="mt-3">
      <div className="mb-2 text-sm font-medium">{t("feat.collection_notes")}</div>
      <div className="mb-3 flex gap-2">
        <div className="w-40 shrink-0">
          <Select value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k.value, label: t(k.key) }))} />
        </div>
        <input className="input flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("common.optional")} />
        <button className="btn-primary px-3" disabled={add.isPending} onClick={() => add.mutate()}>
          {t("common.add")}
        </button>
      </div>
      <ul className="space-y-1.5 max-h-48 overflow-y-auto">
        {!items?.length && <li className="text-xs text-ink-muted">{t("common.empty")}</li>}
        {items?.map((n) => (
          <li key={n.id} className="rounded-lg bg-surface-subtle px-3 py-1.5 text-sm">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium">{t(`note.${n.kind}`)}</span>
              <span className="shrink-0 text-xs text-ink-muted">{datetime(n.created_at)}</span>
            </div>
            {n.text ? <div className="mt-0.5 text-xs text-ink-soft">{n.text}</div> : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}
