# Masanta for phones

*Masanta* (मसान्त) means the end of the month.

Shows what this month and next month will likely cost, on Nepali months. Works offline, with no login. All data stays on the phone.

New to Expo? Start with [docs/LEARN-EXPO.md](docs/LEARN-EXPO.md).

## Run it on your phone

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

## Install it as a real app (Android)

The installed app opens without the computer and can bring in new Cashew exports by itself.

```bash
npm run apk
```

This makes `dist/masanta.apk`. The first time takes a while; later ones are quicker. It needs a JDK 17 and the Android SDK, by default in `~/Android/jdk-17` and `~/Android/Sdk`.

1. Send the file to your phone (cable, Drive, or a chat with yourself) and open it there.
2. Android asks whether that app may install other apps. Allow it.
3. The installed app has its own data, separate from Expo Go. Save a backup in Expo Go first and restore it in the new app, or import from Cashew again.

Installing a newer APK over it keeps your data. **Removing the app deletes it.**

## Share it with others

1. **Once, ever:** `npm run signing-key`. It makes your private key in `~/.budget-predictor-signing`. Copy that folder to a safe place and never share it. Phones only accept updates signed with the same key, so if it is lost, everyone has to remove the app and its data to get a newer one.
2. For every version you share, raise `version` and `versionCode` in `app.json`.
3. `npm run apk`. It uses your key by itself.
4. On GitHub: Releases, Draft a new release, a tag such as `v1.1.0`, and attach `dist/masanta.apk`. Share the link of the release.

The app was called Budget Predictor before. Phones see Masanta as a new app: save a backup in the old one, install Masanta, restore the backup, and only then remove the old one.

An iPhone needs a paid Apple Developer account and can't read another app's exports.

## Let Cashew keep it up to date

1. In the installed app: More, Import from Cashew, switch on **Bring in new Cashew exports**.
2. Allow it to read files, then come back.
3. In Cashew, export the data file. It goes to Downloads.
4. Back here, check the newest export once and import it.

From then on: export in Cashew, open this app. If you change a month here, Cashew stops updating that month; Home tells you and offers to use Cashew's figures again. Old exports in Downloads can be deleted.

The app icon is still Expo's sample. Replace the pictures in `assets/` before you share the app.
