# Cashew Updates (Phone app)

Reads Cashew's export file. The first time you check it yourself; after that, on Android, the app can bring in each new export by itself.

API side, for how a file is understood: [Imports](https://github.com/rsresta07/masanta-api/blob/main/docs/imports.md).

---

## 1. Overview

```
Cashew ── export ──> Downloads/cashew*.sql
                          │
src/cashewFolder.ts       finds and reads the newest one
src/core/cashew.ts        turns it into Nepali months
src/data/cashewSync.ts    brings it in with the choices made before
src/data/cashewImport.ts  writes it
```

| | Expo Go, iPhone | Installed Android app |
|---|---|---|
| Choose a file yourself | Yes | Yes |
| New exports by itself | No | Yes, from Android 11 |

[modules/all-files-access](../modules/all-files-access/index.ts) is a small native module that asks Android for permission to read files. In Expo Go it does not exist, and the app works without it.

---

## 2. Workflows & Edge Cases

**First import**

1. Choose the file. Up to 50 MB; it is only read, never changed.
2. Check what each category is, which accounts are for spending, and what to bring in.
3. Import. These choices are remembered.

**Updating by itself**

1. When the app comes to the front, it looks in Downloads for the newest file named `cashew*.sql` or `.sqlite`.
2. If it is newer than the last one, it is checked for damage and read.
3. Months that still come from Cashew are written again. New goals, bills and limits are added; ones you deleted here stay deleted.

**It protects your data**

| Situation | What happens |
|---|---|
| You changed a month here | Cashew stops updating that month. Home says so, and offers to take Cashew's figures again |
| The export has less than half of more than 20 known entries | It is not used, and Home says why |
| The file is damaged or empty | Nothing changes, and Home says why |
| The newest export was deleted | An older one is not used in its place |
| You choose another source under "Where spending comes from" | The updates stop; what came in stays |
| You erase all data | The updates are switched off too |

Taking Cashew's figures again removes what was typed here in that month, after a safety copy.

---

## 3. Current Scope & Limitations

- Someone has to press Export in Cashew. Cashew offers no other way to read its data.
- It only looks while the app is open, and only in Downloads.
- Nothing is written back to Cashew.

---

## 4. Source Files Reference

* [src/cashewFolder.ts](../src/cashewFolder.ts), [src/core/cashew.ts](../src/core/cashew.ts)
* [src/data/cashewSync.ts](../src/data/cashewSync.ts), [src/data/cashewImport.ts](../src/data/cashewImport.ts), [src/data/cashewMemory.ts](../src/data/cashewMemory.ts)
* [src/features/CashewUpdates.tsx](../src/features/CashewUpdates.tsx), [src/app/import.tsx](../src/app/import.tsx)
* [modules/all-files-access/](../modules/all-files-access/index.ts)
