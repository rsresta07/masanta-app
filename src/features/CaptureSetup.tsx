/** Everything reading payments needs: access, the apps to read, and which account each one is about. */
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { canCapture, listApps, mayReadPayments, openAccess, openAppInfo, sendersNow, type PhoneApp } from "@/capture";
import { Plus, Trash2 } from "@/components/icons";
import { Button, Chips, Field, IconButton, Line, Problem, Row, Select, Sheet, Txt } from "@/components/ui";
import { localISO } from "@/core/bs";
import { pickCurrentMonth } from "@/core/types";
import { addSource, captureSources, lastCaptured, removeSource, setSourceAccount, type CaptureSource } from "@/data/captured";
import { formatDay } from "@/lib/format";
import { change, useData, useWorkspace } from "@/store";

const useAccounts = () => [{ value: "", label: "No account" }, ...(pickCurrentMonth(useWorkspace().months)?.accounts ?? []).map((a) => ({ value: a.account, label: a.account }))];

export function CaptureSetup() {
  const allowed = useData(mayReadPayments);
  const sources = useData(captureSources);
  const last = useData(lastCaptured);
  const accounts = useAccounts();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  if (!canCapture) return null;
  return (
    <>
      {!allowed ? (
        <>
          <Txt bold>1. Let Masanta read notifications</Txt>
          <Txt>Android lets an app with this access see every notification. Masanta looks only at the apps you choose below, and drops the rest at once. Nothing leaves this phone.</Txt>
          <Button title="Give access in the phone's settings" onPress={openAccess} />
          <Txt kind="small" color="mutedText">Does Android say &quot;Restricted setting&quot;? Open App info, tap the three dots at the top, choose &quot;Allow restricted settings&quot;, then try again.</Txt>
          <Button small variant="ghost" title="Open App info" onPress={openAppInfo} />
          <Txt bold>2. Choose your banks and wallets</Txt>
        </>
      ) : null}
      {sources.map((s) => (
        <View key={`${s.app}|${s.sender}`} style={{ gap: 8 }}>
          <Row>
            <View style={{ flex: 1 }}>
              <Txt lines={1}>{s.sender || s.label}</Txt>
              {s.sender ? <Txt kind="small" color="mutedText" lines={1}>in {s.label}</Txt> : null}
            </View>
            <IconButton icon={Trash2} label={`Stop reading ${s.sender || s.label}`} onPress={() => setError(change((db) => removeSource(db, s)))} />
          </Row>
          <Select label="Money moves in" value={accounts.some((a) => a.value === s.account) ? s.account : ""} options={accounts} onChange={(a) => setError(change((db) => setSourceAccount(db, s, a)))} />
          <Line />
        </View>
      ))}
      {!sources.length ? <Txt color="mutedText">No app chosen yet, so nothing is read.</Txt> : null}
      <Problem text={error} />
      <Button small variant="secondary" icon={Plus} title="Add a bank or wallet" onPress={() => setAdding(true)} />
      {allowed && sources.length ? <Txt kind="small" color="mutedText">{last ? `Last payment seen: ${formatDay(localISO(new Date(last)))}. If newer ones are missing, let Masanta run in the background in the phone's battery settings.` : "No payment seen yet."}</Txt> : null}
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a bank or wallet">
        {adding ? <AddSource onDone={() => setAdding(false)} /> : null}
      </Sheet>
    </>
  );
}

const SHOWN = 12;

function AddSource({ onDone }: { onDone: () => void }) {
  const accounts = useAccounts();
  const [apps, setApps] = useState<PhoneApp[] | null>(null);
  const [search, setSearch] = useState("");
  const [app, setApp] = useState<PhoneApp | null>(null);
  const [senders, setSenders] = useState<string[]>([]);
  const [sender, setSender] = useState("");
  const [account, setAccount] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    listApps().then(setApps, (e) => {
      console.error(e);
      setApps([]);
      setError("The phone did not give a list of its apps. Close this and try again.");
    });
  }, []);

  const pick = (a: PhoneApp) => {
    setApp(a);
    setSender("");
    setSenders(a.texting ? sendersNow(a.app) : []);
    setAccount(accounts.find((x) => x.value && a.label.toLowerCase().includes(x.value.toLowerCase()))?.value ?? "");
  };
  const from = (s: string) => {
    setSender(s);
    setError("");
  };
  const save = () => {
    if (!app) return;
    if (app.texting && !sender.trim()) return setError("Enter who the messages are from, so private ones are left alone.");
    const s: CaptureSource = { app: app.app, label: app.label, sender: sender.trim(), account };
    const problem = change((db) => addSource(db, s));
    if (problem) setError(problem);
    else onDone();
  };

  if (!app) {
    const found = (apps ?? []).filter((a) => a.label.toLowerCase().includes(search.trim().toLowerCase()));
    return (
      <>
        <Txt color="mutedText">Choose the app that tells you about payments. For a bank that sends text messages, choose your messages app.</Txt>
        <Field placeholder="Find an app" value={search} onChangeText={setSearch} autoCapitalize="none" />
        <Problem text={error} />
        <View>
          {found.slice(0, SHOWN).map((a) => (
            <Pressable key={a.app} accessibilityRole="button" onPress={() => pick(a)} style={{ minHeight: 48, justifyContent: "center" }}>
              <Txt lines={1}>{a.label}</Txt>
            </Pressable>
          ))}
        </View>
        {apps && !found.length ? <Txt color="mutedText">No app with that name.</Txt> : null}
        {found.length > SHOWN ? <Txt kind="small" color="mutedText">{found.length - SHOWN} more. Type a name to find one.</Txt> : null}
      </>
    );
  }
  return (
    <>
      <Txt bold>{app.label}</Txt>
      {app.texting ? (
        <>
          <Field label="Messages from" placeholder="The sender, as your messages app shows it" value={sender} onChangeText={from} autoCapitalize="none" autoCorrect={false} />
          {senders.length ? (
            <>
              <Txt kind="small" color="mutedText">In your notifications now</Txt>
              <Chips wrap options={senders.map((s) => ({ value: s, label: s }))} value={sender} onChange={from} />
            </>
          ) : null}
          <Txt kind="small" color="mutedText">Only messages from this sender are read. Add the app again for another bank.</Txt>
        </>
      ) : null}
      <Select label="Money moves in" value={account} options={accounts} onChange={setAccount} />
      <Problem text={error} />
      <Button title="Add" onPress={save} />
      <Button title="Choose another app" variant="ghost" onPress={() => { setApp(null); setError(""); }} />
    </>
  );
}
