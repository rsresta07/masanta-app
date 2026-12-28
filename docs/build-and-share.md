# Build and Share (Phone app)

How the code becomes an app on a phone.

---

## 1. Two ways to run it

| | Expo Go | Installed app |
|---|---|---|
| Needs the computer | Yes | No |
| Cashew updates by itself | No | Yes, on Android 11 and newer |
| Payment capture | No | Yes, on Android |
| Start with | `npx expo start` | `npm run apk` |
| Data | Its own | Its own. Move it with a [backup](./backup.md) |

---

## 2. Building the APK

`npm run apk` runs [scripts/build-apk.sh](../scripts/build-apk.sh):

1. Makes the `android/` folder from `app.json`. It is not in git; never edit it by hand.
2. Builds with Gradle, using half the processor at low priority so the computer stays usable. The GIF and WebP decoders and unused resources are left out, because the app shows no such pictures.
3. Signs the result and puts it in `dist/masanta.apk`.

It needs JDK 17 and the Android SDK.

| Variable | Default | For |
|---|---|---|
| `JAVA_HOME` | `~/Android/jdk-17` | JDK 17 |
| `ANDROID_HOME` | `~/Android/Sdk` | Android SDK |
| `BUILD_CORES` | Half of them | More is faster and heavier |
| `ARCH` | `arm64-v8a`, today's phones | `x86_64` for an emulator |
| `SIGNING_DIR` | `~/.budget-predictor-signing` | Your private key |

---

## 3. Signing

- `npm run signing-key` makes your private key, once. **Back that folder up and never share or commit it.**
- The build stops when that key is missing or is a different one. It compares the key's public fingerprint, `release_key` in the build script.
- `TEST_KEY=1 npm run apk` signs with the public test key, for trying things out. Such an APK can't update the real app.

**A new APK installs as an update and keeps the data** when all three hold:

| | Kept right by |
|---|---|
| Same id, `com.masanta.app` | Never change `package` in `app.json` |
| Same signing key | The check above. If the key is lost, everyone must remove the app, and its data with it |
| `versionCode` not lower than the installed one | Raise it for every version you share |

---

## 4. Releasing a version

1. Raise `version` and `versionCode` in [app.json](../app.json).
2. `npm run typecheck && npm run lint && npm test && npx expo-doctor`
3. `npm run apk`
4. Install it over the old version on your own phone. The data must still be there.
5. Push the code to `main`.
6. On GitHub: Releases, Draft a new release, a tag that matches the version, such as `v1.2.0`. Attach `dist/masanta.apk`, and say what is new, how to update and what is known not to work.

People find the newest one at [releases/latest](https://github.com/rsresta07/masanta-app/releases/latest). The app does not look for new versions itself.

Two builds with the same version can't be told apart on a phone. Raise it for a build that goes to someone else, however small the change.

---

## 5. Icon and name

- The logo is [assets/icon.svg](../assets/icon.svg); the pictures in `assets/images/` are made from it. See [DESIGN.md](../DESIGN.md).
- The id on Android is `com.masanta.app`. Changing it makes phones see a different app without the old data.

---

## 6. Current Scope & Limitations

- The APK is for 64-bit ARM phones (`arm64-v8a`) with Android 7 or newer.
- Not in any app store. People get new versions by downloading them.
- Not built for iPhone: that needs a paid Apple Developer account. Expo Go works there.
- The browser version (`npm run web`) is only for looking at the layout.
