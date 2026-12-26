# Payment Capture (Phone app)

Reads the notifications of your bank and wallet, and prepares an entry from each payment. Nothing counts until you add it. Android only, in the installed app.

Why it works this way: [Decision 1](./adr/0001-lock-capture-notifications.md).

---

## 1. Overview

```
bank SMS, eSewa, Khalti
        │ notification
PaymentListener.kt        keeps only chosen apps and senders, also while the app is closed
        │ payment-queue.db
src/capture.ts            takes them over when the app comes to the front
        │
src/data/captured.ts ──── src/core/payment.ts    amount, in or out, name
        │
src/app/captured.tsx      Payments to check: add, edit first, or dismiss
```

---

## 2. Data

`captured` holds the payments (`payment`) and the bills that are due (`due`). It is not in a backup.

| Setting | Holds |
|---|---|
| `capture` | `1` when spending comes from payment notifications |
| `capture-since` | When it was switched on. Earlier notifications are ignored |
| `capture-sources` | The chosen apps and senders, and the account of each |
| `bills-checked`, `bills-until` | Up to which day bills were put on the list, and how long that goes on after switching off |

---

## 3. Workflows & Edge Cases

**Setting it up** (Settings, Where spending comes from)

1. Choose **From payment notifications**. Coming from Cashew, it offers to bring in the newest export first.
2. Give access to notifications. If Android says "Restricted setting": App info, three dots, Allow restricted settings, then try again.
3. Add each bank and wallet, and the account its money moves in. An app for text messages needs a sender too.

**One source at a time.** Typing, Cashew or notifications: choosing one switches the others off, so no payment is counted by two. You can always type an entry as well.

**What is read**

- Only messages with an amount, from a chosen app or sender. Messages with login codes are never stored.
- Failed payments, offers and plain balances are left out.
- If more than one amount could be meant, the amount stays empty.
- The category comes from the last entry with the same name.
- A message is erased as soon as you add or dismiss it.

**What the list points out**

| Situation | What it says |
|---|---|
| Same amount as a bill within 3 days | They become one item |
| Same amount from two messages within 10 minutes | Maybe the same payment. When one is money out and the other money in: "Moved between my accounts" makes one transfer |
| An entry with that amount around that day | You already have it |

**Bills and repeating entries** are not added by themselves while this is on. Each waits on the list on its day. Bills already added to the current month are not asked for again. After going back to typing, this month's remaining bills still appear on the list.

---

## 4. Current Scope & Limitations

- The wordings it knows are examples. Banks differ and change theirs; what is not recognised as a payment is not shown.
- Payments show up when the app is opened, not at once.
- Some phones stop background work to save battery. Settings shows when the last payment was seen.
- Only notifications: older messages in the inbox are not read, and cash has to be typed.
- Undoing "Erase all data" does not bring back payments to check.

---

## 5. Source Files Reference

* [modules/payment-capture/](../modules/payment-capture/index.ts), [src/capture.ts](../src/capture.ts)
* [src/data/captured.ts](../src/data/captured.ts), [src/core/payment.ts](../src/core/payment.ts)
* [src/app/captured.tsx](../src/app/captured.tsx), [src/features/SourceCard.tsx](../src/features/SourceCard.tsx), [src/features/CaptureSetup.tsx](../src/features/CaptureSetup.tsx)
* [tests/captured.test.ts](../tests/captured.test.ts), [tests/payment.test.ts](../tests/payment.test.ts)
