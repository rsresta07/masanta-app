# DESIGN.md: masanta-app

How the phone app looks, reads and behaves. It is the same product as the web app, so names, colors and wording match `masanta-ui/DESIGN.md`. This file covers what is different on a phone.

## 1. Principles

1. **The prediction comes first.** Home opens with the accounts and the graph of what they held, then right away what this month and next month will likely cost. A figure is shown once: how a total is made up unfolds under it (`Total`). A list on Home shows five at most, with *See more* to its own page.
2. **A guess looks like a guess.** It says "likely" and comes with a range and how far off past ones were. No amount is rounded to whole rupees, so the figures on a screen always add up.
3. **One thumb.** Main actions sit in the lower half. Nothing needs a hover, a long press or a hidden swipe.
4. **Plain words.** Written for someone who has never used a budget app.

## 2. Name, logo and colors

The app is **Masanta** (मसान्त), "the end of the month". The label under the icon is just "Masanta"; a store page says "Masanta: Budget Predictor".

The logo is an M whose last stroke stops at a marigold: the last day of the month, and the full stop. Background `#14532f`, M `#f4faf5`, marigold in rings of `#ee8420` and `#f7b538`. It is drawn in `assets/icon.svg`, the same file as `public/icons/logo.svg` in `masanta-ui`; every picture in `assets/images/` is made from it. On Android the mark stays inside the middle of the picture, because phones cut icons into circles. The browser tab icon (`favicon.png`) is the marigold alone, without background. The two marigold colors are for the logo only, never for a button, a state or a chart.

All colors live in `src/theme.ts`. Get them with `useColors()`; never write a hex value in a screen.

| Name | Light | Dark | Use |
|---|---|---|---|
| `background` | `#edf6f0` | `#0f1411` | Behind cards, inside fields |
| `card` | `#ffffff` | `#1b221e` | Cards, sheets, bottom bar |
| `foreground` | `#19231d` | `#e9eeea` | Text and amounts |
| `mutedText` | `#56615a` | `#a7b1aa` | Labels and explanations |
| `primary` | `#1d6944` | `#71d29d` | Main button, chosen item, income, "on track" |
| `secondary` | `#e1eee5` | `#27312b` | Other buttons, chips not chosen |
| `muted` | `#ebf0ec` | `#2a312d` | Bar tracks, pressed rows |
| `warning` | `#8f5816` | `#efba64` | Might go wrong |
| `loan` | `#1c64b8` | `#7db8f7` | Lent or borrowed money that is still open |
| `destructive` | `#b72d29` | `#f97770` | Money spent, over the limit, delete, errors |
| `chart1` to `chart3` | blue, orange, green | same, adjusted | Charts with more than one series |

- Color never carries a meaning alone: a word or a sign says it too.
- Category colors come from the person's own categories and appear only on icons and bars.
- A QR code is always black on white with its empty border, also in dark, or phones can't read it.
- The widgets repeat these colors in `modules/home-widgets` (`values/`, `values-night/`). Change both.
- Transparent versions are made with `tint(color, 0.15)`.

## 3. Type

The phone's own font. Sizes are kinds of `<Txt>`; do not set `fontSize` elsewhere without a reason.

| Kind | Size | Use |
|---|---|---|
| `hero` | 36 bold | One per card at most: the figure the card is about |
| `title` | 17 bold | Card and sheet titles, totals |
| `value` | 16 medium | What is in a field |
| `body` | 15 | Everything else |
| `small` | 13 | Labels, dates, explanations. Nothing smaller, except chart labels |

- Amounts use `<Txt amount>`, so digits line up.
- Text follows the size set on the phone. Let it wrap; cut with `lines={1}` only for names people typed.

## 4. Space and shape

- `space`: 4, 8, 12, 16, 20. Screen edge 16, inside a card 20, between cards 16.
- `radius`: fields 14, cards 24, sheets 28, buttons and chips fully round.
- One card level. Never a card inside a card, no shadows, no outlines around cards.
- Everything tappable is at least 44 high. Buttons with only an icon need a `label` for screen readers.

## 5. Moving around

```
Bar:   Home   Transactions   [ + ]   Budget   More
                               |                |
                          entry form       page with three cards: your money, look back and ahead, set up
                         (whole screen)
```

- The bar is the same as the web's on a phone: 64 high, icon 20 with an 11 label, + in a 48 circle.
- It stays under **every** page, so any page is one tap away. Only the long forms (entry, edit month) hide it.
- On a page from More, "More" is the chosen item in the bar.
- Four items and the + are the limit. New pages go on the More page, in the card they belong to. Its rows are at least 68 high, with nothing cut off.
- A page slides in and has a back arrow, which returns to where you were. A short form opens in a `Sheet` from below.
- Android's Back button must always do the same as the arrow or the X.
- Icons on the bar always have a word under them.

## 6. Building blocks

Use these from `src/components/` before making something new.

| Need | Use |
|---|---|
| A page that scrolls and makes room for the keyboard | `Screen` |
| A group of things | `Card` with `title`, `note`, `right` |
| Name on the left, amount on the right | `Fact` |
| The main choice of a page, two or three | `Tabs`: equal parts in one bar on top |
| Something that can wait until it is asked for | `FoldCard`: title and one line, opens on a tap |
| Pick one | `Chips`, inside `Labeled` unless the card title already asks the question: a row to swipe that keeps the chosen one in sight, with a `detail` line for amounts. `wrap` when all should be seen at once |
| Pick an account, a category | `AccountStrip`, `CategoryPicker`: the same row. Categories also have a field that opens a popup with all of them as small tiles, a search, and *New* |
| A page on top of a form | `Page`, which keeps what was typed. For making a category |
| How something is shown: a filter, a time, a type | `PopupButton` with `SlidersHorizontal`: its popup drops down right under it, or is a `Sheet` when the button is lower on the screen. With more than one choice in it, it ends with *Done*; each choice works right away. Never rows of choices on the page itself. When it needs scrolling, a page |
| Open a page from a list | `LinkRow`, with how it is set now under the name |
| A setting | `FoldRow`: the same row, and what can be changed unfolds under it. Not a popup. Only Backup has a page |
| A title | `TitleField`: titles used before in a list under it while typing |
| Pick one of many, outside the entry form | `Select`: a dropdown right under the field, or above it when there is no room. Never a list from below |
| Type text, an amount, a date | `Field`, `AmountField`, `DateField`. All are drawn with `useFieldBox` and `FieldInside`: the name small inside the box, the value under it, a green outline while in use. A new kind of field uses them too. In a long form, `PlainFields` around them takes the boxes away and leaves a thin line under each (the entry form) |
| The amount of an entry | `AmountButton` and `AmountSheet`: the number pad as a popup, with the accounts |
| Any number | `AmountField`, which opens our own number pad in the form, under the field, does sums and has a cursor that a tap moves. Only `AmountSheet` covers the page. Put fields that share a line in one `PadRow`. Never the phone's number keyboard. `signed` where it may be below 0 |
| A date | `DateField`: a calendar of the chosen months in the form, with the day in the other calendar small. Never the phone's own calendar |
| A time | `TimeField`: AM or PM, hour and minute, in the form |
| On or off | `Toggle` |
| Short form | `Sheet` |
| Something that can't be undone | `confirm`, with what happens in one sentence |
| What went wrong | `Problem`, just above the button |
| How much of a limit is used | `Bar` |
| Months compared | `BarChart` |
| One amount over time | `TimeChart`, in `primary` |

- When the app keeps itself up to date, Home says how fresh the figures are in one `small` line. It becomes a card only when something needs a look, with the button that fixes it.
- What happened, or went wrong, stands right next to the button that was tapped, never at the top of a long page.
- Sections that fold do so each by itself: opening one never closes another.
- One primary button per screen or sheet. The rest are `secondary` or `ghost`.
- A form with many lines shows them to read; a tap opens one in a `Sheet` to change or remove (Edit month). Never a page full of fields.
- Long lists use `SectionList` or `FlatList`, never `Screen` with hundreds of rows.
- Forms: amount first, then title, category, account, goal, date and time. Remember the last account. Never clear a form after an error.

## 7. Amounts

- Always through `formatNPR` or `formatMoney` (other currencies), with the decimals kept. `formatCompact` ("14.7k") is for chart axes only. They also show `NPR XXXX` when amounts are hidden.
- What can be spent each day is two figures side by side, from the accounts and from the budget, each with what is left (`dailyParts`).
- Home shows the accounts, empty ones too, in one row to swipe without a scrollbar: name and amount only, and *Edit accounts* at the end. The person can leave some out on the Accounts page; the total and every account picker still have them.
- In lists, money spent gets `-` and red (`destructive`); income and money back get `+` and green (`primary`). Transfers and savings are neither: they stay grey. Lent and borrowed money is blue (`loan`) until it is settled, then grey, like the entry that settles it (`loanIsOpen`). Totals called Income and Spent have the same colors; lists of categories, balances and guesses at the top of a card do not.
- Spent and saved are separate everywhere. Savings are never called spending.

## 8. Words

- **Needs, Wants, Savings**, never the stored names (`Fundamentals`, `Fun Bucket`, `Future You`).
- "Income", never "expected income" or "net income".
- "will likely cost", never "projected" or "forecasted".
- Buttons say what happens: "Add spending", "Restore a backup". Not "Submit" or "OK". One that records something is said by the person: "I paid it", "Got it back". Never a word that could be a state, such as "Paid".
- A field asks its question when the name alone could be misread: "Which account did you pay from?", not "Paid from".
- **Needs, wants** and other words of our own are explained where they are chosen, in one line.
- Never a second forecast that says something else than the one above it.
- An account is for **Spending** or **Saving**. The two groups are "Money to spend" and "Savings".
- An error says what to do: "Enter an amount greater than 0."
- An empty list says how to fill it. No jokes, no exclamation marks.

## 9. Motion and feel

- Only the movements the phone gives: pages slide, sheets rise while the dark behind them fades in place. No extra animation, apart from the blinking cursor in an amount.
- One short vibration when an entry is saved. Nowhere else.

## 10. Check before done

- Light and dark, 390 wide, and with large text on the phone.
- Amounts hidden: no real figure is left on the screen.
- Empty app, one entry, and years of data.
- Keyboard open: the field and the button can be reached.
