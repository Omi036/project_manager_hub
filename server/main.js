//// IMPORTS
const express = require('express');
const cors = require('cors');
const { createAuthMiddleware, createAuthRouter } = require("./config/auth");
const { apiLimiter, authLimiter } = require("./config/ratelimit");

const path = require('path');
const { pool, testPoolConnection } = require("./config/database");

const { ProjectsManager } = require("./managers/projects/projects");
const { UsersManager } = require("./managers/users/users");
const { DiscussionsManager } = require("./managers/discussions/discussions");
const { NewsManager } = require("./managers/news/news");
const { FormManager } = require("./managers/forms/forms");
const { ContractManager } = require("./managers/contracts/contracts");

require('dotenv').config({ quiet: true });


///// API
const app = express();

app.use(cors({origin: process.env.CLIENT_ORIGIN || false, credentials: true,}));
app.use(express.json({ limit: "1mb" }));
app.use("/auth", authLimiter, createAuthRouter(pool));
app.use("/api", apiLimiter, createAuthMiddleware(pool, {
    publicGetAllRoutes: [
        "/projects/all",
        "/users/all",
        "/discussions/all",
        "/news/all",
        "/contracts/all",
        "/forms/all",
    ],
    publicGetPrefixes: ["/discussions/", "/projects/", "/forms/"],
}));

// The API also serves as a web server
if(process.env.SHOULD_SERVE_WEB) {
    app.use(express.static(path.join(__dirname, '../client/')));
}


// Main router, with orm routes
const router = express.Router();
router.use("/projects",    new ProjectsManager(pool).createRouter());
router.use("/users",       new UsersManager(pool).createRouter());
router.use("/discussions", new DiscussionsManager(pool).createRouter());
router.use("/news",        new NewsManager(pool).createRouter());
router.use("/contracts",   new ContractManager(pool).createRouter());
router.use("/forms",       new FormManager(pool).createRouter());
app.use("/api", router);


// Manages errors and sends a generic response to the client
app.use((error, request, response, next) => {
    console.error(error);

    if (response.headersSent) return next(error);
    if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
        return response.status(400).json({ error: "Invalid request", details: ["Malformed JSON body"] });
    }
    response.status(500).json({ error: "Internal server error" });
});


app.listen(process.env.PORT, process.env.HOST, async () => {
    // Tries to connect to the database
    await testPoolConnection() 
    console.log(`Listening on http://${process.env.HOST}:${process.env.PORT}`);
});