const AUTH_URL = "http://localhost:3001/api/auth";
async function authRequest(path, options = {}) {
    const response = await fetch(AUTH_URL + path, {
        ...options,
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || "Ошибка авторизации.");
    }
    return data;
}
export async function registerUser(name, email, password) {
    const data = await authRequest("/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password })
    });
    return data.user;
}
export async function loginUser(email, password) {
    const data = await authRequest("/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
    });
    return data.user;
}
export async function getCurrentUser() {
    try {
        const data = await authRequest("/me");
        return data.user;
    }
    catch {
        return null;
    }
}
export async function logoutUser() {
    await authRequest("/logout", {
        method: "POST"
    });
}
const $ = (selector) => document.querySelector(selector);
export function initAuth(onAuthenticated) {
    const authSection = $("#auth-section");
    const appContent = $("#app-content");
    const userBar = $("#user-bar");
    const loginForm = $("#login-form");
    const registerForm = $("#register-form");
    const setAuthenticated = (user) => {
        const loggedIn = Boolean(user);
        authSection.hidden = loggedIn;
        appContent.hidden = !loggedIn;
        userBar.hidden = !loggedIn;
        if (!user)
            return;
        $("#current-user").textContent = "Вы вошли как: " + user.name;
        onAuthenticated();
    };
    const bindAuthForm = (form, messageSelector, pendingText, fallbackError, action) => {
        const message = $(messageSelector);
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            message.textContent = pendingText;
            const fields = Object.fromEntries(new FormData(form));
            try {
                const user = await action(fields);
                form.reset();
                message.textContent = "";
                setAuthenticated(user);
            }
            catch (error) {
                message.textContent = error instanceof Error ? error.message : fallbackError;
            }
        });
    };
    $("#show-login").addEventListener("click", () => {
        loginForm.hidden = false;
        registerForm.hidden = true;
    });
    $("#show-register").addEventListener("click", () => {
        loginForm.hidden = true;
        registerForm.hidden = false;
    });
    bindAuthForm(loginForm, "#login-message", "Проверяем данные...", "Не удалось войти.", (f) => loginUser(f.email, f.password));
    bindAuthForm(registerForm, "#register-message", "Создаём аккаунт...", "Не удалось зарегистрироваться.", (f) => registerUser(f.name, f.email, f.password));
    $("#logout-button").addEventListener("click", async () => {
        try {
            await logoutUser();
            window.location.reload();
        }
        catch (error) {
            alert(error instanceof Error ? error.message : "Не удалось выйти.");
        }
    });
    void getCurrentUser()
        .then(setAuthenticated)
        .catch(() => setAuthenticated(null));
}
