/** Pick a Cashew export, check how it was understood, then save. Safe to repeat with a newer export. */
import { useRouter } from "expo-router";
import { FileUp } from "@/components/icons";
import { useState } from "react";
import { View } from "react-native";
import { Button, Card, CategoryIcon, Chips, Fact, Problem, Row, Screen, Toggle, Txt } from "@/components/ui";
import { readCashew, type CashewResult } from "@/core/cashew";
import { newestExport, readExport } from "@/cashewFolder";
import { rememberImport, type ExportMark } from "@/data/cashewSync";
import { importCashew, previewCashew, type CashewOptions, type CashewPreview } from "@/data/cashewImport";
import { UserError } from "@/data/db";
import { getDb, withForeignDb } from "@/data/phoneDb";
import { getSetting } from "@/data/schema";
import { BucketPicker } from "@/features/BucketPicker";
import { pickFile } from "@/files";
import { AccountToggles } from "@/features/AccountToggles";
import { CashewUpdates } from "@/features/CashewUpdates";
import { formatNPR, formatShortDate } from "@/lib/format";
import { change, errorText, useSetting } from "@/store";

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const FIRST = 8;
type Found = Omit<ExportMark, "at"> | null;

export default function Import() {
  const router = useRouter();
  const [read, setRead] = useState<{ data: CashewResult; preview: CashewPreview; file: Found; calendar: string } | null>(null);
  const calendar = useSetting("calendar");
  const [result, setResult] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const open = async (get: () => Promise<{ data: CashewResult; file: Found } | null>) => {
    setBusy(true);
    setError("");
    try {
      const got = await get();
      if (!got) return;
      if (!got.data.months.length) throw new UserError("This Cashew backup has no paid transactions to import.");
      setRead({ ...got, calendar: getSetting(getDb(), "calendar"), preview: previewCashew(getDb(), got.data) });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const pick = () =>
    open(async () => {
      const bytes = await pickFile();
      return bytes && { data: withForeignDb(bytes, (db) => readCashew(db, new Date())), file: null };
    });
  const newest = () =>
    open(async () => {
      const file = newestExport();
      if (!file) throw new UserError("There is no Cashew export in Downloads yet. Export the data file in Cashew, then try again.");
      return { data: await readExport(file, new Date()), file };
    });

  // The months were read for the calendar chosen then; Settings can be opened from here in between.
  if (read && read.calendar !== calendar) setRead(null);

  if (result) {
    return (
      <Screen>
        <Card title="Your Cashew data is in">
          {result.length ? result.map((l) => <Txt key={l} color="mutedText">{l}</Txt>) : <Txt color="mutedText">Everything was already up to date.</Txt>}
          <Button title="See my forecast" onPress={() => router.dismissTo("/")} />
        </Card>
      </Screen>
    );
  }
  if (read) return <Check {...read} onCancel={() => setRead(null)} onDone={setResult} />;
  return (
    <Screen>
      <CashewUpdates busy={busy} onFirst={() => void newest()} />
      <Card title="Bring your Cashew data">
        <Txt>1. In Cashew, open Settings, then the import and export section.</Txt>
        <Txt>2. Export the data file and save it on this phone. Its name ends in .sql or .sqlite.</Txt>
        <Txt>3. Choose that file here. You can check everything before it is saved.</Txt>
        <Button icon={FileUp} title={busy ? "Reading your file..." : "Choose your Cashew file"} disabled={busy} onPress={() => void pick()} />
        <Problem text={error} />
        <Txt kind="small" color="mutedText">The file is read on this phone and never uploaded. Import again whenever you like: months you have not changed here are brought up to date.</Txt>
      </Card>
    </Screen>
  );
}

function Check({ data, preview: p, file, onCancel, onDone }: { data: CashewResult; preview: CashewPreview; file: Found; onCancel: () => void; onDone: (lines: string[]) => void }) {
  const [buckets, setBuckets] = useState(() => Object.fromEntries(p.categories.map((c) => [c.name, c.bucket])));
  const [existing, setExisting] = useState<CashewOptions["existing"]>("keep");
  const [parts, setParts] = useState({ transactions: true, goals: true, recurring: true, limits: true });
  const [accounts, setAccounts] = useState(p.accounts);
  const [all, setAll] = useState(false);
  const [error, setError] = useState("");
  const overlap = p.months.filter((m) => m.in_app).length;
  const bring = [
    { key: "transactions" as const, n: data.transactions.length, label: count(data.transactions.length, "entry", "entries") },
    { key: "goals" as const, n: data.goals.length, label: count(data.goals.length, "savings goal") },
    { key: "recurring" as const, n: data.recurring.length, label: count(data.recurring.length, "regular bill or income", "regular bills and income") },
    { key: "limits" as const, n: data.limits.length, label: count(data.limits.length, "category limit") },
  ].filter((b) => b.n > 0);
  const notes = [
    data.transfers > 0 && `${count(data.transfers, "transfer or balance fix", "transfers and balance fixes")} are listed, but not counted as income or spending.`,
    data.unpaid > 0 && `${count(data.unpaid, "unpaid or upcoming entry", "unpaid or upcoming entries")} are left out until paid.`,
    data.loans > 0 && `${count(data.loans, "loan entry", "loan entries")} go to Lent and borrowed, not to income or spending.`,
    data.noRate.length > 0 && `No exchange rate for ${data.noRate.join(", ")}, so those amounts are left out.`,
  ].filter((n): n is string => !!n);

  const save = () => {
    let n: ReturnType<typeof importCashew> | undefined;
    const problem = change((db, now) => {
      n = importCashew(db, data, { existing, buckets, ...parts, savings_accounts: accounts.filter((a) => a.savings).map((a) => a.account) }, now);
      rememberImport(db, data, parts, file, now);
    });
    if (problem || !n) return setError(problem);
    onDone(
      [
        n.months_added > 0 && `${count(n.months_added, "month")} added`,
        n.months_replaced > 0 && `${count(n.months_replaced, "month")} replaced`,
        n.months_kept > 0 && `${count(n.months_kept, "month")} left as they were`,
        n.transactions > 0 && `${count(n.transactions, "entry", "entries")} added`,
        n.goals > 0 && count(n.goals, "savings goal"),
        n.recurring > 0 && count(n.recurring, "regular bill or income", "regular bills and income"),
        n.limits > 0 && count(n.limits, "category limit"),
      ].filter((l): l is string => !!l),
    );
  };

  return (
    <Screen>
      <Card title={`Found ${count(p.months.length, "month")} of data`} note={`${formatShortDate(p.first)} to ${formatShortDate(p.last)}. Nothing is saved yet.`}>
        {bring.map((b) => (
          <Toggle key={b.key} label={b.label} value={parts[b.key]} onChange={(v) => setParts({ ...parts, [b.key]: v })} />
        ))}
      </Card>
      {overlap ? (
        <Card title={`${count(overlap, "month is", "months are")} already in this app`} note={existing === "keep" ? "Only months that are missing are added." : "What you typed here for those months is replaced. You can undo this once, in Settings."}>
          <Chips options={[{ value: "keep", label: "Keep mine" }, { value: "replace", label: "Use Cashew's" }]} value={existing} onChange={setExisting} />
        </Card>
      ) : null}
      <Card title="Is each one a need, a want or savings?" note="Needs are things you must pay, wants are nice to have, savings is money you put away. We guessed; change any that look wrong.">
        {(all ? p.categories : p.categories.slice(0, FIRST)).map((c) => (
          <View key={c.name} style={{ gap: 8 }}>
            <Row>
              <CategoryIcon name={c.name} look={c} />
              <View style={{ flex: 1 }}>
                <Txt lines={1}>{c.name}</Txt>
                <Txt kind="small" color="mutedText">{formatNPR(c.total)} in all</Txt>
              </View>
            </Row>
            <BucketPicker bare value={buckets[c.name]} onChange={(b) => setBuckets({ ...buckets, [c.name]: b })} />
          </View>
        ))}
        {p.categories.length > FIRST ? <Button small variant="secondary" title={all ? "Show fewer" : `Show ${p.categories.length - FIRST} more`} onPress={() => setAll(!all)} /> : null}
      </Card>
      {accounts.length ? (
        <Card title="Which accounts do you spend from?" note="Turn off the ones you save in. You can change this later under Accounts.">
          <AccountToggles accounts={accounts} onChange={(name, savings) => setAccounts(accounts.map((a) => (a.account === name ? { ...a, savings } : a)))} />
        </Card>
      ) : null}
      {data.goals.some((g) => g.collected > 0) ? (
        <Card title="Kept apart in goals" note="Not counted as money to spend. You find it under Goals.">
          {data.goals.filter((g) => g.collected > 0).map((g) => <Fact key={g.name} label={g.name} hint={g.places.length ? `In ${g.places.map((p) => p.account).join(", ")}` : undefined} value={formatNPR(g.collected)} />)}
        </Card>
      ) : null}
      {notes.map((n) => <Txt key={n} kind="small" color="mutedText">{n}</Txt>)}
      <Problem text={error} />
      <Button title="Import" onPress={save} />
      <Button title="Cancel" variant="ghost" onPress={onCancel} />
    </Screen>
  );
}
