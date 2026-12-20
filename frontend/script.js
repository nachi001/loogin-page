const API_BASE = "/api/auth";
const ACCESS_TOKEN_KEY = "northstar_access_token";
const REFRESH_TOKEN_KEY = "northstar_refresh_token";

function showMessage(message, type) {
    const notice = document.querySelector("[data-message]");
    if (!notice) return;

    notice.textContent = message;
    notice.className = `notice ${type || "info"}`;
    notice.hidden = false;
}

function clearMessage() {
    const notice = document.querySelector("[data-message]");
    if (notice) {
        notice.hidden = true;
        notice.textContent = "";
    }
}

function saveSession(session) {
    if (!session || !session.access_token || !session.refresh_token) {
        throw new Error("No active session was returned. Check your email confirmation settings and try again.");
    }
    localStorage.setItem(ACCESS_TOKEN_KEY, session.access_token);
    localStorage.setItem(REFRESH_TOKEN_KEY, session.refresh_token);
}

function clearSession() {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
}

async function apiRequest(path, options) {
    const requestOptions = options || {};
    const headers = { "Content-Type": "application/json", ...(requestOptions.headers || {}) };
    const accessToken = localStorage.getItem(ACCESS_TOKEN_KEY);
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);

    if (accessToken && !headers.Authorization) {
        headers.Authorization = `Bearer ${accessToken}`;
    }

    const request = () => fetch(`${API_BASE}${path}`, {
        ...requestOptions,
        headers
    });
    let response = await request();

    if (response.status === 401 && refreshToken && path !== "/login" && path !== "/refresh" && path !== "/logout") {
        const refreshResponse = await fetch(`${API_BASE}/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refresh_token: refreshToken })
        });
        const refreshResult = await refreshResponse.json().catch(() => ({}));

        if (refreshResponse.ok && refreshResult.session) {
            saveSession(refreshResult.session);
            headers.Authorization = `Bearer ${refreshResult.session.access_token}`;
            response = await request();
        }
    }

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(result.error || "Something went wrong. Please try again.");
    }
    return result;
}

function setLoading(form, loading, label) {
    const button = form.querySelector('button[type="submit"]');
    if (!button) return;

    button.disabled = loading;
    button.classList.toggle("is-loading", loading);
    const buttonLabel = button.querySelector(".button-label");
    if (buttonLabel) {
        if (!buttonLabel.dataset.original) buttonLabel.dataset.original = buttonLabel.textContent;
        buttonLabel.textContent = loading ? label : buttonLabel.dataset.original;
    }
}

function validateForm(form) {
    if (form.reportValidity()) return true;
    showMessage("Please check the highlighted fields and try again.", "error");
    return false;
}

function setupPasswordToggles() {
    document.querySelectorAll("[data-toggle-password]").forEach((button) => {
        button.addEventListener("click", () => {
            const input = button.parentElement.querySelector("input");
            const showing = input.type === "password";
            input.type = showing ? "text" : "password";
            button.textContent = showing ? "Hide" : "Show";
            button.setAttribute("aria-label", showing ? "Hide password" : "Show password");
        });
    });
}

function setupLogin() {
    const form = document.querySelector('[data-form="login"]');
    if (!form) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get("message")) showMessage(params.get("message"), "info");

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearMessage();
        if (!validateForm(form)) return;

        setLoading(form, true, "Signing in…");
        try {
            const formData = new FormData(form);
            const result = await apiRequest("/login", {
                method: "POST",
                body: JSON.stringify({
                    email: formData.get("email"),
                    password: formData.get("password")
                })
            });
            saveSession(result.session);
            window.location.assign("/dashboard.html");
        } catch (error) {
            showMessage(error.message, "error");
        } finally {
            setLoading(form, false);
        }
    });
}

function setupSignup() {
    const form = document.querySelector('[data-form="signup"]');
    if (!form) return;

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearMessage();
        if (!validateForm(form)) return;

        const formData = new FormData(form);
        const password = formData.get("password");
        if (password.length < 8) {
            showMessage("Your password needs at least 8 characters.", "error");
            return;
        }

        setLoading(form, true, "Creating account…");
        try {
            const result = await apiRequest("/signup", {
                method: "POST",
                body: JSON.stringify({
                    username: formData.get("username"),
                    email: formData.get("email"),
                    password
                })
            });

            if (result.session) {
                saveSession(result.session);
                window.location.assign("/dashboard.html");
                return;
            }

            form.reset();
            showMessage(result.message, "success");
        } catch (error) {
            showMessage(error.message, "error");
        } finally {
            setLoading(form, false);
        }
    });
}

function setupForgotPassword() {
    const form = document.querySelector('[data-form="forgot-password"]');
    if (!form) return;

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearMessage();
        if (!validateForm(form)) return;

        setLoading(form, true, "Sending link…");
        try {
            const formData = new FormData(form);
            const result = await apiRequest("/forgot-password", {
                method: "POST",
                body: JSON.stringify({ email: formData.get("email") })
            });
            form.reset();
            showMessage(result.message, "success");
        } catch (error) {
            showMessage(error.message, "error");
        } finally {
            setLoading(form, false);
        }
    });
}

function setupPasswordReset() {
    const form = document.querySelector('[data-form="reset-password"]');
    if (!form) return;

    const hash = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    const recoveryType = hash.get("type");
    if (accessToken && refreshToken && recoveryType === "recovery") {
        localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
        localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
        window.history.replaceState(null, "", window.location.pathname);
    } else {
        showMessage("This reset link is invalid or has expired. Request a new one to continue.", "error");
        form.querySelector('button[type="submit"]').disabled = true;
        return;
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearMessage();
        if (!validateForm(form)) return;

        const formData = new FormData(form);
        const password = formData.get("password");
        if (password !== formData.get("confirmPassword")) {
            showMessage("Those passwords don't match yet.", "error");
            return;
        }

        setLoading(form, true, "Updating password…");
        try {
            await apiRequest("/password", {
                method: "PUT",
                body: JSON.stringify({
                    password,
                    refresh_token: localStorage.getItem(REFRESH_TOKEN_KEY)
                })
            });
            clearSession();
            showMessage("Your password is updated. Taking you to sign in…", "success");
            window.setTimeout(() => window.location.assign("/?message=Password%20updated.%20Please%20sign%20in."), 1200);
        } catch (error) {
            showMessage(error.message, "error");
        } finally {
            setLoading(form, false);
        }
    });
}

function formatMemberDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Recently";
    return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "long" }).format(date);
}

function redirectToLogin(message) {
    clearSession();
    const query = message ? `?message=${encodeURIComponent(message)}` : "";
    window.location.replace(`/${query}`);
}

async function setupDashboard() {
    const username = document.querySelector("[data-username]");
    if (!username) return;

    const token = localStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token) {
        redirectToLogin("Please sign in to view your dashboard.");
        return;
    }

    try {
        const result = await apiRequest("/profile");
        const profile = result.profile;
        const displayName = profile.username || "friend";
        username.textContent = displayName;
        document.querySelector("[data-profile-name]").textContent = displayName;
        document.querySelector("[data-profile-email]").textContent = profile.email;
        document.querySelector("[data-profile-created]").textContent = formatMemberDate(profile.created_at);
        document.querySelector("[data-avatar]").textContent = displayName.charAt(0).toUpperCase();
    } catch (error) {
        if (error.message.includes("session") || error.message.includes("sign in")) {
            redirectToLogin("Your session expired. Please sign in again.");
            return;
        }
        showMessage(error.message, "error");
    }
}

function setupLogout() {
    const button = document.querySelector("[data-logout]");
    if (!button) return;

    button.addEventListener("click", async () => {
        const accessToken = localStorage.getItem(ACCESS_TOKEN_KEY);
        const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
        button.disabled = true;
        button.textContent = "Signing out…";

        try {
            if (accessToken && refreshToken) {
                await apiRequest("/logout", {
                    method: "POST",
                    body: JSON.stringify({ refresh_token: refreshToken })
                });
            }
        } catch (error) {
            clearSession();
            window.location.assign(`/?message=${encodeURIComponent(`Signed out on this device. ${error.message}`)}`);
            return;
        }
        clearSession();
        window.location.assign("/");
    });
}

setupPasswordToggles();
setupLogin();
setupSignup();
setupForgotPassword();
setupPasswordReset();
setupLogout();
if (document.body.dataset.page === "dashboard") setupDashboard();
