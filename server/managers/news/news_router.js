const express = require("express");
const { validateJsonBody, validateRequest } = require("../../config/validation");

class NewsRouter {
    static createRouter(newsManager) {
        const router = express.Router();

        /**
         * GET /all
         * Retrieves all news items.
         */
        router.get("/all", async (req, res) => {
            try {
                res.json(await newsManager.getNews());

            } catch (error) {
                console.error("Error fetching news:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * GET /:id
         * @param {string} id - The ID of the news item to retrieve.
         * Retrieves a news item by its ID.
         */
        router.get("/:id", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            try {
                const news = await newsManager.findNewsById(req.params.id);
                if (!news) return res.status(404).json({ error: "News item not found" });
                res.json(news);

            } catch (error) {
                console.error(`Error fetching news item ${req.params.id}:`, error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * POST /create
         * @body {Object} newsData - The data for the new news item.
         * Creates a news item. Only admins can perform this action.
         */
        router.post("/create", validateJsonBody({
            title: { type: "string", required: true, maxLength: 200 },
            description: { type: "string", maxLength: 65535 },
            banner: { type: "string", maxLength: 65535 },
        }), async (req, res) => {
            try {
                if(req.user.role !== "admin") {
                    return res.status(403).json({ error: "Forbidden: Only admins can create news items." });
                }

                res.status(201).json(await newsManager.createNews({
                    ...req.body,
                    created_by: req.user.username,
                }));

            } catch (error) {
                console.error("Error creating news:", error);
                res.status(400).json({ error: "Error creating news item" });
            }
        });

        /**
         * PUT /:id/update
         * @param {string} id - The ID of the news item to update.
         * @body {Object} updatedData - The fields to update.
         * Updates a news item. Only admins can perform this action.
         */
        router.put("/:id/update", validateRequest({
            params: { id: { type: "identifier" } },
            body: {
                required: true,
                nonEmpty: true,
                fields: {
                    title: { type: "string", maxLength: 200 },
                    description: { type: "string", maxLength: 65535 },
                    banner: { type: "string", maxLength: 65535 },
                    created_by: { type: "string", maxLength: 50 }
                },
            },
        }), async (req, res) => {
            try {
                if(req.user.role !== "admin") {
                    return res.status(403).json({ error: "Forbidden: Only admins can update news items." });
                }

                const news = await newsManager.updateNews(req.params.id, req.body);
                if (!news) return res.status(404).json({ error: "News item not found" });
                res.json(news);

            } catch (error) {
                console.error(`Error updating news item ${req.params.id}:`, error);
                res.status(400).json({ error: "Error updating news item" });
            }
        });

        /**
         * DELETE /:id/delete
         * @param {string} id - The ID of the news item to delete.
         * Deletes a news item. Only admins can perform this action.
         */
        router.delete("/:id/delete", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            try {
                if(req.user.role !== "admin") {
                    return res.status(403).json({ error: "Forbidden: Only admins can delete news items." });
                }

                if (!await newsManager.deleteNews(req.params.id)) {
                    return res.status(404).json({ error: "News item not found" });
                }
                res.json({ message: "News item deleted successfully" });
                
            } catch (error) {
                console.error(`Error deleting news item ${req.params.id}:`, error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        return router;
    }
}

module.exports = { NewsRouter }