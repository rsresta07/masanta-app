# ADR-0001: App lock, payment capture and notifications

**Status:** Accepted. Built. The wordings are made up until real messages are collected (step 3). Not every part was tried on a phone yet (step 8).
**Date:** 2026-12-26
**Decider:** the owner
**Applies to:** the phone app only

## Context

Four wishes: lock the app with what the phone already uses, record spending without typing it, be told about important things, and switch each of these on or off in Settings.

What the design has to respect:

- No server and no login. Nothing about the person leaves the phone.
- The app must keep working in Expo Go. A native module Expo Go lacks needs the owner's yes (`AGENTS.md` M-3).
- Cashew stops updating a month as soon as something is changed in it here (M-27).
- Nothing that runs at start may throw (M-37).

## Decision

| Part | Choice | Expo Go |
|---|---|---|
| Lock | `expo-local-authentication`: fingerprint, face, or the phone's own PIN, pattern or password | Yes, except Face ID |
| Hidden in recent apps | `expo-screen-capture`, while the lock is on. On Android this also blocks screenshots | Yes |
| Notifications | `expo-notifications`, scheduled on the phone, no push | Yes |
| Payment capture | Our own Kotlin module, `modules/payment-capture`, that reads notifications | **No.** Hidden there, like Cashew updates |

All are off until switched on.

```
bank SMS, eSewa, Khalti
        │ notification
        v
PaymentListener (Kotlin)    keeps only chosen apps, drops everything else unread
        │ private queue     works while the app is closed
        v
wakeUp ──> data/captured.ts ──> core/payment.ts    finds amount, in or out, name
                    │
                    v
        "Payments to check"    the person confirms, corrects or dismisses
                    │
                    v
              addEntries       the same way as a typed entry
                    │
                    v
        data/notices.ts ──> expo-notifications     plans the next 30 days again
```

## 1. Lock

- Asks when the app starts, and when it comes back after more than a minute. The minute can be changed to "at once" or 5 minutes.
- There is no separate Masanta PIN: a forgotten one would lock the person out of data that exists nowhere else.
- Turning the lock on or off asks for the fingerprint or PIN first.
- A cover is drawn over the screens; they stay in memory, so a half-typed entry is not lost. `Sheet` uses a native `Modal`, which would sit above the cover, so sheets must hide while locked.
- If the phone's own screen lock was removed, the app opens and says that its lock no longer works. Refusing would lock the person out for good.
- It is a door, not encryption. The database and backup files stay unencrypted.

## 2. Where spending comes from

One choice in Settings, so that two sources never count the same payment:

| Choice | Cashew updates | Payment capture |
|---|---|---|
| I add it myself | Off | Off |
| From Cashew | On | Off |
| From payment notifications | Off | On |

Typing an entry always works. Moving from Cashew to capture:

1. Offer to bring in the newest export first.
2. In one change: switch Cashew updates off, switch capture on, store the moment.
3. Ignore every notification from before that moment.

Going back warns that months with captured payments keep their figures and no longer follow Cashew.

**Bills would count twice.** With Cashew off, bills are added to each new month and repeating entries on their due day. The same payment would then also be captured. So while capture is on, neither is added by itself: what is due appears in "Payments to check". A captured payment with the same amount within 3 days is shown together with it, as one item.

## 3. Payment capture

- **Permission:** notification access, switched on by the person in the phone's settings. Android 13 and newer may block that for an app installed from an APK until "Allow restricted settings" is chosen on its App info page. The setup screen explains both.
- **Chosen apps only:** the listener compares the app with the person's list and drops the rest without storing it. The SMS app shows private messages and login codes too, so there it also needs a chosen sender.
- **Nothing is added unseen.** Each payment waits until it is confirmed.
- **Filled in:** the account from the app or sender; the category from the last entry with the same name.
- **Not understood:** shown as text with an empty amount, never guessed.
- **Duplicates:** a repeated notification is dropped by its key. The same amount from two apps within 10 minutes gets "Maybe the same payment", because loading eSewa from a bank makes two. That one is really a transfer, so the list also offers "Moved between my accounts".

New table `captured`, one step at the end of `STEPS`:

| Column | Holds |
|---|---|
| `id`, `key` (unique) | The key stops a second copy |
| `kind` | `payment`, or `due` for a bill or repeating entry |
| `category`, `bucket`, `account` | What the entry would get |
| `app`, `sender`, `text`, `posted_at` | What arrived. The text is erased once handled |
| `amount`, `direction`, `name` | What was understood |
| `status` | `waiting`, `added` or `dismissed`. Handled rows go after 90 days |

It is cleared by "Erase all data". It is **left out of the backup** on purpose: bank messages should not sit in an unencrypted file, and the web app has no use for them. This is an exception to M-9 and needs a line there.

## 4. Notifications

The same groups as the web, each with its own switch:

| Group | When |
|---|---|
| Bills | Two days before, and on the day |
| Budget and limits | At 80% and 100%, once each per month |
| Nothing added | After 3 days and after 7, in the evening |
| End of the month | The last two days of the month, [Nepali or English](../months.md) |
| Backup | A month after the last one |

- The plan is made again at each start and after changes: cancel all, then schedule the next 30 days.
- Texts never hold amounts, because they show on the lock screen.
- No exact alarm permission. Android may deliver a few minutes late, which is fine here.
- Budget warnings are worked out only while the app is open, so a captured payment warns after it is confirmed.

## 5. Settings

Three new cards: **Lock** (switch, how soon), **Where spending comes from** (the choice above, then apps and accounts), **Notifications** (one switch, then one per group). A switch whose permission is missing says so and has a button to fix it.

## Options considered

**Reading payments**

| | A. Notifications (chosen) | B. SMS inbox | C. Statement files |
|---|---|---|---|
| Complexity | Medium | Medium | Medium, one reader per bank |
| eSewa and Khalti | Yes | Only if they send an SMS | If they export one |
| Older payments | No | Yes | Yes |
| Can see | Chosen apps, once access is given | All SMS | Only the file |
| Work for the person | Confirm | Confirm | Export and import each time |

A covers wallets and banks in one way. Its weakness is that a missed notification is gone, so C is the likely addition later.

**Lock:** a PIN of our own would work on phones without a screen lock, but adds storage, limits on guessing and a way to lose everything.

**Notifications:** our own Kotlin alarms would keep the APK smaller, but would not work in Expo Go or on an iPhone. Firebase push needs a server that knows the person's data.

## Consequences

- Easier: most spending needs one tap, and the app can be handed to someone without showing amounts.
- Harder: banks change their wording, so `core/payment.ts` needs upkeep. Each format gets a test with made-up amounts.
- Some phones stop background listeners to save battery. The app shows when it last saw a payment, so a silent stop is noticed.
- `expo-notifications` includes Firebase code that is not used. Compare the APK size before and after (M-38).
- Cash spending is still typed by hand.

## Order of work

1. [x] Lock and its Settings card
2. [x] Notifications and their Settings card
3. [ ] Collect 10 to 20 real messages, with names, numbers and amounts replaced
4. [x] `core/payment.ts` and its tests
5. [x] The Kotlin module, the `captured` table and "Payments to check"
6. [x] The choice of source, the move from Cashew, and bills as items to check
7. [x] Docs, `AGENTS.md` (M-3, M-9, M-28) and version number
8. [ ] A try of each part on the owner's phone, and the APK size before and after

## Revisit when

- Payments are missed often: add statement files (option C).
- One format has been right for months: offer to add it without asking.
- The app goes to the Play Store: check its rules on notification access first.
