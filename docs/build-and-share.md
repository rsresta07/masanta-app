# Build and Share (Phone app)

How the code becomes an app on a phone.

---

## 1. Two ways to run it

| | Expo Go | Installed app |
|---|---|---|
| Needs the computer | Yes | No |
| Cashew updates by itself | No | Yes, on Android 11 and newer |
| Start with | `npx expo start` | `npm run apk` |
| Data | Its own | Its own. Move it with a [backup](./backup.md) |

---

## 2. Building the APK

`npm run apk` runs [scripts/build-apk.sh](../scripts/build-apk.sh):

1. Makes the `android/` folder from `app.json`. It is not in git; never edit it by hand.
2. Builds with Gradle, using half the processor at low priority so the computer stays usable.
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
- Android only updates an app when the new version is signed with the same key. If the key is lost, everyone must remove the app, and its data with it.
- Without your key the script uses the public test key. That is fine for your own phone, not for sharing.

---

## 4. Releasing a version

1. Raise `version` and `versionCode` in [app.json](../app.json).
2. `npm run typecheck && npm run lint && npm test && npx expo-doctor`
3. `npm run apk`
4. Install it over the old version on your own phone. The data must still be there.
5. On GitHub: Releases, Draft a new release, a tag such as `v1.1.0`, attach the APK.

---

## 5. Icon and name

- The logo is [assets/icon.svg](../assets/icon.svg); the pictures in `assets/images/` are made from it. See [DESIGN.md](../DESIGN.md).
- The id on Android is `com.masanta.app`. Changing it makes phones see a different app without the old data.

---

## 6. Current Scope & Limitations

- Not in any app store. People get new versions by downloading them.
- Not built for iPhone: that needs a paid Apple Developer account. Expo Go works there.
- The browser version (`npm run web`) is only for looking at the layout.
