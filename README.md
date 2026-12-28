# masanta-app

**Masanta** is a budget app for Nepali months, or English ones if you prefer. It shows what this month will likely cost, what next month will, and how much you can still spend. *Masanta* (मसान्त) means the end of the month.

This is the phone app, made with Expo and React Native. It works offline, with no login, and keeps its data on the phone ([privacy](./docs/data-and-storage.md#4-privacy)). There is also a [website](https://github.com/rsresta07/masanta-ui) with its own [API](https://github.com/rsresta07/masanta-api); this app never calls either.

## What it does

- Predicts this month and next month from your own past, with Dashain and Tihar taken into account
- Tracks spending, income, transfers, loans, goals and accounts in several currencies
- Adds entries that repeat by itself
- Reminds you of bills, limits, the end of the month and backups
- Plans ahead: bills, limits, debts, cash flow, net worth
- Reads Cashew exports, on Android by itself
- Notes payments from your bank and wallet notifications, on Android, for you to check
- Keeps the QR code of each account, and shows it, your month and a goal in widgets on the home screen, on Android
- Locks with your fingerprint, face or the phone's PIN
- Saves a backup that the website can open too

New to Expo? Start with [docs/LEARN-EXPO.md](docs/LEARN-EXPO.md).

## Install it (Android)

1. On your phone, open the [latest release](https://github.com/rsresta07/masanta-app/releases/latest), download `masanta.apk` and open it.
2. Android asks whether your browser may install apps. Allow it.

It needs Android 7 or newer on a 64-bit phone. **To update**, open the newer APK and press Update. Don't remove the old app first: that deletes your data.

## Run the code on your phone

1. Install **Expo Go**: from the App Store on an iPhone, or from [expo.dev/go](https://expo.dev/go) on Android (choose SDK 58).
2. Connect the phone and this computer to the same Wi-Fi.
3. In this folder:

   ```bash
   npm install        # the first time only
   npx expo start
   ```

4. Scan the QR code: with the Camera app on an iPhone, or inside Expo Go on Android.

| Problem | Try |
|---|---|
| It keeps loading or can't connect | The computer's firewall may block the phone. On Ubuntu: `sudo ufw allow from 192.168.1.0/24 to any port 8081 proto tcp` (use your own network's numbers). Or run `npx expo start --tunnel`, which also works across networks |
| "Project is incompatible with this version of Expo Go" | Install the Expo Go for SDK 58 from expo.dev/go |
| Strange errors after changing packages | `npx expo start --clear` |

## Bring your data

- **From Cashew:** export the data file in Cashew, get it onto the phone, then More, Import from Cashew.
- **From the web app:** export the JSON backup in its Settings, then More, Settings, Restore a backup.

Save a backup now and then (More, Settings). Removing the app or Expo Go removes the data.

## Commands

| Command | Does |
|---|---|
| `npx expo start` | Starts the app for your phone |
| `npm run phone` | The same, but easy on a weak computer: Expo Go only, one worker, low priority |
| `npm test` | Checks calculations, the import and backups with made-up data |
| `npm run typecheck` | Finds type mistakes |
| `npm run lint` | Finds common code mistakes |
| `npm run apk` | Builds the app to install on an Android phone |
| `npm run signing-key` | Once, ever: makes the private key for APKs you share |
| `npm run web` | Preview in a browser, for layout only |

Before pushing: `npm run typecheck && npm run lint && npm test && npx expo-doctor`.

## Structure

```
.
├── src/
│   ├── app/            # One file per screen
│   ├── components/     # Shared parts: buttons, cards, bar, fields
│   ├── features/       # Parts that know the budget
│   ├── core/           # Calendar, forecast and Cashew reader, the same as in the API
│   ├── data/           # Tables, and reading and changing them
│   ├── lib/            # Helpers
│   └── store.ts        # How screens read and change data
├── modules/            # Our own native code for Android: reading Downloads, payment notifications, and widgets
├── scripts/            # Building and signing the APK
├── tests/              # Run on the computer, no phone needed
├── assets/             # Logo and icons
└── docs/               # Documentation
```

## Documentation (`docs/`)

| Topic | What it covers |
|---|---|
| [Learn Expo](./docs/LEARN-EXPO.md) | For beginners: how Expo works and what each folder is for |
| [Data and storage](./docs/data-and-storage.md) | The database, reading and changing it, what happens when the app opens |
| [Screens](./docs/screens.md) | Every screen, and where its parts are |
| [Entries, accounts and goals](./docs/entries-and-goals.md) | What an entry changes, repeating entries |
| [Nepali or English months](./docs/months.md) | The choice, and what happens to old months when it changes |
| [Forecast](./docs/forecast.md) | Which file mirrors which in the API |
| [Cashew updates](./docs/cashew-updates.md) | First import, and updating by itself |
| [App lock](./docs/app-lock.md) | Fingerprint, face or PIN, and when it asks |
| [Payment capture](./docs/payment-capture.md) | Reading payments from bank and wallet notifications, and checking them |
| [Notifications](./docs/notifications.md) | What the phone reminds you of, and when |
| [QR codes and widgets](./docs/home-widgets.md) | The QR of an account, and the four home screen widgets |
| [Backup](./docs/backup.md) | Saving, restoring, undo |
| [Build and share](./docs/build-and-share.md) | APK, signing, releases |
| [Decision 1: lock, payment capture, notifications](./docs/adr/0001-lock-capture-notifications.md) | Why they work this way, and what is built |
| [Decision 2: QR codes and widgets](./docs/adr/0002-qr-codes-and-widgets.md) | Why they work this way |

How to write these: [DOCS.md](./DOCS.md). Look and feel: [DESIGN.md](./DESIGN.md). Rules for changing the code: [AGENTS.md](./AGENTS.md).

## Build the app yourself (Android)

The installed app opens without the computer and can bring in new Cashew exports, or read payment notifications, by itself.

```bash
npm run apk
```

This makes `dist/masanta.apk`. The first time takes a while; later ones are quicker. It needs a JDK 17 and the Android SDK, by default in `~/Android/jdk-17` and `~/Android/Sdk`.

1. Send the file to your phone (cable, Drive, or a chat with yourself) and open it there.
2. Android asks whether that app may install other apps. Allow it.
3. The installed app has its own data, separate from Expo Go. Save a backup in Expo Go first and restore it in the new app, or import from Cashew again.

**Updating:** open the newer APK and press Update. Do not remove the old app first: that deletes your data.

## Share it with others

1. **Once, ever:** `npm run signing-key`. It makes your private key in `~/.budget-predictor-signing`. Copy that folder to a safe place and never share it. Phones only accept updates signed with the same key, so if it is lost, everyone has to remove the app and its data to get a newer one.
2. For every version you share, raise `version` and `versionCode` in `app.json`.
3. `npm run apk`. It uses your key by itself.
4. On GitHub: Releases, Draft a new release, a tag that matches the version, such as `v1.2.0`, and attach `dist/masanta.apk`. Share the link of the release.

Only once: the app was called Budget Predictor before, and phones see Masanta as a new app. So save a backup in the old one, install Masanta, restore the backup, and only then remove the old one.

An iPhone needs a paid Apple Developer account and can't read another app's exports.

## Let Cashew keep it up to date

1. In the installed app: More, Import from Cashew, switch on **Bring in new Cashew exports**.
2. Allow it to read files, then come back.
3. In Cashew, export the data file. It goes to Downloads.
4. Back here, check the newest export once and import it.

From then on: export in Cashew, open this app. If you change a month here, Cashew stops updating that month; Home tells you and offers to use Cashew's figures again. Old exports in Downloads can be deleted.
