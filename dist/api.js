import { parseRecipe, parseRecipes } from "./parse.js";
const API_URL = "http://localhost:3001/api/recipes";
async function request(url, init) {
    const response = await fetch(url, {
        ...init,
        credentials: "include",
    });
    if (!response.ok) {
        throw new Error("Сервер вернул ошибку: " + response.status);
    }
    if (response.status === 204) {
        return undefined;
    }
    const data = await response.json();
    return data;
}
export async function fetchRecipes(query = "", signal) {
    const text = query.trim();
    const url = text
        ? API_URL + "?search=" + encodeURIComponent(text)
        : API_URL;
    return parseRecipes(await request(url, { signal }));
}
export async function createRecipeOnServer(recipe) {
    const data = await request(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(recipe),
    });
    return parseRecipe(data);
}
export async function setFavorite(id, favorite) {
    const data = await request(API_URL + "/" + id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ favorite }),
    });
    return parseRecipe(data);
}
export async function deleteRecipeOnServer(id) {
    await request(API_URL + "/" + id, { method: "DELETE" });
}
export async function updateRecipeOnServer(id, changes) {
    const data = await request(API_URL + "/" + id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
    });
    return parseRecipe(data);
}
