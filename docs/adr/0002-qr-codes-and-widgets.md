# ADR-0002: QR codes of accounts, and home screen widgets

**Status:** Accepted. Built. My QR changed on 2026-12-27, after the first try on a phone.
**Date:** 2026-12-26
**Decider:** the owner
**Applies to:** the phone app only

## Context

Showing someone a QR to be paid means opening the bank app first. The owner wants the codes at hand, also from the home screen, and widgets for the most used parts of the app.

What the design has to respect:

- Nothing leaves the phone, and the app must keep working in Expo Go (`AGENTS.md` M-3, M-16).
- The app can be locked; a widget can't be.
- The APK should stay small (M-38).

## Decision

| Part | Choice | Instead of |
|---|---|---|
| Storing a QR | Its squares as 0 and 1 | The screenshot: 100 times larger, blurry, and it may show a name or balance |
| Reading a QR | ZXing core, on the phone | Google's ML Kit: several MB, or a download |
| Widgets | Our own Kotlin module with Android's own views | A widget library: one more large dependency |
| What a widget knows | Finished texts the app hands over | Reading the database: the rules for amounts would exist twice |
| Changing between codes | One code at a time, with arrows | Android's `StackView`, which can be swiped: on a real phone it made the codes tiny and showed two at once |

## Consequences

- Easier: being paid takes one tap, even while Masanta is locked.
- Harder: whoever holds the unlocked phone can see the chosen codes. They can only be used to pay the owner of the account. It is off or on per account.
- Amounts are off in widgets until switched on.
- To look at again: codes that change over time, and an iPhone version.
