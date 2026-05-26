import { useEffect, useState } from "react";
import { CARD_LEN, CARD_TYPES, cardTypeMeta, formatCardNumber } from "../lib/cards";
import { lookupCard } from "../lib/bin";
import BankSelect, { BankLogo } from "./BankSelect";
import { Field } from "./ui";

export interface CardPayload {
  card_number: string;
  card_holder: string;
  card_type: string | null;
  bank: string;
  title?: string;
}

// A clean, hard-to-get-wrong card entry form with a live preview, brand
// auto-detection + manual select, and the full Uzbekistan bank list.
export default function CardForm({ onSubmit, submitting, withTitle = false }: {
  onSubmit: (p: CardPayload) => void;
  submitting?: boolean;
  withTitle?: boolean;
}) {
  const [number, setNumber] = useState("");
  const [holder, setHolder] = useState("");
  const [type, setType] = useState<string>("");      // "" = auto
  const [manualType, setManualType] = useState(false);
  const [bank, setBank] = useState("");
  const [title, setTitle] = useState("");

  const [manualBank, setManualBank] = useState(false);
  const digits = number.replace(/\D/g, "");
  const lookup = lookupCard(number);          // { system, bank, ... } from BIN
  // Auto-pick type/bank from the BIN unless the user overrode them.
  useEffect(() => {
    if (!manualType && lookup.system) setType(lookup.system);
  }, [lookup.system, manualType]);
  useEffect(() => {
    if (!manualBank && lookup.bank) setBank(lookup.bank);
  }, [lookup.bank, manualBank]);

  const effectiveType = type || lookup.system || null;
  const meta = cardTypeMeta(effectiveType);
  const valid = digits.length === CARD_LEN && !!effectiveType;

  const submit = () => onSubmit({ card_number: digits, card_holder: holder, card_type: effectiveType, bank, title: title || undefined });

  return (
    <div className="space-y-3">
      {/* Live preview */}
      <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${meta?.cls ?? "from-zinc-600 to-zinc-800"} p-4 text-white shadow-card`}>
        <div className="flex items-start justify-between">
          <span className="flex items-center gap-2 text-xs/none opacity-90">
            {bank && <BankLogo name={bank} className="h-6 w-6 text-[9px] ring-2 ring-white/40" />}
            {bank || "Bank"}
          </span>
          <span className="text-sm font-semibold">{meta?.label ?? "CARD"}</span>
        </div>
        <div className="mt-6 font-mono text-lg tracking-widest">
          {formatCardNumber(number) || "•••• •••• •••• ••••"}
        </div>
        <div className="mt-3 text-xs uppercase tracking-wide opacity-90">{holder || "CARDHOLDER NAME"}</div>
      </div>

      <Field label="Card number (16 digits)">
        <input
          inputMode="numeric"
          maxLength={19}
          className="input font-mono tracking-widest"
          placeholder="0000 0000 0000 0000"
          value={formatCardNumber(number)}
          onChange={(e) => { setNumber(e.target.value); setManualType(false); }}
        />
      </Field>

      <Field label="Card type (auto-detected from card number)">
        <select
          className="input"
          value={effectiveType ?? ""}
          onChange={(e) => { setManualType(true); setType(e.target.value); }}
        >
          <option value="">— select —</option>
          {CARD_TYPES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
        </select>
        {effectiveType && (
          <p className="mt-1 text-xs text-ink-muted">
            Detected: <b>{meta?.label}</b>{lookup.bank ? <> · {lookup.bank}</> : ""}
          </p>
        )}
      </Field>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Cardholder name">
          <input className="input" placeholder="ISM FAMILIYA" value={holder} onChange={(e) => setHolder(e.target.value.toUpperCase())} />
        </Field>
        <Field label="Bank">
          <BankSelect value={bank} onChange={(b) => { setManualBank(true); setBank(b); }} />
        </Field>
      </div>

      {withTitle && (
        <Field label="Label (optional)">
          <input className="input" placeholder="e.g. Main card" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
      )}

      <button className="btn-primary w-full" disabled={!valid || submitting} onClick={submit}>
        {submitting ? "Saving…" : "Add card"}
      </button>
      {digits.length > 0 && digits.length !== CARD_LEN && <p className="text-xs text-amber-600">Card number must be exactly 16 digits.</p>}
      {digits.length === CARD_LEN && !effectiveType && <p className="text-xs text-amber-600">Please select a card type.</p>}
    </div>
  );
}
