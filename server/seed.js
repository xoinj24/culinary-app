import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function seed() {
  try {
    const raw = await fs.readFile(path.join(__dirname, "../db.json"), "utf-8");
    const parsed = JSON.parse(raw);
    const recipes = Array.isArray(parsed.recipes) ? parsed.recipes : [];

    for (const r of recipes) {
      await pool.query(
        `INSERT INTO recipes (id, title, category, servings, cookingTime, ingredients, instructions, favorite)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           title = VALUES(title),
           category = VALUES(category),
           servings = VALUES(servings),
           cookingTime = VALUES(cookingTime),
           ingredients = VALUES(ingredients),
           instructions = VALUES(instructions),
           favorite = VALUES(favorite)`,
        [
          String(r.id),
          r.title,
          r.category,
          Number(r.servings),
          Number(r.cookingTime),
          JSON.stringify(r.ingredients || []),
          r.instructions,
          Boolean(r.favorite)
        ]
      );
    }

    console.log(`Успешно загружено рецептов: ${recipes.length}`);
  } catch (err) {
    console.error("Ошибка при заполнении базы:", err);
  } finally {
    await pool.end();
  }
}

seed();
