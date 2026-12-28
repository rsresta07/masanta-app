# QR Codes and Widgets (Phone app)

Each account can keep the QR code people pay into. Four widgets put parts of the app on the home screen. Both need the installed app on Android; in Expo Go and on an iPhone they say so or hide.

Why it works this way: [Decision 2](./adr/0002-qr-codes-and-widgets.md).

---

## 1. Overview

```
picture ──> HomeWidgetsModule (Kotlin, ZXing) ──> dots ──> account_qrs
                                                             │
every change ──> src/widgets.ts ──> data/widgets.ts          │
                      │             finished texts, chosen QRs
                      v
              private file of the app ──> the widgets draw it
```

| Widget | Shows | A tap |
|---|---|---|
| Quick add | Spending, Income, To a goal | Opens the form with that chosen |
| This month | How much of your money is spent | Home |
| Goal | How far one goal is | Goals |
| My QR | The chosen QR codes, one at a time | That code over the whole screen |

---

## 2. Data

| Where | Holds |
|---|---|
| `account_qrs` | One row per account: `dots`, the squares of the code as 0 and 1, row by row; `widget`, whether My QR shows it |
| `widget-amounts` | `1` when widgets may show amounts |
| `widget-goal` | The goal to show. Empty: the one closest to done |

The picture itself is not kept. The dots take 2 to 4 KB and stay sharp at any size.

---

## 3. Workflows & Edge Cases

**Adding a QR:** More, Accounts, *Add QR*, then a picture or screenshot from the bank or wallet app. A code made for a single payment is accepted with a warning, because it may stop working.

**Adding a widget:** Settings, Widgets, *Add*. If the home screen can't be asked, the card says how to do it by hand.

- My QR shows one code at a time. The arrows show the next one, and each widget remembers its own.
- Renaming an account keeps its QR. Removing the account removes it.
- After the month ends, This month asks to open the app instead of showing old figures.

**Widgets are outside the [app lock](./app-lock.md).** Anyone holding the unlocked phone sees them, so:

- amounts are left out until *Show amounts in widgets* is on, and always while the eye hides amounts;
- only QR codes with *Show in the My QR widget* on are handed over. The full-screen code opens without the lock and leads nowhere else. It keeps the screen on and leaves the brightness alone.

---

## 4. Current Scope & Limitations

- **Known problem:** on one phone My QR says "No QR here yet" although a code is switched on for it. The cause is not known. On an emulator with Android 12 the same APK shows the code, also after an update and a restart.
- Quick add, This month and Goal are not tried on a phone yet.
- One QR per account, and the same goal in every Goal widget.
- Widgets change when the app is opened or something is changed in it.
- The website has neither. A [backup](./backup.md) that goes through it loses the QR codes.

---

## 5. Source Files Reference

* [modules/home-widgets/](../modules/home-widgets): the widgets, reading and drawing QR codes
* [src/widgets.ts](../src/widgets.ts), [src/data/widgets.ts](../src/data/widgets.ts), [src/data/qrs.ts](../src/data/qrs.ts), [src/lib/qr.ts](../src/lib/qr.ts)
* [src/features/QrSheet.tsx](../src/features/QrSheet.tsx), [src/features/WidgetsCard.tsx](../src/features/WidgetsCard.tsx)
* [tests/widgets.test.ts](../tests/widgets.test.ts)
