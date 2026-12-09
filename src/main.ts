import { initAuth } from "./auth.js";

import type {
  Category,
  NewRecipe,
  Recipe,
  RecipeDraft,
  RecipeFilter,
  RecipeSortKey,
  RecipeUpdate,
} from "./types.js";
import type { LoadState } from "./state.js";
import {
  createRecipeOnServer,
  deleteRecipeOnServer,
  fetchRecipes,
  setFavorite,
  updateRecipeOnServer,
} from "./api.js";
import { isCategory } from "./parse.js";
import { assertNever, errorMessage } from "./state.js";
import { debounce } from "./debounce.js";
import { withRetry } from "./retry.js";
import { deleteRecipe, filterRecipes, paginate, sortRecipes } from "./recipes.js";
import { addRecentRecipe, getRecentRecipes } from "./recent.js";
import {
  cancelEditButton,
  categoryFilter,
  editMessage,
  editRecipeCategory,
  editRecipeForm,
  editRecipeId,
  editRecipeIngredients,
  editRecipeInstructions,
  editRecipeServings,
  editRecipeTime,
  editRecipeTitle,
  favoritesOnly,
  formMessage,
  nextPageButton,
  pageInfo,
  pagination,
  prevPageButton,
  recentRecipesContainer,
  recipeForm,
  recipeList,
  renderMessage,
  renderRecentRecipes,
  renderRecipes,
  retryButton,
  searchInput,
  sortDirectionSelect,
  sortKeySelect,
} from "./ui.js";

let state: LoadState = { status: "loading" };
let currentPage = 1;
const PAGE_SIZE = 6;
let editFormDirty = false;

function setState(next: LoadState): void {
  state = next;
  render();
}

function getFilter(): RecipeFilter {
  return {
    query: searchInput.value,
    category: categoryFilter.value as Category | "Все",
    favoritesOnly: favoritesOnly.checked,
  };
}

function isSortKey(value: string): value is RecipeSortKey {
  return value === "title" || value === "servings" || value === "cookingTime";
}

function render(): void {
  retryButton.hidden = state.status !== "error";

  switch (state.status) {
    case "loading":
      pagination.hidden = true;
      renderMessage("Загружаем рецепты...");
      break;
    case "error":
      pagination.hidden = true;
      renderMessage("Не удалось загрузить: " + state.message);
      break;
    case "success": {
      renderRecentRecipes(getRecentRecipes(state.recipes));

      const filtered = filterRecipes(state.recipes, getFilter());
      const sortKey = sortKeySelect.value;
      const direction = sortDirectionSelect.value === "desc" ? "desc" : "asc";
      const sorted = isSortKey(sortKey)
        ? sortRecipes(filtered, sortKey, direction)
        : filtered;

      const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
      currentPage = Math.min(currentPage, totalPages);

      const visibleRecipes = paginate(sorted, currentPage, PAGE_SIZE);
      renderRecipes(visibleRecipes);

      pagination.hidden = sorted.length <= PAGE_SIZE;
      pageInfo.textContent = "Страница " + currentPage + " из " + totalPages;
      prevPageButton.disabled = currentPage === 1;
      nextPageButton.disabled = currentPage === totalPages;
      break;
    }
    default:
      assertNever(state);
  }
}

function updateRecipes(change: (list: Recipe[]) => Recipe[]): void {
  if (state.status !== "success") return;
  setState({ status: "success", recipes: change(state.recipes) });
}

function openEditForm(recipe: Recipe): void {
  editFormDirty = false;
  editRecipeId.value = recipe.id;
  editRecipeTitle.value = recipe.title;
  editRecipeCategory.value = recipe.category;
  editRecipeServings.value = String(recipe.servings);
  editRecipeTime.value = String(recipe.cookingTime);
  editRecipeIngredients.value = recipe.ingredients.join(", ");
  editRecipeInstructions.value = recipe.instructions;
  editMessage.textContent = "";
  editRecipeForm.hidden = false;
  editRecipeForm.scrollIntoView({ behavior: "smooth", block: "center" });
}

function closeEditForm(): void {
  editFormDirty = false;
  editRecipeForm.reset();
  editRecipeForm.hidden = true;
}

editRecipeForm.addEventListener("input", () => {
  editFormDirty = true;
});

window.addEventListener("beforeunload", (event: BeforeUnloadEvent) => {
  if (!editFormDirty) return;

  event.preventDefault();
  event.returnValue = "";
});

let controller: AbortController | undefined;

async function search(): Promise<void> {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  currentPage = 1;

  try {
    const recipes = await fetchRecipes(searchInput.value, signal);
    setState({ status: "success", recipes });
  } catch (error: unknown) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return;
    }
    setState({ status: "error", message: errorMessage(error) });
  }
}
searchInput.addEventListener(
  "input",
  debounce(() => void search(), 300)
);
categoryFilter.addEventListener("change", () => {
  currentPage = 1;
  render();
});
favoritesOnly.addEventListener("change", () => {
  currentPage = 1;
  render();
});
sortKeySelect.addEventListener("change", () => {
  currentPage = 1;
  render();
});
sortDirectionSelect.addEventListener("change", () => {
  currentPage = 1;
  render();
});
retryButton.addEventListener("click", () => void init());

prevPageButton.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage -= 1;
    render();
  }
});

nextPageButton.addEventListener("click", () => {
  currentPage += 1;
  render();
});

cancelEditButton.addEventListener("click", () => {
  if (
    editFormDirty &&
    !window.confirm("Отменить редактирование? Несохранённые изменения пропадут.")
  ) {
    return;
  }

  closeEditForm();
});

function showRecipeDetails(id: string): void {
  if (state.status !== "success") return;

  const recipe = state.recipes.find((item) => item.id === id);
  if (!recipe) return;

  addRecentRecipe(recipe.id);
  renderRecentRecipes(getRecentRecipes(state.recipes));

  window.alert(
    recipe.title + "\n\n" +
      "Категория: " + recipe.category + "\n" +
      "Время: " + recipe.cookingTime + " мин.\n" +
      "Порций: " + recipe.servings + "\n\n" +
      "Ингредиенты:\n" + recipe.ingredients.join("\n") + "\n\n" +
      "Приготовление:\n" + recipe.instructions
  );
}

recentRecipesContainer.addEventListener("click", (event: MouseEvent) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  const button = target.closest<HTMLButtonElement>('button[data-action="details"]');
  const id = button?.dataset.id;

  if (id) {
    showRecipeDetails(id);
  }
});

recipeList.addEventListener("click", async (event: MouseEvent) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  const button = target.closest<HTMLButtonElement>("button[data-action]");
  const id = button?.dataset.id;
  const action = button?.dataset.action;
  if (!id || !action || state.status !== "success") return;

  if (action === "details") {
    showRecipeDetails(id);
    return;
  }

  if (action === "edit") {
    const current = state.recipes.find((recipe) => recipe.id === id);
    if (!current) return;
    openEditForm(current);
    return;
  }

  try {
    if (action === "favorite") {
      const current = state.recipes.find((recipe) => recipe.id === id);
      if (!current) return;

      const updated = await setFavorite(id, !current.favorite);
      updateRecipes((list) =>
        list.map((recipe) => (recipe.id === updated.id ? updated : recipe))
      );
    } else if (action === "delete") {
      await deleteRecipeOnServer(id);
      updateRecipes((list) => deleteRecipe(list, id));
    }
  } catch (error: unknown) {
    formMessage.textContent = "Не удалось выполнить действие: " + errorMessage(error);
  }
});

editRecipeForm.addEventListener("submit", async (event: SubmitEvent) => {
  event.preventDefault();

  if (state.status !== "success") return;

  const category = editRecipeCategory.value;
  if (!isCategory(category)) return;

  const id = editRecipeId.value;

  const changes: RecipeUpdate = {
    title: editRecipeTitle.value.trim(),
    category,
    servings: Number(editRecipeServings.value),
    cookingTime: Number(editRecipeTime.value),
    ingredients: editRecipeIngredients.value.split(",").map((x) => x.trim()).filter(Boolean),
    instructions: editRecipeInstructions.value.trim(),
  };

  try {
    const updated = await updateRecipeOnServer(id, changes);

    updateRecipes((list) =>
      list.map((recipe) => (recipe.id === id ? updated : recipe))
    );

    closeEditForm();
    formMessage.textContent = "Изменения сохранены.";
  } catch (error: unknown) {
    editMessage.textContent = errorMessage(error);
  }
});

recipeForm.addEventListener("submit", async (event: SubmitEvent) => {
  event.preventDefault();

  const titleInput = document.querySelector<HTMLInputElement>("#recipe-title");
  const categoryInput = document.querySelector<HTMLSelectElement>("#recipe-category");
  const servingsInput = document.querySelector<HTMLInputElement>("#recipe-servings");
  const timeInput = document.querySelector<HTMLInputElement>("#recipe-time");
  const ingredientsInput = document.querySelector<HTMLTextAreaElement>("#recipe-ingredients");
  const instructionsInput = document.querySelector<HTMLTextAreaElement>("#recipe-instructions");

  if (
    !titleInput ||
    !categoryInput ||
    !servingsInput ||
    !timeInput ||
    !ingredientsInput ||
    !instructionsInput
  ) {
    formMessage.textContent = "Ошибка разметки формы.";
    return;
  }

  const title = titleInput.value.trim();
  const category = categoryInput.value;
  const servings = Number(servingsInput.value);
  const cookingTime = Number(timeInput.value);
  const ingredients = ingredientsInput.value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const instructions = instructionsInput.value.trim();

  if (!title || !instructions || ingredients.length === 0) {
    formMessage.textContent = "Заполните все поля формы.";
    return;
  }

  if (!isCategory(category)) {
    formMessage.textContent = "Выберите категорию из списка.";
    return;
  }

  if (!Number.isFinite(servings) || servings < 1 || servings > 30) {
    formMessage.textContent = "Количество порций должно быть от 1 до 30.";
    return;
  }

  if (!Number.isFinite(cookingTime) || cookingTime < 1 || cookingTime > 600) {
    formMessage.textContent = "Время должно быть от 1 до 600 минут.";
    return;
  }

  const draft: RecipeDraft = {
    title,
    category,
    servings,
    cookingTime,
    ingredients,
    instructions,
  };
  const newRecipe: NewRecipe = { ...draft, favorite: false };

  try {
    const created = await createRecipeOnServer(newRecipe);
    updateRecipes((list) => [created, ...list]);
    recipeForm.reset();
    formMessage.textContent = "Рецепт добавлен.";
  } catch (error: unknown) {
    formMessage.textContent = "Не удалось сохранить рецепт: " + errorMessage(error);
  }
});

async function init(): Promise<void> {
  setState({ status: "loading" });
  try {
    const recipes = await withRetry(() => fetchRecipes(), 3, 1000);
    setState({ status: "success", recipes });
  } catch (error: unknown) {
    setState({ status: "error", message: errorMessage(error) });
  }
}

initAuth(() => {
  void init();
});