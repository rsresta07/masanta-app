# Backup (Phone app)

One JSON file with everything, in the same format as the website. It is the way to a new phone, to the website, and back.

API side, with every field: [Backup and export](https://github.com/rsresta07/masanta-api/blob/main/docs/backup-and-export.md).

---

## 1. Workflows & Edge Cases

**Save** (More, Settings, Backup): the app makes the file and opens the share sheet, so you choose where it goes.

**Restore** replaces everything on the phone, all or nothing. Broken parts are skipped and counted.

**Undo:** before a restore, an erase, a change between Nepali and English months, or a Cashew import that replaces months, the app keeps a copy of everything. *Undo the last big change* brings it back. There is one copy, inside the app, so it does not survive removing the app.

**Reminder:** Home shows a small warning when the last backup is 30 days old and there are 20 entries or more. It is there for one day, then again a month later. Not while Cashew updates are on, because Cashew has the same data.

---

## 2. What only this app writes

| Key | Holds |
|---|---|
| `goal_moves` | Every movement of the goals |
| `cashew` | The choices made at the Cashew import |
| `source` on a month, `external_id` on an entry | What came from Cashew |
| `account_qrs` | [QR codes of accounts](./home-widgets.md) |
| `hidden` in `account_prefs` | Accounts not shown on Home |

`calendar` is `english` when the months are [English ones](./months.md), and missing for Nepali. The website writes it too, and restoring follows it on both sides.

The website skips the ones in the table, so they are lost when a file goes phone, website, phone.

**The format is a contract with the website.** Adding a field is fine. Renaming or removing one breaks files people already saved.

---

## 3. Current Scope & Limitations

- The app can't merge a backup into what is there; the website can.
- The file is not encrypted. It holds the QR codes too.
- Nothing is saved automatically.

---

## 4. Source Files Reference

* [src/data/backup.ts](../src/data/backup.ts): the format, saving, restoring, the reminder
* [src/files.ts](../src/files.ts): picking and sharing files
* [src/app/settings/backup.tsx](../src/app/settings/backup.tsx)
