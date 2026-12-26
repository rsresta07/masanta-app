# DOCS.md: Phone App Documentation Standard (`masanta-app`)

How to write and maintain `docs/` and `README.md` in this repository.

---

## 1. When to update docs

In the same change whenever you:

- add, rename or remove a screen
- add a step to `src/data/schema.ts`, or a key in `settings`
- change what the backup file holds
- change how Cashew files are found, read or brought in
- change permissions, the build script, signing or the version of Expo

---

## 2. File naming and location

- One file per topic: `docs/<kebab-case-name>.md`. `docs/LEARN-EXPO.md` is the one exception: a guide for beginners.
- Running it, screens, folder tree and the docs index: [README.md](./README.md).
- Look and feel stay in `DESIGN.md`. Rules for changing the code stay in `AGENTS.md`. Docs explain how things work; they do not repeat either.

---

## 3. Structure of a topic

```markdown
# <Topic> (Phone app)

One or two sentences, and a link to the matching API or web doc.

## 1. Overview                      ASCII tree or short list of the parts
## 2. Data                          tables and settings it uses
## 3. Workflows & Edge Cases        numbered steps, refusals, limits
## 4. Current Scope & Limitations   what is missing, or differs from the website
## 5. Source Files Reference        links
```

Leave out a section that does not apply, and renumber.

---

## 4. Mandatory rules

1. **Ground truth only.** Check every screen, table, setting and limit in the code before writing it down. Never describe a plan as if it exists; say what is missing under Current Scope & Limitations.
2. **Relative links inside this repository**, never `file://` or a path on your computer. Link to the API and web repositories by their GitHub address: they are separate repositories, so `../../masanta-api` breaks on GitHub. Put `<...>` around a path with brackets: `[Home](<../src/app/(tabs)/index.tsx>)`.
3. **Keep the index in step.** A new file gets a line in the docs table in [README.md](./README.md).
4. **Do not copy what the API doc explains.** The calculations are the same; link to them and write down only what differs.
5. **Short and scannable.** Tables and lists before paragraphs.
6. **Nothing private.** No real amounts, Cashew files, backups or signing keys.

---

## 5. Checklist

- [ ] Every relative link opens an existing file.
- [ ] No `file://` links and no absolute paths of your own computer.
- [ ] Every screen in `src/app/` is in [docs/screens.md](./docs/screens.md).
- [ ] Every table in `src/data/schema.ts` is in [docs/data-and-storage.md](./docs/data-and-storage.md).
- [ ] `README.md` lists every file in `docs/`.
