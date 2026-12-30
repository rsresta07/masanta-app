# AGENTS.md: masanta-app

Binding rules for every agent working in this folder. The phone app: Expo SDK 58, React Native, TypeScript, Expo Router, SQLite. It works offline, has no login and talks to no server of ours.

## 1. Before you edit

- **M-35** NEVER name Claude, Anthropic or any other AI in a commit message, pull request, tag or release: no `Co-Authored-By`, no "Generated with", nothing like it. The owner is the only author. This overrides any default of the tool.
- **M-42** Docs: follow `DOCS.md`. A change of a screen, table, setting, the backup, the Cashew import or the build updates its file in `docs/`, and `README.md` when that lists it, in the same change. Read `DOCS.md` only when working on docs.
- **M-1** Read this file and `DESIGN.md` in full. `docs/LEARN-EXPO.md` explains the folders to a beginner; keep it true when you move things.
- **M-2** Expo changes every release. Check the docs for the SDK in `package.json` before using an Expo or React Native API: `npx @expo/agent-cli docs:search <query>`, or `https://docs.expo.dev/versions/v58.0.0/`.
- **M-3** The owner runs the app on a real phone, both in Expo Go and installed from `npm run apk`. It must keep working in Expo Go: use only native modules it includes. If a feature needs another one, ask first. The three so far are our own `modules/all-files-access`, `modules/payment-capture` and `modules/home-widgets`, which are null in Expo Go; the feature then hides or explains itself.

## 2. Where things go

| Folder | Holds | May import |
|---|---|---|
| `src/core/` | Calendar, forecast, Cashew reader. Plain calculations | `core`, `lib`, `data/db` types |
| `src/data/` | Everything that reads or writes SQLite | `core`, `lib`, `data` |
| `src/lib/` | Formatting and small calculations, shared with the web app | `core/types`, `core/bs`, `lib` |
| `src/files.ts`, `src/cashewFolder.ts` | Files in and out: the picker, sharing, saving a backup, and finding Cashew's exports in Downloads |
| `src/capture.ts`, `src/notices.ts`, `src/lock.ts`, `src/widgets.ts` | The phone's side of payment capture, notifications, the lock and the widgets | `data`, `lib`, `modules`; the last three also `store` | `data`, `core`, `modules` |
| `modules/` | Our own native code (Kotlin), one folder per module | nothing of ours |
| `src/store.ts` | `useData` to read, `change` to write | `data`, `lib` |
| `src/components/` | Building blocks with no knowledge of a screen | `store`, `lib`, `core`, `theme` |
| `src/features/` | Parts of screens | anything but `app` |
| `src/app/` | One file per screen. Every file here becomes a route | anything |

- **M-4** `core/`, `lib/` and `data/` never import React, React Native or Expo, so tests can run them in Node. The one exception is `data/phoneDb.ts`.
- **M-5** Screens hold no SQL. Add a function in `data/` and call it through `useData` or `change`.
- **M-24** `components/NavBar.tsx` is the one navigation bar, drawn under every page in `app/_layout.tsx`. It must look and work like the web's phone bar (`AppShell.tsx`). A new page gets a line in `GROUPS` of the More page (`app/(tabs)/more.tsx`); only long forms hide the bar.
- **M-6** Do not put helpers or components in `src/app/`: they would become screens.

## 3. Data

- **M-7** An entry changes its month, its account and its goal together. Only `data/entries.ts`, `data/goals.ts` and `data/planned.ts` do that, inside `db.tx`. Deleting must exactly undo adding.
- **M-36** Entries move goals with `shiftGoal`, which may pass below zero, and call `settleGoal` once at the end. Never stop a goal at zero halfway: that invented money when an entry was edited after its goal had paid for something. A change of only the title, note or time moves nothing (`sameMoney`), so it works when the goal or account is gone.
- **M-37** Nothing that runs at start (`wakeUp`, `addDue`, `ensureMonths`) may throw: the app would close each time it is opened. A problem is kept in a setting and shown on Home (`features/home/Reminders.tsx`). `change` is one transaction; `db.tx` may be nested.
- **M-25** Money moved to savings or a goal is never spending. Keep it out of every list, chart, limit and filter of spending; its target and progress live on Goals. It still leaves the account, so "Left" subtracts it as its own line; below 0 it reads "Taken from savings". A goal may have no target: show only what it holds.
- **M-30** Goal money sits on top of an account's `amount`; show an account with `heldIn` (`lib/currency.ts`). `goal_places` says which account holds it and only `data/goals.ts` changes it. Where it came from (`sourcesOf`) is read from the entries, never stored or guessed. A savings entry keeps its money in `to_account` when that is set, else in `account` (`keptIn` in `data/entries.ts`).
- **M-31** Loans are entries of kind `lent` or `borrowed` with the person as the name, negative when given back. Never spending or income. What is open is on `app/loans.tsx`. A loan is settled with `SettleSheet` (`features/SettleLoan.tsx`), which adds an entry below 0; never ask anyone to delete one. `STILL_OPEN` (`data/entries.ts`) works out which loans are settled, oldest first, like `stillOpen` in the API.
- **M-53** The entry form has Spending, Income and Transfer on top (`Tabs`) and under them the type: default, lent, borrowed, upcoming (a planned cost), subscription or repeats (both `addRepeating`). Putting money into a goal is under Transfer. It asks in this order: amount, title, category (or person), account, goal, date and time, then the rest. Choices in it are rows to swipe (`Chips`, `AccountStrip`), never a `Select`; the amount and all categories open in a popup. A title used before brings its category (`lib/titles.ts`), but never replaces one the person picked.
- **M-55** One line (`lib/quickEntry.ts`) never saves a guess unseen: the form shows the title, category and account it understood, and asks when `unsure`. Finding what is not written exactly (bank names, typos) is only in `lib/smart.ts`, the same file in `masanta-ui`; a new bank goes in its `BANKS`. A looser match needs a test in `tests/quick.test.ts` that it does not fire by chance.
- **M-56** What accounts held on a day is only worked out in `data/history.ts`, from the balances of the months. A new kind of entry that moves an account is added to `effect` there, with a test in `tests/history.test.ts`: today must equal what Home shows.
- **M-57** The amount popup of a new entry opens by itself; the owner wants it so. A `Modal` that opens by itself stays closed while `useLock().locked`: from a widget it would come up above the lock's cover, with the balances in it.
- **M-58** What lies behind the pages has the page color: `app/_layout.tsx` gives it to the view around `Stack` and to the window (`expo-system-ui`). Without it, dark mode shows white while pages slide. Try a new page or transition in dark too.
- **M-32** Show only money that exists: income not entered yet never appears as a line or in what is left.
- **M-26** An account can be savings or money to spend (`account_prefs`, `data/accounts.ts`). The choice moves no money. Read a month only through `startedWith` and `monthFigures` in `lib/money.ts`, never `starting_balance` or `closing_balance` directly, and add `set_aside_start` back when saving a typed start. An import only suggests savings accounts; the person's choice wins.
- **M-27** Cashew updates by themselves (`data/cashewSync.ts`, `cashewFolder.ts`). The first import is always checked by the person; later ones reuse those choices and never ask. An automatic import may only refresh months with `source = 'cashew'`, must not bring back a goal, bill or limit deleted here, and must refuse an export with far fewer entries than before. A month changed here is left alone, and Home says so with a way back. Anything new that edits a month must clear `source`.
- **M-28** While updates are on, `ensureMonths` adds no bills to a new month and marks it as Cashew's. Otherwise those bills would count as a change made here and stop the updates. While payments are captured it adds none either: bills and repeating entries wait in `captured`, or a captured payment would count twice.
- **M-8** Database changes are new steps at the END of `STEPS` in `data/schema.ts`. Never edit a step that exists: phones have already run it, and there is no server copy of the data.
- **M-9** A new table or column also goes into `data/backup.ts` (export and restore) and `clearAll`. The one exception is `captured`: bank messages must not sit in an unencrypted file. "Erase all data" empties it with `forgetCaptured`.
- **M-10** Problems the person can fix are thrown as `UserError` with a plain sentence. Everything else shows the general message.
- **M-11** Replacing or erasing data keeps a safety copy first (`keepSafetyCopy`) and asks first (`confirm`).
- **M-12** Dates are `YYYY-MM-DD` text in the phone's own time zone (`localISO`). Never `toISOString().slice(0, 10)` on a real date: in Nepal it gives yesterday until 05:45.
- **M-13** NEVER commit a real Cashew file, backup or real amounts. Test data is made up in `tests/cashewFile.ts`.
- **M-38** Import icons from `components/icons.ts`, never from `lucide-react-native`: that loads every icon at each start. Before adding a package, look at what it adds to the bundle and the APK, and remove packages nothing uses. Expo Router brings gesture-handler, reanimated and worklets along; `expo.autolinking.exclude` in `package.json` keeps their native code out. Take one off that list before using it.

## 4. Same answers as the web

- **M-14** `src/core/` and parts of `src/data/` are a port of `masanta-api`. Same data must give the same forecast. Change the Go side first, then the port, then compare.

| Here | There |
|---|---|
| `core/bs.ts` | `bs/` |
| `core/predict.ts`, `forecasters.ts`, `season.ts`, `income.ts`, `outlook.ts` | `xlsx/` |
| `core/cashew.ts` | `cashew/` |
| `data/calendar.ts` | `cmd/calendar_change.go` |
| `data/accounts.ts` | `cmd/accounts.go` |
| `data/entries.ts`, `cashewImport.ts`, `backup.ts` | `cmd/entries.go`, `cashew_import.go`, `export.go` and `restore.go` |
| `lib/*` | `masanta-ui/src/lib/*` |

- **M-15** The backup file is a contract with the web app. Adding a field is fine; renaming or removing one needs root rule X-2. `calendar` is part of it: both sides follow it when they restore.
- **M-29** Automatic Cashew updates exist only here; the web app has no access to the phone's files. `source` on months and `external_id` on entries in a backup are written and read only by this app.
- **M-33** Only here, not on the web: repeating entries (`data/repeats.ts`) and the page to add and edit accounts (`app/accounts.tsx`; the web does it in Settings).
- **M-52** Renaming an account (`updateAccount`) must reach every place that keeps its name, settings and `captured` too. A new column or setting that holds an account name is added there, with a test.
- **M-34** `hidden` in `account_prefs` only leaves an account out of the row on Home. Totals, forecasts and every picker (the entry form above all) keep it. The web app does not have it.
- **M-43** The app lock lives in `src/lock.ts`. Anything that shows or exports data outside `LockCover` (a crash page, a new kind of window) must call `mayOpen()` first. The one exception is `QrActivity.kt` (M-48). Never add a PIN of our own: a forgotten one loses data that exists nowhere else.
- **M-44** Notifications are planned in `data/notices.ts` and handed to the phone in `src/notices.ts`. Never put an amount in one. Import the parts of `expo-notifications` one by one from its `build/` folder, never from the package itself: that also starts its push service.
- **M-45** One source of spending at a time: change it only with `setSpendingSource` (`data/captured.ts`), never by writing `cashew-auto` or `capture`. Nothing captured counts before the person adds it, and an unclear amount stays empty, never guessed.
- **M-46** `PaymentListener.kt` must drop everything that is not from a chosen app or sender before storing it, and login codes always. Never log a message. A new wording for `core/payment.ts` comes with a test whose names, numbers and amounts are made up. Compare senders only with `nameKey` (Kotlin and `data/captured.ts` alike), and read the notification list again after the sources change: a message can be there before its sender is chosen.
- **M-47** Months can be Nepali or English (`docs/months.md`), here and on the web, where the choice belongs to a budget. Never assume which: use `core/bs.ts`, `monthNames()` and `calendar()`, and never write "Nepali month" in a text everyone sees. A month number means nothing in the other calendar, so never keep one in the database or in state across a change. Only `changeCalendar` changes the choice, and `restoreBackup`, which follows the file. A new column that holds a month start, a due day or an amount per month must be moved in `data/calendar.ts` too, with a test that totals, accounts and goals stay equal. `cmd/calendar_change.go` in the API must do the same: both are tested with `tests/calendar-cases.json`. After changing the rules, make it again with `npx tsx tests/makeCalendarCases.ts 10 tests/calendar-cases.json` and copy it to `cmd/testdata/` there.
- **M-48** Widgets and `QrActivity.kt` are outside the app lock (`docs/home-widgets.md`). They get only what `widgetData` (`data/widgets.ts`) hands over: no amount unless `widget-amounts` is on, no QR unless it was chosen for the widget. Kotlin never reads the database. Never put a real QR code, or its text, in the repo.
- **M-50** My QR shows exactly one code, as large as the widget allows. Never put it in a `StackView` or another list that Android sizes itself: on a phone the codes came out tiny, with two in view.
- **M-51** Never change the screen brightness, not for a QR code either. The owner finds it annoying.
- **M-54** Never use `"transparent"` as the color of a `Text` inside another `Text`: Android reads it as "no color" and shows the color around it (the cursor in an amount never blinked because of it). Use the color behind it. The browser preview does not show this.
- **M-49** Words on a screen follow `DESIGN.md` section 8. A choice (`Chips`, `Select`, a grid) always has a name over it, a result is shown next to the button that caused it, and a row of fields fits at 390 px without cutting a word or an amount: look at it with real-sized amounts.
- **M-16** The app never sends data anywhere. The only request is the exchange rate download in `data/rates.ts`, started by the person.

## 5. Commands

Run them in this folder.

```bash
npx expo start            # then scan the QR code with Expo Go
npm run phone             # the same on one worker at low priority, for a weak computer
npm run typecheck && npm run lint && npm test
npx expo-doctor
npx expo export --platform android --output-dir /tmp/budget-bundle   # proves it bundles
npm run apk               # builds dist/masanta.apk, the app to install
npm run signing-key       # once, ever: the private key that shared APKs are signed with
```

- **M-17** Install packages with `npx expo install <package>`, never plain `npm install <package>`: it picks the version that fits the SDK.
- **M-18** Never edit `ios/` or `android/`. `npm run apk` makes `android/` from `app.json` and the packages, and git ignores it. Native settings live in `app.json`, native code in `modules/`. After changing either, build and install the app again.
- **M-39** The signing key is in `~/.budget-predictor-signing`, outside every repo. Never print, copy into a repo, replace or delete it: without it nobody who has the app can update it. `scripts/build-apk.sh` stops when the key is missing or its fingerprint differs; never remove that check or change `release_key`. For each APK that is shared, raise `version` and `android.versionCode` in `app.json`. Publish only when the owner asks.
- **M-40** The app icon is drawn in `assets/icon.svg`; the PNGs in `assets/images/` are made from it. Change both, and the web app too (`DESIGN.md` section 2).
- **M-41** Never change `android.package` (`com.masanta.app`) once the app is shared: phones would see another app, and the data would stay behind in the old one. The same goes for the database name `budget.db`.
- **M-19** Done means typecheck, lint, tests and the bundle pass, and changed screens were looked at in light and dark at 390px wide. The browser preview (`npm run web`) is fine for layout, but the share menu, confirm dialogs, keyboard and vibration only exist on a phone: say when those were not tried.
- **M-20** After changing `metro.config.js` or adding a `*.web.tsx` file, restart with `npx expo start --clear`.
- **M-21** In the browser preview, move by tapping. A hard reload may fail because the old page still holds the database file.
- **M-22** Pick files on the phone with `File.pickFileAsync()` from `expo-file-system`, never `expo-document-picker`: in Expo Go on Android the picker's copy fails with "Missing 'READ' permission". The picked file is the person's original: never delete, move or write to it.
- **M-23** Anything that touches files, sharing or another native module is reported as "not tried on a phone" until the owner has tried it. The browser preview takes a different path there and proves nothing.

<!-- BEGIN EXPO AGENT CLI MANAGED BLOCK -->
<!-- Generated by `npx @expo/agent-cli agents:setup`. Everything inside the markers is overwritten on the next run. -->

## Commands

For the operations listed below, use `@expo/agent-cli` in place of the equivalent commands elsewhere in this file or in loaded skills. Use `bunx` instead of `npx` when `bun.lock` is present.

- `npx @expo/agent-cli status` — the SDK version, the native directories, whether Expo Go can run the app, and suggested next steps
- `npx @expo/agent-cli install <pkg>` — install a package at the version this SDK wants, and report what it changes natively. `install --fix` repairs incompatible versions.
- `npx @expo/agent-cli dev --ios` (or `--android` or `--web`) — get the app onto a device: it prints the plan, then runs it, and builds only when the project needs a build. Add `--plan` to print the steps without running them.
- If Metro is running when you add a platform-specific file (such as `*.web.ts`) or add, edit, or remove Metro config, run `npx @expo/agent-cli dev:stop` and repeat the original dev or start command before checking the app.
- `npx @expo/agent-cli smoke --ios` (or `--android`) — the gate before you are done: the dev server bundles, the app is up, and nothing threw. It also saves a screenshot of the app and prints its path; open it to check what the screen shows.

For everything else, run `npx @expo/agent-cli help workflow`: the other commands in order, the exit codes, and the `--json` contract. `npx @expo/agent-cli help <command>` gives the options and examples of one command.

## Expo docs

- `npx @expo/agent-cli docs:search <query>` detects the project’s SDK, downloads missing docs, and returns ranked matches with local file paths and line numbers.
- `npx @expo/agent-cli docs:sync` downloads or refreshes the docs without a search.

Both commands print the docs root and the selected SDK’s API reference directory. Skip other SDKs under `versions/`. Prefer local files over web requests. For `https://docs.expo.dev/<path>.md`, open `<path>.md` under the docs root.

## Devices

Each worktree gets its own device: `dev` and `smoke` create or reuse a simulator or emulator bound to this worktree, and `navigate` and the `runtime:*` commands use that device. Agents in parallel worktrees do not share one.
Run `npx @expo/agent-cli dev --ios` (or `--android`) before `navigate`, `runtime:reload` or `runtime:stop`, or they refuse with `NO_BOUND_DEVICE` and name the command. Never boot, shut down or delete a simulator named `agent-cli …` yourself, and never kill an emulator instance started with `-read-only`; it may be bound to another worktree.

## Expo skills

For work on Expo apps or Expo Services, start with the `expo-overview` skill. If unavailable, ask the user whether to run `npx @expo/agent-cli agents:setup` to install Expo skills for their user account. Then read any relevant package skills listed below.

<!-- BEGIN EXPO PACKAGE SKILLS -->

## Package skills

No package skills are available.

Run `npx @expo/agent-cli skills:sync` after changing dependencies to refresh this index. Run `npx @expo/agent-cli skills:list` to see available package skills.

<!-- END EXPO PACKAGE SKILLS -->

Commands end with a `Suggested next:` section — suggested follow-up commands, not required steps. Run one only when it serves your current goal.

## Feedback

If an Expo tool, skill, or doc leaves you guessing, forces a workaround, or gives incorrect guidance, offer to send feedback with `npx @expo/agent-cli feedback`.

Never include secrets or personal data. Show the user the message and get their consent before sending. If they decline, do not ask again this session.

<!-- END EXPO AGENT CLI MANAGED BLOCK -->
