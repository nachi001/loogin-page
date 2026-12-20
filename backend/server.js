require("dotenv").config();

const express = require("express");
const path = require("node:path");
const authRoutes = require("./routes/auth");

const requiredEnvironment = ["SUPABASE_URL", "SUPABASE_ANON_KEY"];
const missingEnvironment = requiredEnvironment.filter((name) => !process.env[name]);

if (missingEnvironment.length > 0) {
    console.error(`Missing required environment variables: ${missingEnvironment.join(", ")}`);
    console.error("Copy backend/.env.example to backend/.env and fill in your Supabase project values.");
    process.exit(1);
}

const app = express();
const port = Number(process.env.PORT) || 5000;
const frontendDirectory = path.join(__dirname, "..", "frontend");

app.disable("x-powered-by");
app.use(express.json({ limit: "10kb" }));

app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use(express.static(frontendDirectory));

app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
});

app.use((error, _req, res, _next) => {
    if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
        return res.status(400).json({ error: "Request body must contain valid JSON." });
    }

    console.error("Unhandled request error:", error);
    return res.status(500).json({ error: "An unexpected server error occurred." });
});

app.listen(port, () => {
    console.log(`Login System is running at http://localhost:${port}`);
});
