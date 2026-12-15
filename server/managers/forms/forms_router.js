const express = require("express");
const { validateJsonBody, validateRequest } = require("../../config/validation");

class FormRouter {
    static createRouter(formManager) {
        const router = express.Router();

        /**
         * GET /all
         * Retrieves all forms
         */
        router.get("/all", async (req, res) => {
            try {
                res.json(await formManager.getForms());
            } catch (error) {
                console.error("Error fetching forms:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * GET /:id
         * @params {string} id - The ID of the form to retrieve.
         * Retrieves a form by its ID.
         */
        router.get("/:id", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            try {
                const forms = await formManager.getFormById(req.params.id);
                if (!forms) return res.status(404).json({ error: "Form not found" });
                res.json(forms);

            } catch (error) {
                console.error("Error fetching form:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        })

        /** 
         * POST /create
         * @body {Object} formsData - The data for the new form.
         * Creates a new form item
         */
        router.post("/create", validateJsonBody({
            title: { type: "string", required: true },
            header_content: { type: "string", required: false },
            description: { type: "string", required: true },
            max_responses: { type: "number", required: false }
        }), async (req, res) => {
            try {
                const newForm = await formManager.createForm({
                    ...req.body,
                    created_by: req.user.username
                });
                res.status(201).json(newForm);

            } catch (error) {
                console.error("Error creating form:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        router.put("/:id/update", validateRequest({
            params: { id: { type: "identifier" } },
            body: {
                required: true,
                nonEmpty: true,
                fields: {
                    title: { type: "string", required: true },
                    header_content: { type: "string", required: false },
                    description: { type: "string", required: true },
                    max_responses: { type: "number", required: true }
                }
            }
        }), async (req, res) => {
            try {
                const form = await formManager.getFormById(req.params.id);
                if (!form) return res.status(404).json({ error: "Form not found" });
                if (req.user.role !== "admin" && form.created_by !== req.user.username) {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const updated = await formManager.updateForm(req.params.id, req.body);
                if (!updated) return res.status(404).json({ error: "Form not found" });
                res.json(updated);
            } catch (error) {
                console.error("Error updating form:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        router.delete("/:id/delete", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            try {
                const form = await formManager.getFormById(req.params.id);
                if (!form) return res.status(404).json({ error: "Form not found" });
                if (req.user.role !== "admin" && form.created_by !== req.user.username) {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const deleted = await formManager.deleteForm(req.params.id);
                if (!deleted) return res.status(404).json({ error: "Form not found" });
                res.json({ message: "Form deleted successfully" });
            } catch (error) {
                console.error("Error deleting form:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });


        /**
         * GET /:id/questions
         * Retrieves all questions for a specific form by its ID.
         */
        router.get("/:id/questions", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            try {
                const questions = await formManager.getFormQuestions(req.params.id);
                res.json(questions);

            } catch (error) {
                console.error("Error fetching form questions:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * POST /:id/questions
         * @body {Object} questionData - The data for the new question.
         * Creates a new question for a specific form by its ID.
         */
        router.post("/:id/questions", validateRequest({
            params: { id: { type: "identifier" } },
            body: {
                required: true,
                fields: {
                    title: { type: "string", required: true },
                    description: { type: "string", required: false },
                    placeholder: { type: "string", required: false, maxLength: 200 },
                    type: { type: "string", required: true, enum: ['short_text', 'long_text', 'multiple_choice',
                                                                    'single_choice', 'rating_5', 'rating_10',
                                                                    'checkbox', 'date', 'availability', 'number'] },
                    required: { type: "boolean", required: true },
                    position: { type: "number", required: true },
                    question: { type: "object", required: true },
                }
            }
        }), async (req, res) => {
            const formId = req.params.id
            const reqUsername = req.user.username

            try {
                const form = await formManager.getFormById(formId);
                if (!form) {
                    return res.status(404).json({ error: "Form not found" });
                }

                // Permitir solo a los administradores o al creador del formulario agregar preguntas
                if (req.user.role !== "admin" && form.created_by !== reqUsername) {
                    return res.status(403).json({ error: "Forbidden" });
                }

                if(!formManager.isValidQuestion(req.body.question, req.body.type)) {
                    return res.status(400).json({ error: "Invalid question data" });
                }

                res.status(201).json(await formManager.createFormQuestion(formId, req.body));

            } catch (error) {
                console.error("Error creating form question:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        router.put("/:id/questions/order", validateRequest({
            params: { id: { type: "identifier" } },
            body: {
                required: true,
                fields: {
                    questionIds: {
                        type: "array",
                        required: true,
                        item: { type: "identifier" },
                    },
                },
            },
        }), async (req, res) => {
            const formId = req.params.id;
            const reqUsername = req.user.username;

            try {
                const form = await formManager.getFormById(formId);
                if (!form) {
                    return res.status(404).json({ error: "Form not found" });
                }

                if (req.user.role !== "admin" && form.created_by !== reqUsername) {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const questions = await formManager.reorderFormQuestions(formId, req.body.questionIds);
                if (!questions) {
                    return res.status(400).json({ error: "Question order must include each form question exactly once" });
                }

                res.json(questions);
            } catch (error) {
                console.error("Error reordering form questions:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * PUT /:id/questions/:updateId
         * @param {string} id - The ID of the form to update
         * @param {string} updateId - The ID of the question to update
         */
        router.put("/:id/questions/:updateId", validateRequest({
            params: { 
                id: { type: "identifier" }, 
                updateId: { type: "identifier" } 
            }, body: {
                required: true,
                nonEmpty: true,
                fields: {
                    title: { type: "string", required: true },
                    description: { type: "string", required: false },
                    placeholder: { type: "string", required: false, maxLength: 200 },
                    type: { type: "string", required: true, enum: ['short_text', 'long_text', 'multiple_choice',
                                                                    'single_choice', 'rating_5', 'rating_10',
                                                                    'checkbox', 'date', 'availability', 'number'] },
                    required: { type: "boolean", required: true },
                    position: { type: "number", required: true },
                    question: { type: "object", required: true },
                }
            }
        }), async (req, res) => {
            const formId = req.params.id;
            const updateId = req.params.updateId;
            const reqUsername = req.user.username;

            try {
                const form = await formManager.getFormById(formId); 

                if (!form) {
                    return res.status(404).json({ error: "Form not found" });
                }

                if(req.user.role !== "admin" && form.created_by !== reqUsername) {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const existingQuestion = await formManager.getFormQuestionById(req.params.updateId);
                if (!existingQuestion) {
                    return res.status(404).json({ error: "Question not found" });
                }

                if(existingQuestion.form_id != formId) {
                    return res.status(400).json({ error: "Question does not belong to the specified form" });
                }

                if(!formManager.isValidQuestion(req.body.question, req.body.type)) {
                    return res.status(400).json({ error: "Invalid question data" });
                }

                res.json(await formManager.updateFormQuestion(updateId, req.body));

            } catch (error) {
                console.error("Error updating form question:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        })


        /**
         * DELETE /:id/questions/:deleteId
         * @param {string} id - The ID of the form to delete a question from
         * @param {string} deleteId - The ID of the question to delete
         * Deletes a question from a specific form by its ID.
         */
        router.delete("/:id/questions/:deleteId", validateRequest({
            params: { 
                id: { type: "identifier" },
                deleteId: { type: "identifier" }
            }
        }), async (req, res) => {
            const formId = req.params.id;
            const deleteId = req.params.deleteId;
            const reqUsername = req.user.username;

            try {
                const form = await formManager.getFormById(formId);

                if (!form) {
                    return res.status(404).json({ error: "Form not found" });
                }

                if(req.user.role !== "admin" && form.created_by !== reqUsername) {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const existingQuestion = await formManager.getFormQuestionById(deleteId);

                if(!existingQuestion) {
                    return res.status(404).json({ error: "Question not found" });
                }

                if(existingQuestion.form_id != formId) {
                    return res.status(400).json({ error: "Question does not belong to the specified form" });
                }

                res.json(await formManager.deleteFormQuestion(deleteId));

            } catch (error) {
                console.error("Error deleting form question:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        })

        /**
         * GET /:id/responses
         * Retrieves all responses for a specific form by its ID.
         */
        router.get("/:id/responses", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            try {
                const form = await formManager.getFormById(req.params.id);

                if (!form) {
                    return res.status(404).json({ error: "Form not found" });
                }

                if(req.user.role !== "admin" && req.user.username !== form.created_by) {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const responses = await formManager.getFormResponses(req.params.id);
                res.json(responses);
            }
            catch (error) {
                console.error("Error fetching form responses:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        })

        /**
         * GET /:id/responses/:responseId
         * @params {string} id - The ID of the form to retrieve a response from
         * @params {string} responseId - The ID of the response to retrieve
         * Retrieves a specific response for a specific form by its ID and the response ID.
         */
        router.get("/:id/responses/:responseId", validateRequest({
            params: {
                id: { type: "identifier" },
                responseId: { type: "identifier" }
            }
        }), async (req, res) => {
            try {
                const form = await formManager.getFormById(req.params.id);
                if (!form) {
                    return res.status(404).json({ error: "Form not found" });
                }

                const response = await formManager.getFormResponseById(req.params.responseId);
                if (!response || String(response.form_id) !== String(req.params.id)) {
                    return res.status(404).json({ error: "Response not found" });
                }

                if (req.user.role !== "admin" &&
                    form.created_by !== req.user.username &&
                    response.responder !== req.user.username) {
                    return res.status(403).json({ error: "Forbidden" });
                }

                res.json(response);

            } catch (error) {
                console.error("Error fetching form response:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });


        /**
         * GET /:id/responders/:username
         * @params {string} id - The ID of the form to retrieve responses from
         * @params {string} username - The username of the responder to retrieve responses for
         * Retrieves all responses for a specific form by its ID and the responder's username.
         */
        router.get("/:id/responders/:username", validateRequest({
            params: {
                id: { type: "identifier" },
                username: { type: "string" }
            }
        }), async (req, res) => {
            try {
                const form = await formManager.getFormById(req.params.id);
                if (!form) return res.status(404).json({ error: "Form not found" });

                if (req.user.role !== "admin" &&
                    form.created_by !== req.user.username &&
                    req.params.username !== req.user.username) {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const responses = await formManager.getFormResponsesByResponder(req.params.id, req.params.username);
                res.json(responses);
            } catch (error) {
                console.error("Error fetching form responses by responder:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * POST /:id/responses
         * @body {Object} responseData - The data for the new response.
         * Creates a new response for a specific form by its ID.
         */
        router.post("/:id/responses", validateRequest({
            params: { id: { type: "identifier" } },
            body: {
                required: true,
                nonEmpty: true,
                fields: {
                    response: { type: "object", required: true },
                }
            }
        }), async (req, res) => {
            const formId = req.params.id;
            const reqUsername = req.user.username;

            try {
                const form = await formManager.getFormById(formId);

                if (!form) {
                    return res.status(404).json({ error: "Form not found" });
                }

                if (form.max_responses && form.max_responses > 0) {
                    const userResponses = await formManager.getFormResponsesByResponder(formId, reqUsername);

                    if (userResponses.length >= form.max_responses) {
                        return res.status(400).json({ error: "Maximum number of responses reached" });
                    }
                }

                const validationResult = await formManager.isValidResponseBody(formId, req.body.response);
                if (!validationResult.success) {
                    return res.status(400).json({ error: validationResult.message, questionId: validationResult.questionId });
                }

                const newResponse = await formManager.createFormResponse(formId, {
                    responder: reqUsername, 
                    response: req.body.response
                });
                res.status(201).json(newResponse);

            } catch (error) {
                console.error("Error creating form response:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * DELETE /:id/responses/:responseId
         * @param {string} id - The ID of the form to delete a response from
         * @param {string} responseId - The ID of the response to delete
         */
        router.delete("/:id/responses/:responseId", validateRequest({
            params: {
                id: { type: "identifier" },
                responseId: { type: "identifier" }
            }
        }), async (req, res) => {
            const formId = req.params.id;
            const responseId = req.params.responseId;
            const reqUsername = req.user.username;

            try {
                const form = await formManager.getFormById(formId);
                if (!form) {
                    return res.status(404).json({ error: "Form not found" });
                }

                const response = await formManager.getFormResponseById(responseId);
                if (!response) {
                    return res.status(404).json({ error: "Response not found" });
                }
                if (String(response.form_id) !== String(formId)) {
                    return res.status(404).json({ error: "Response not found" });
                }

                if(req.user.role !== "admin" && response.responder !== reqUsername && form.created_by !== reqUsername) {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const deleted = await formManager.deleteFormResponse(responseId);

                if (deleted) res.json({ message: "Response deleted successfully" });
                else         res.status(500).json({ error: "Failed to delete response" });

            } catch (error) {
                console.error("Error deleting form response:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        })


        return router;
    }
}

module.exports = { FormRouter }