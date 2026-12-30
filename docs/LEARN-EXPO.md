# Learn Expo with this app

You know the web app in `masanta-ui`. This guide explains the phone app by comparing the two. Keep the app open on your phone while you read: every "Try it" shows up there within a second of saving.

## 1. What is what

| Name | What it does |
|---|---|
| **React** | Components, props, state, hooks. Exactly as on the web |
| **React Native** | Draws those components with real Android and iPhone parts instead of HTML |
| **Expo** | Tools around React Native: starting, camera, files, database, building the app |
| **Expo Router** | Turns files into screens, like the Next.js App Router |
| **Expo Go** | A ready app from the store that opens your project while you develop |
| **Metro** | Bundles your code for the phone, like Turbopack does for Next.js |

There is no browser and no server. Your JavaScript runs inside the app, on the phone.

## 2. What happens when you scan the QR code

```
your computer                               your phone
npx expo start
  Metro bundles src/  ---- Wi-Fi ---->  Expo Go runs the bundle
  you save a file     ---- Wi-Fi ---->  only that part is replaced
```

- The code comes from your computer, so it must be running while you develop.
- Your **data** does not. It is a database file on the phone and is still there tomorrow.
- In the terminal: `r` reloads, `j` opens the debugger, `?` lists the rest. `console.log` prints there. Shake the phone for the developer menu.

## 3. The folders

```
masanta-app/
├── app.json            Name, icon, splash screen, colors of the app
├── package.json        Packages and commands
├── metro.config.js     Bundler settings. You will rarely touch it
├── tsconfig.json       TypeScript settings. "@/..." means "src/..."
├── assets/             Icon and splash pictures
├── tests/              Checks that run on the computer
├── modules/            Our own native code, in Kotlin
├── scripts/            build-apk.sh makes the app you install
└── src/
    ├── app/            SCREENS. Every file is a page
    ├── features/       Bigger parts of screens
    ├── components/     Small parts used everywhere: Button, Card, Field
    ├── theme.ts        Colors, spacing, corners
    ├── store.ts        How screens read and change data
    ├── data/           The database: save, change, delete, import, backup
    ├── core/           The maths: calendars and the forecast
    ├── lib/            Small helpers: formatting money, currencies
    ├── files.ts        Picking and sharing files
    ├── cashewFolder.ts Finding new Cashew exports in Downloads
    ├── capture.ts      Taking over payments read from notifications
    ├── notices.ts      Planning reminders
    ├── lock.ts         The app lock
    └── widgets.ts      Handing the home screen widgets what they show
```

`node_modules/` and `.expo/` are made for you. So is `android/`, which appears when you build the real app. Never edit it: it is made again from `app.json`.

Expo only cares about `app.json`, `package.json`, `assets/` and `src/app/`. The other folders are our own choice.

**What to open when you want to...**

| Change | Open |
|---|---|
| A color | `src/theme.ts` |
| How all buttons look | `src/components/ui.tsx` |
| The Home page | `src/app/(tabs)/index.tsx` |
| The bar at the bottom | `src/components/NavBar.tsx` |
| The More page | `src/app/(tabs)/more.tsx` |
| The form behind + | `src/app/entry.tsx` |
| What is stored | `src/data/schema.ts` |
| How the forecast is worked out | `src/core/predict.ts` |

## 4. Screens are files

| File | Address | Next.js would be |
|---|---|---|
| `src/app/(tabs)/index.tsx` | `/` | `app/page.tsx` |
| `src/app/goals.tsx` | `/goals` | `app/goals/page.tsx` |
| `src/app/loans.tsx` | `/loans` | `app/loans/page.tsx` |
| `src/app/month/[id].tsx` | `/month/12` | `app/month/[id]/page.tsx` |
| `src/app/_layout.tsx` | around everything | `app/layout.tsx` |

- `(tabs)` in brackets groups files without being part of the address, as in Next.js.
- A `_layout.tsx` says how its screens relate. The outer one is a **Stack**: screens lie on top of each other and Back removes the top one. The one in `(tabs)` is **Tabs**: the four pages of the bar side by side, each kept as you left it. The bar at the bottom is drawn once, in the outer layout, so it stays under every page.

```tsx
const router = useRouter();
router.push("/goals");                                     // open a screen on top
router.back();                                             // close it
router.push({ pathname: "/entry", params: { id: 12 } });   // send a value

const { id } = useLocalSearchParams<{ id?: string }>();    // read it (always text)
```

**Try it:** create `src/app/hello.tsx`:

```tsx
import { useState } from "react";
import { Button, Card, Screen, Txt } from "@/components/ui";

export default function Hello() {
  const [taps, setTaps] = useState(0);
  return (
    <Screen>
      <Card title="My first screen">
        <Txt>Tapped {taps} times</Txt>
        <Button title="Tap me" onPress={() => setTaps(taps + 1)} />
      </Card>
    </Screen>
  );
}
```

Then add a line to `GROUPS` in `src/app/(tabs)/more.tsx`:

```tsx
{ href: "/hello", label: "Hello", hint: "My first screen", icon: Target },
```

Open More on your phone. Delete both when you are done.

## 5. Parts instead of HTML

| Web | React Native | Remember |
|---|---|---|
| `<div>` | `<View>` | Can't hold text directly |
| `<p>`, `<span>` | `<Text>` | **All** text must be inside one, or the app crashes |
| `<button onClick>` | `<Pressable onPress>` | |
| `<input onChange>` | `<TextInput onChangeText>` | You get the text, not an event |
| a page that scrolls | `<ScrollView>` | Nothing scrolls by itself |
| a long list | `<FlatList>`, `<SectionList>` | Draws only what is on screen |
| `<dialog>` | `<Modal>` | |

We wrap these in `src/components/ui.tsx`, so screens use `Txt`, `Button`, `Card` and `Screen`.

## 6. Styling

No CSS files and no Tailwind here. A style is an object:

```tsx
<View style={{ flexDirection: "row", gap: 12, padding: 16, borderRadius: 24 }} />
```

- Names are CSS names in camelCase. Numbers have no unit.
- Everything is already flexbox, and the direction is `column`, not `row`.
- Styles do not pass down to children, apart from text inside text.
- There is no hover and no media query. Dark mode comes from `useColors()`.

**Try it:** change `primary` in `src/theme.ts` to `"#7c3aed"` and save. Change it back after.

## 7. Where data lives

The web app asks a Go server, which asks PostgreSQL. Here **SQLite**, a whole database in one file, is inside the app. That is why it works without internet or login.

```
screen  ->  store.ts  ->  data/  ->  budget.db on the phone
```

```tsx
// Read. It runs again by itself after every change.
const goals = useData((db, now) => listGoals(db, now));

// Write. You get "" when it worked, or a sentence that says what is wrong.
const problem = change((db) => deleteGoal(db, "Laptop"));
```

There is no loading spinner because reading the file takes only milliseconds.

**Follow one entry.** You tap "Add spending":

1. `src/app/entry.tsx` collects the form and calls `change(...)`.
2. `addEntries` in `src/data/entries.ts` checks it, saves it, and corrects the month and the account together.
3. `change` tells every screen that something is new.
4. Home reads again, and `src/core/predict.ts` works out the new forecast.

**Changing what is stored:** add a new step at the end of `STEPS` in `src/data/schema.ts`. Never change an old step: your phone has already run it.

## 8. Using what the phone can do

Each ability is a package. Install with `npx expo install`, which picks the version that fits:

```bash
npx expo install expo-haptics
```

| Package | Used for | Where |
|---|---|---|
| `expo-sqlite` | The database | `src/data/phoneDb.ts` |
| `expo-file-system` | Choosing and reading the Cashew file | `src/files.ts` |
| `expo-sharing` | Sending the backup file | `src/files.ts` |
| `expo-haptics` | The short vibration after saving | `src/app/entry.tsx` |
| `expo-local-authentication` | Fingerprint, face or PIN for the lock | `src/lock.ts` |
| `expo-notifications` | Reminders | `src/notices.ts` |

Expo Go contains a fixed set of these. A package outside that set needs your own build of the app, so check its docs for "Included in Expo Go".

### When there is no package for it

Android asks for a special permission before an app may read files another app saved. No Expo package asks for it, so we wrote a small one:

| File in `modules/all-files-access/` | What it is |
|---|---|
| `android/.../AllFilesAccessModule.kt` | Three functions in Kotlin, Android's own language |
| `android/src/main/AndroidManifest.xml` | Tells Android which permission the app may ask for |
| `expo-module.config.json` | Lets Expo find it |
| `index.ts` | Lets our TypeScript call it |

`src/cashewFolder.ts` uses it like any other import. In Expo Go it is `null`, because Expo Go was built without our Kotlin.

Two more work the same way: `modules/payment-capture/` reads payment notifications, and `modules/home-widgets/` draws the widgets and reads QR codes.

### Expo Go and the installed app

| | Expo Go | Installed app (`npm run apk`) |
|---|---|---|
| Code comes from | Your computer, live | Inside the app |
| You change TypeScript | Shows in a second | Build and install again |
| Our own Kotlin | Missing | Included |
| Data | Its own | Its own |

Work in Expo Go, then build when you are happy with it.

**Android and iPhone differ** now and then. `Platform.OS` tells you where you are; `src/components/DateField.tsx` is an example. A file ending in `.web.tsx` is used only in the browser.

## 9. When something breaks

| You see | It means |
|---|---|
| "Text strings must be rendered within a `<Text>` component" | Text directly in a `View`. Often `{count && <X />}` when count is 0; write `{count ? <X /> : null}` |
| Red screen | An error. The first line of our own code in the list is the place |
| "Unmatched Route" | No file in `src/app/` for that address |
| A change does not show | Press `r`. After changing `app.json` or packages, stop and run `npx expo start --clear` |
| Keeps loading on the phone | Not on the same Wi-Fi, or a firewall. Try `--tunnel` |

## 10. A good order to read the code

1. `src/app/goals.tsx`: a whole feature in one file, with a list, forms and saving.
2. `src/components/ui.tsx`: how the parts are made.
3. `src/data/goals.ts`: the database side of the same feature.
4. `src/app/_layout.tsx` and `src/app/(tabs)/_layout.tsx`: how screens are connected.

**Three exercises, easy to hard**

1. Show 10 instead of 5 latest entries on Home.
2. Add "Hide amounts" as a `Toggle` in Settings. `src/components/EyeButton.tsx` shows how it is read and changed.
3. Let a goal have an emoji: a new step in `schema.ts`, then `data/goals.ts`, the form in `goals.tsx`, and `backup.ts`.

More: [Expo tutorial](https://docs.expo.dev/tutorial/introduction/), [Expo Router](https://docs.expo.dev/router/introduction/), [React Native basics](https://reactnative.dev/docs/getting-started).
