# App Lock (Phone app)

An optional lock on the whole app. It uses what the phone is unlocked with: fingerprint, face, PIN, pattern or password. Off until switched on, at the first start or in Settings.

Why it works this way: [Decision 1](./adr/0001-lock-capture-notifications.md).

---

## 1. Overview

```
app/_layout.tsx          tells the lock when the app starts, leaves and comes back
├── src/lock.ts          decides, and asks the phone
│   └── src/lib/lock.ts  the times, plain calculations with tests
└── features/LockCover   covers every screen and open sheet
```

---

## 2. Data

| Setting | Holds |
|---|---|
| `app-lock` | `1` on, empty off, `lost` when the phone's own screen lock was removed |
| `app-lock-after` | Seconds away before it locks: `0`, `60` or `300`. Empty means 60 |

Neither is in a backup.

---

## 3. Workflows & Edge Cases

- It asks at every start, and after being away for the chosen time.
- While the app is not in front it is covered, even before it locks. The screens stay underneath, so a half-typed entry is kept.
- Switching the lock on or off asks first.
- There is no PIN of the app itself. The phone's PIN always works when a finger or face does not.

| Situation | What happens |
|---|---|
| The phone has no screen lock | The lock can't be switched on |
| The phone's screen lock is removed later | The app opens, the lock goes off, and Home says so |
| The clock is set back | It locks |
| A screen crashes while locked | "Save a backup" asks first |

While the lock is on, screenshots are blocked and the app is blank in the list of recent apps.

---

## 4. Current Scope & Limitations

- [Widgets](./home-widgets.md) are outside the lock, and so is the full-screen QR code the My QR widget opens. They show no amounts and no codes you did not allow.
- It is a door, not encryption. The database and backup files are not encrypted.
- Face ID does not work in Expo Go on an iPhone; the passcode does.
- The browser preview has no lock.

---

## 5. Source Files Reference

* [src/lock.ts](../src/lock.ts), [src/lib/lock.ts](../src/lib/lock.ts)
* [src/features/LockCover.tsx](../src/features/LockCover.tsx), [src/features/LockCard.tsx](../src/features/LockCard.tsx)
* [tests/lock.test.ts](../tests/lock.test.ts)
