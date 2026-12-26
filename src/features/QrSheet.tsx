/** The QR code of one account: showing it, sending it, and choosing it from a picture. */
import { useEffect, useState } from "react";
import { QrPicture } from "@/components/QrPicture";
import { Button, confirm, Problem, Sheet, Toggle, Txt } from "@/components/ui";
import { getQr, removeQr, saveQr, setQrInWidget, type AccountQr } from "@/data/qrs";
import { isOneTime } from "@/lib/qr";
import { change, errorText, useData } from "@/store";
import { bright, hasWidgets, pickQr, shareQr } from "@/widgets";

/** `account` is empty while it is closed. */
export function QrSheet({ account, onClose }: { account: string; onClose: () => void }) {
  return (
    <Sheet open={!!account} onClose={onClose} title={account ? `QR of ${account}` : ""}>
      {account ? <QrBody key={account} account={account} /> : null}
    </Sheet>
  );
}

function QrBody({ account }: { account: string }) {
  const qr = useData((db) => getQr(db, account), [account]);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const choose = () =>
    void run(async () => {
      const found = await pickQr();
      if (!found) return;
      setWarning(isOneTime(found.text) ? "This QR was made for one payment, so it may stop working. In your bank app, look for the QR without an amount." : "");
      setError(change((db) => void saveQr(db, account, found.dots)));
    });

  return (
    <>
      {qr ? (
        <Shown qr={qr} busy={busy} onShare={() => void run(() => shareQr(qr.dots, account))} onError={setError} />
      ) : (
        <Txt color="mutedText">{hasWidgets ? `Save the "receive money" QR from your bank or wallet app as a picture, or take a screenshot of it. Then choose it here.` : "Adding a QR needs the installed app on Android. It does not work in Expo Go."}</Txt>
      )}
      {warning ? <Txt kind="small" color="warning">{warning}</Txt> : null}
      <Problem text={error} />
      {hasWidgets ? <Button title={qr ? "Choose another picture" : "Choose a picture"} variant={qr ? "secondary" : "primary"} disabled={busy} onPress={choose} /> : null}
      {qr ? (
        <Button title="Remove this QR" variant="ghost" onPress={() => confirm(`Remove the QR of ${account}?`, "It also goes from the widget. Your bank or wallet app still has it.", "Remove", () => setError(change((db) => void removeQr(db, account))))} />
      ) : null}
    </>
  );
}

function Shown({ qr, busy, onShare, onError }: { qr: AccountQr; busy: boolean; onShare: () => void; onError: (problem: string) => void }) {
  useEffect(() => {
    bright(true);
    return () => void bright(false);
  }, []);
  return (
    <>
      <QrPicture dots={qr.dots} label={`QR code to pay into ${qr.account}`} />
      {hasWidgets ? (
        <>
          <Button title="Share" disabled={busy} onPress={onShare} />
          <Toggle label="Show in the My QR widget" value={qr.widget} onChange={(on) => onError(change((db) => void setQrInWidget(db, qr.account, on)))} />
          <Txt kind="small" color="mutedText">Anyone who holds your unlocked phone can then see it, also while Masanta is locked. A QR can only be used to pay you.</Txt>
        </>
      ) : null}
    </>
  );
}
