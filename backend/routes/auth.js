const express = require("express");
const { createSupabaseClient } = require("../supabase");

const router = express.Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateEmail(email) {
    return typeof email === "string" && email.length <= 254 && emailPattern.test(email.trim());
}

function validatePassword(password) {
    return typeof password === "string" && password.length >= 8 && password.length <= 72;
}

function sendAuthError(res, error, fallbackMessage) {
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
        ? error.status
        : 400;

    return res.status(status).json({
        error: error.message || fallbackMessage
    });
}

async function requireAuth(req, res, next) {
    const authorization = req.get("authorization") || "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);

    if (!match) {
        return res.status(401).json({ error: "Please sign in to continue." });
    }

    const accessToken = match[1];
    const supabase = createSupabaseClient(accessToken);

    try {
        const { data, error } = await supabase.auth.getUser(accessToken);
        if (error || !data.user) {
            return res.status(401).json({ error: "Your session has expired. Please sign in again." });
        }

        req.auth = { accessToken, supabase, user: data.user };
        return next();
    } catch (error) {
        console.error("Unable to verify access token:", error);
        return res.status(503).json({ error: "Authentication service is temporarily unavailable." });
    }
}

router.post("/signup", async (req, res) => {
    const body = req.body || {};
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = body.password;

    if (username.length < 2 || username.length > 40) {
        return res.status(400).json({ error: "Name must be between 2 and 40 characters." });
    }
    if (!validateEmail(email)) {
        return res.status(400).json({ error: "Enter a valid email address." });
    }
    if (!validatePassword(password)) {
        return res.status(400).json({ error: "Password must be between 8 and 72 characters." });
    }

    try {
        const supabase = createSupabaseClient();
        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: { data: { username } }
        });

        if (error) {
            return sendAuthError(res, error, "Unable to create your account.");
        }

        return res.status(201).json({
            user: data.user,
            session: data.session,
            message: data.session
                ? "Your account is ready."
                : "Check your email to confirm your account, then sign in."
        });
    } catch (error) {
        console.error("Signup request failed:", error);
        return res.status(503).json({ error: "Unable to reach the authentication service. Try again shortly." });
    }
});

router.post("/login", async (req, res) => {
    const body = req.body || {};
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = body.password;

    if (!validateEmail(email) || !validatePassword(password)) {
        return res.status(400).json({ error: "Enter a valid email address and a password of at least 8 characters." });
    }

    try {
        const supabase = createSupabaseClient();
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });

        if (error) {
            return sendAuthError(res, error, "Unable to sign in.");
        }

        return res.json({ user: data.user, session: data.session });
    } catch (error) {
        console.error("Login request failed:", error);
        return res.status(503).json({ error: "Unable to reach the authentication service. Try again shortly." });
    }
});

router.post("/refresh", async (req, res) => {
    const refreshToken = req.body && typeof req.body.refresh_token === "string"
        ? req.body.refresh_token
        : "";

    if (!refreshToken) {
        return res.status(400).json({ error: "A refresh token is required." });
    }

    try {
        const supabase = createSupabaseClient();
        const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
        if (error) {
            return sendAuthError(res, error, "Your session has expired. Please sign in again.");
        }

        return res.json({ session: data.session });
    } catch (error) {
        console.error("Session refresh request failed:", error);
        return res.status(503).json({ error: "Unable to reach the authentication service. Try again shortly." });
    }
});

router.post("/logout", requireAuth, async (req, res) => {
    const body = req.body || {};
    const refreshToken = typeof body.refresh_token === "string" ? body.refresh_token : "";

    if (!refreshToken) {
        return res.status(400).json({ error: "A refresh token is required to end this session." });
    }

    try {
        const { error: sessionError } = await req.auth.supabase.auth.setSession({
            access_token: req.auth.accessToken,
            refresh_token: refreshToken
        });
        if (sessionError) {
            return sendAuthError(res, sessionError, "Unable to end this session.");
        }

        const { error } = await req.auth.supabase.auth.signOut();
        if (error) {
            return sendAuthError(res, error, "Unable to end this session.");
        }

        return res.json({ message: "You have been signed out." });
    } catch (error) {
        console.error("Logout request failed:", error);
        return res.status(503).json({ error: "Unable to reach the authentication service. Try again shortly." });
    }
});

router.post("/forgot-password", async (req, res) => {
    const body = req.body || {};
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!validateEmail(email)) {
        return res.status(400).json({ error: "Enter a valid email address." });
    }

    const redirectTo = process.env.SUPABASE_RESET_REDIRECT_URL;
    if (!redirectTo) {
        console.error("SUPABASE_RESET_REDIRECT_URL is not configured.");
        return res.status(503).json({ error: "Password recovery is not configured yet." });
    }

    try {
        const supabase = createSupabaseClient();
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) {
            return sendAuthError(res, error, "Unable to send a password reset email.");
        }

        return res.json({ message: "If an account exists for that email, a reset link is on its way." });
    } catch (error) {
        console.error("Password reset request failed:", error);
        return res.status(503).json({ error: "Unable to reach the authentication service. Try again shortly." });
    }
});

router.put("/password", requireAuth, async (req, res) => {
    const body = req.body || {};
    if (!validatePassword(body.password)) {
        return res.status(400).json({ error: "Password must be between 8 and 72 characters." });
    }

    if (typeof body.refresh_token !== "string" || !body.refresh_token) {
        return res.status(400).json({ error: "A refresh token is required to update your password." });
    }

    try {
        const { error: sessionError } = await req.auth.supabase.auth.setSession({
            access_token: req.auth.accessToken,
            refresh_token: body.refresh_token
        });
        if (sessionError) {
            return sendAuthError(res, sessionError, "Your recovery session has expired. Request a new reset link.");
        }

        const { data, error } = await req.auth.supabase.auth.updateUser({
            password: body.password
        });

        if (error) {
            return sendAuthError(res, error, "Unable to update your password.");
        }

        return res.json({ user: data.user, message: "Your password has been updated." });
    } catch (error) {
        console.error("Password update request failed:", error);
        return res.status(503).json({ error: "Unable to reach the authentication service. Try again shortly." });
    }
});

router.get("/profile", requireAuth, async (req, res) => {
    try {
        const { data, error } = await req.auth.supabase
            .from("profiles")
            .select("id, username, email, created_at")
            .eq("id", req.auth.user.id)
            .single();

        if (error) {
            console.error("Unable to load profile:", error);
            return res.status(404).json({ error: "Your profile could not be found. Please contact support." });
        }

        return res.json({ profile: data });
    } catch (error) {
        console.error("Profile request failed:", error);
        return res.status(503).json({ error: "Unable to reach the profile service. Try again shortly." });
    }
});

module.exports = router;
