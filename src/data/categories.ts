import type { CategoryLook } from "../core/types";
import { clean } from "../core/num";
import { localISO } from "../core/bs";
import { UserError, type Db } from "./db";

/** Every category, most used in the last 90 days first. */
export const listCategories = (db: Db, now: Date) =>
  db.all<CategoryLook>(
    `SELECT c.id, c.name, c.icon, c.color, c.bucket, COUNT(e.id) AS uses FROM categories c
     LEFT JOIN entries e ON e.category = c.name AND e.date > ? GROUP BY c.id ORDER BY uses DESC, c.name`,
    localISO(new Date(now.getTime() - 90 * 86_400_000)),
  );

export function saveCategory(db: Db, c: { id?: number; name: string; icon: string; color: string; bucket: string }) {
  if (c.id) {
    db.run(`UPDATE categories SET icon = ?, color = ?, bucket = ?, is_default = 0 WHERE id = ?`, c.icon.trim(), c.color, c.bucket, c.id);
    return;
  }
  const name = clean(c.name);
  if (!name) throw new UserError("Give the category a name.");
  if (db.get(`SELECT 1 FROM categories WHERE name = ?`, name)) throw new UserError(`${name} already exists.`);
  db.run(`INSERT INTO categories (name, icon, color, bucket) VALUES (?, ?, ?, ?)`, name, c.icon.trim(), c.color, c.bucket);
}

/** Entries keep the name; only the icon, color and place in the pickers go. */
export const deleteCategory = (db: Db, id: number) => db.run(`DELETE FROM categories WHERE id = ?`, id);
