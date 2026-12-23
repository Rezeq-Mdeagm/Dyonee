import { useState } from "react";
import { View } from "react-native";
import { HISTORY_SORTS, NO_MORE, findContacts, t, type HistoryMore, type HistorySort, type historyChoices } from "@dyonee/core";
import { useApp } from "../lib/app";
import { Button } from "./Button";
import { Chips } from "./Chips";
import { Field } from "./Field";
import { Text } from "./Text";

/** The finer filters of the history. Only what really occurs in it can be chosen. */
export function HistoryFilters({ choices, people, more, onChange, sort, onSort }: {
  choices: ReturnType<typeof historyChoices>; people: Record<string, string>; more: HistoryMore; onChange: (m: HistoryMore) => void; sort: HistorySort; onSort: (s: HistorySort) => void;
}) {
  const { locale, ui } = useApp();
  const [typed, setTyped] = useState("");
  const all = { value: "", label: t(locale, "filter.all") };
  const chips = (key: keyof HistoryMore, label: string, options: { value: string; label: string }[]) => (
    <View style={{ gap: 6 }}>
      <Text style={ui.label}>{label}</Text>
      <Chips scroll options={[all, ...options]} value={more[key]} onChange={(v) => onChange({ ...more, [key]: v })} />
    </View>
  );
  // A shop can have hundreds of customers: type a few letters, then tap the right one.
  const { same, similar } = findContacts(choices.contacts.map((x) => ({ ...x, photo: null })), typed, 6);
  const chosen = choices.contacts.find((x) => x.id === more.contact);
  const shown = typed.trim() ? [...same, ...similar].slice(0, 6) : chosen ? [chosen] : choices.contacts.slice(0, 6);
  return (
    <View style={[ui.card, { gap: 14 }]}>
      <View style={{ gap: 8 }}>
        <Field label={t(locale, "col.customer")} value={typed} onChangeText={setTyped} autoCorrect={false} />
        <Chips scroll options={[all, ...shown.map((x) => ({ value: x.id, label: choices.contacts.some((y) => y.id !== x.id && y.name === x.name) && x.phone ? `${x.name} · ${x.phone}` : x.name }))]}
          value={more.contact} onChange={(v) => { onChange({ ...more, contact: v }); setTyped(""); }} />
      </View>
      {choices.methods.length > 0 && chips("method", t(locale, "col.method"), choices.methods.map((m) => ({ value: m, label: t(locale, `method.${m}`) })))}
      {choices.by.length > 1 && chips("by", t(locale, "col.by"), choices.by.map((id) => ({ value: id, label: people[id] ?? t(locale, "act.gone") })))}
      {choices.currencies.length > 1 && chips("currency", t(locale, "col.currency"), choices.currencies.map((x) => ({ value: x, label: x })))}
      {chips("state", t(locale, "hist.state"), [{ value: "valid", label: t(locale, "hist.valid") }, { value: "undone", label: t(locale, "hist.undone") }])}
      <View style={{ flexDirection: "row", gap: 10 }}>
        {(["min", "max"] as const).map((key) => <View key={key} style={{ flex: 1 }}><Field label={t(locale, `hist.${key}`)} value={more[key]} onChangeText={(v) => onChange({ ...more, [key]: v })} keyboardType="decimal-pad" maxLength={20} /></View>)}
      </View>
      <View style={{ gap: 6 }}>
        <Text style={ui.label}>{t(locale, "list.sort")}</Text>
        <Chips scroll options={HISTORY_SORTS.map((x) => ({ value: x, label: t(locale, `hist.${x}`) }))} value={sort} onChange={onSort} />
      </View>
      <Button kind="soft" title={t(locale, "hist.clear")} onPress={() => { onChange(NO_MORE); onSort("newest"); setTyped(""); }} />
    </View>
  );
}
