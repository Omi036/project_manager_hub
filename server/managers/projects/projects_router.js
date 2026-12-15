const express = require("express");
const { validateJsonBody, validateRequest } = require("../../config/validation");

class ProjectsRouter {
    static createRouter(projectsManager) {
        const router = express.Router();

        /**
         * GET /all
         * Retrieves all projects.
         */
        router.get("/all", async (req, res) => {
            try {
                const projects = await projectsManager.getProjects();
                res.json(projects);

            } catch (error) {
                console.error("Error fetching projects:", error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * GET /:id
         * @param {string} id - The ID of the project to retrieve.
         * Retrieves a project by its ID.
         */
        router.get("/:id", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            const projectId = req.params.id;
            try {
                const project = await projectsManager.findProjectById(projectId);
                if (project) {
                    res.json(project);
                } else {
                    res.status(404).json({ error: "Project not found" });
                }
            } catch (error) {
                console.error(`Error fetching project with ID ${projectId}:`, error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * POST /create
         * @body {Object} projectData - The data for the new project.
         * Creates a project owned by the authenticated user.
         */
        router.post("/create", validateJsonBody({
            title: { type: "string", required: true, maxLength: 200 },
            description: { type: "string", maxLength: 65535 },
            icon: { type: "string", maxLength: 100 },
            icon_color: { type: "string", maxLength: 7, pattern: /^#[0-9A-Fa-f]{6}$/ },
            status: { type: "string", enum: ["Ideado", "En progreso", "Finalizado", "Abortado"] },
            tags: { types: ["string", "array"] },
            collabs: { type: "array" },
            collaborators: { type: "array" },
            funding: { type: "array" },
            relations: { type: "array" },
        }, { oneOfRequired: [["description"]] }), async (req, res) => {
            try {
                const newProject = await projectsManager.createProject({
                    ...req.body,
                    owner_username: req.user.username,
                    owner_name: req.user.nick || req.user.username,
                    created_by: req.user.username,
                });
                res.status(201).json(newProject);
                
            } catch (error) {
                console.error("Error creating project:", error);
                res.status(400).json({ error: "Error creating project" });
            }
        });

        /**
         * GET /:id/relations
         * @param {string} id - The ID of the project.
         * Retrieves the project's relations.
         */
        router.get("/:id/relations", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            const projectId = req.params.id;
            try {
                const relations = await projectsManager.getProjectRelations(projectId);
                res.json(relations);

            } catch (error) {
                console.error(`Error fetching relations for project ID ${projectId}:`, error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        // TODO: Add and remove a relation


        /**
         * GET /:id/collaborators
         * @param {string} id - The ID of the project.
         * Retrieves the project's collaborators.
         */
        router.get("/:id/collaborators", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            const projectId = req.params.id;
            try {
                const collaborators = await projectsManager.getProjectCollaborators(projectId);
                res.json(collaborators);
            } catch (error) {
                console.error(`Error fetching collaborators for project ID ${projectId}:`, error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * POST /:id/collaborators
         * @param {string} id - The ID of the project.
         * @body {Object} collaborator - The collaborator to add.
         * Adds a collaborator. Only the project owner or an admin can perform this action.
         */
        router.post("/:id/collaborators", validateRequest({
            params: { id: { type: "identifier" } },
            custom: (request) => {
                if (typeof request.body === "string") {
                    return request.body.trim() ? null : "Collaborator name is required";
                }
                if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
                    return "Request body must be a collaborator name or object";
                }
                if (typeof request.body.name !== "string" || !request.body.name.trim()) {
                    return "Collaborator name is required";
                }
                if (request.body.name.length > 100) return "Collaborator name is too long";
                if (request.body.username !== undefined && request.body.username !== null
                    && (typeof request.body.username !== "string" || request.body.username.length > 50)) {
                    return "Collaborator username is invalid";
                }
                return null;
            },
        }), async (req, res) => {
            const projectId = req.params.id;
            const reqUsername = req.user.username
            
            try {
                const project = await projectsManager.findProjectById(projectId);
                if(!project) {
                    return res.status(404).json({ error: "Project not found" });
                }

                // Permitir solo a los admins o a los owners del proyecto
                if(!project.userIsOwner(reqUsername) && req.user.role !== "admin") {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const collaborator = await projectsManager.addProjectCollaborator(projectId, req.body);
                res.status(201).json(collaborator);
            } catch (error) {
                console.error(`Error adding collaborator to project ID ${projectId}:`, error);
                res.status(400).json({ error: "Error adding collaborator" });
            }
        });

        /**
         * DELETE /:id/collaborators
         * @param {string} id - The ID of the project.
         * @body {Object} collaborator - The collaborator to remove.
         * Removes a collaborator. Only the project owner or an admin can perform this action.
         */
        router.delete("/:id/collaborators", validateRequest({
            params: { id: { type: "identifier" } },
            query: { name: { type: "string", maxLength: 100 } },
            custom: (request) => {
                const name = request.body?.name ?? request.body?.collaborator_name ?? request.query.name;
                return typeof name === "string" && name.trim()
                    ? null
                    : "Collaborator name is required";
            },
        }), async (req, res) => {
            const projectId = req.params.id;
            const reqUsername = req.user.username

            try {
                const project = await projectsManager.findProjectById(projectId);
                if(!project) {
                    return res.status(404).json({ error: "Project not found" });
                }

                // Permitir solo a los admins o a los owners del proyecto
                if(!project.userIsOwner(reqUsername) && req.user.role !== "admin") {
                    return res.status(403).json({ error: "Forbidden" });
                }


                const removed = await projectsManager.removeProjectCollaborator(
                    projectId,
                    req.body?.name ?? req.body?.collaborator_name ?? req.query.name,
                );
                if (!removed) return res.status(404).json({ error: "Collaborator not found" });
                res.status(204).send();
            } catch (error) {
                console.error(`Error removing collaborator from project ID ${projectId}:`, error);
                res.status(400).json({ error: "Error removing collaborator" });
            }
        });

        /**
         * GET /:id/funding
         * @param {string} id - The ID of the project.
         * Retrieves the project's funding entries.
         */
        router.get("/:id/funding", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            const projectId = req.params.id;
            try {
                const funding = await projectsManager.getProjectFunding(projectId);
                res.json(funding);

            } catch (error) {
                console.error(`Error fetching funding for project ID ${projectId}:`, error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * POST /:id/funding
         * @param {string} id - The ID of the project.
         * @body {Object} funding - The funding entry to add.
         * Adds a funding entry. Only project members or an admin can perform this action.
         */
        router.post("/:id/funding", validateRequest({
            params: { id: { type: "identifier" } },
            body: {
                required: true,
                fields: {
                    who: { type: "string", maxLength: 100 },
                    what: { type: "string" },
                    contributor: { type: "string", maxLength: 100 },
                    contribution: { type: "string" },
                },
                oneOfRequired: [
                    ["who", "contributor"],
                    ["what", "contribution"],
                ],
            },
        }), async (req, res) => {
            const projectId = req.params.id;
            const reqUsername = req.user.username;

            try {
                const project = await projectsManager.findProjectById(projectId);
                if(!project) {
                    return res.status(404).json({ error: "Project not found" });
                }

                // Permitir solo a los admins o a los miembros del proyecto
                if(!await project.userIsMember(reqUsername) && req.user.role !== "admin") {
                    return res.status(403).json({ error: "Forbidden" });
                }
                
                const funding = await projectsManager.addProjectFunding(projectId, req.body);
                res.status(201).json(funding);

            } catch (error) {
                console.error(`Error adding funding to project ID ${projectId}:`, error);
                res.status(400).json({ error: "Error adding funding" });
            }
        });

        /**
         * DELETE /:id/funding/:fundingId
         * @param {string} id - The ID of the project.
         * @param {number|string} fundingId - The ID of the funding entry to remove.
         * Removes a funding entry. Only project members or an admin can perform this action.
         */
        router.delete("/:id/funding/:fundingId", validateRequest({
            params: {
                id: { type: "identifier" },
                fundingId: { type: "integer" },
            },
        }), async (req, res) => {
            const { id: projectId, fundingId } = req.params;
            const reqUsername = req.user.username;

            try {
                const project = await projectsManager.findProjectById(projectId);
                if (!project) {
                    return res.status(404).json({ error: "Project not found" });
                }
                
                // Permitir solo a los admins o a los miembros del proyecto
                if(!await project.userIsMember(reqUsername) && req.user.role !== "admin") {
                    return res.status(403).json({ error: "Forbidden" });
                }


                const removed = await projectsManager.removeProjectFunding(projectId, fundingId);
                if (!removed) return res.status(404).json({ error: "Funding entry not found" });
                res.status(204).send();

            } catch (error) {
                console.error(`Error removing funding from project ID ${projectId}:`, error);
                res.status(400).json({ error: "Error removing funding" });
            }
        });

        /**
         * GET /:id/updates
         * @param {string} id - The ID of the project.
         * Retrieves the project's updates.
         */
        router.get("/:id/updates", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            const projectId = req.params.id;
            try {
                if (!await projectsManager.findProjectById(projectId)) {
                    return res.status(404).json({ error: "Project not found" });
                }

                res.json(await projectsManager.getProjectUpdates(projectId));
            } catch (error) {

                console.error(`Error fetching updates for project ID ${projectId}:`, error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * GET /:id/updates/:updateId
         * @param {string} id - The ID of the project.
         * @param {string} updateId - The ID of the project update to retrieve.
         * Retrieves a project update.
         */
        router.get("/:id/updates/:updateId", validateRequest({
            params: {
                id: { type: "identifier" },
                updateId: { type: "identifier" },
            },
        }), async (req, res) => {
            const { id: projectId, updateId } = req.params;
            try {
                if (!await projectsManager.findProjectById(projectId)) {
                    return res.status(404).json({ error: "Project not found" });
                }
                const update = await projectsManager.findProjectUpdateById(updateId, projectId);
                if (!update) return res.status(404).json({ error: "Project update not found" });
                res.json(update);

            } catch (error) {
                console.error(`Error fetching project update ${updateId}:`, error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * POST /:id/updates
         * @param {string} id - The ID of the project.
         * @body {Object} updateData - The data for the new project update.
         * Creates a project update. Only project members or an admin can perform this action.
         */
        router.post("/:id/updates", validateRequest({
            params: { id: { type: "identifier" } },
            body: {
                required: true,
                fields: {
                    title: { type: "string", required: true, maxLength: 200 },
                    description: { type: "string", maxLength: 65535 },
                },
                oneOfRequired: [["description"]],
            },
        }), async (req, res) => {
            const projectId = req.params.id;
            const reqUsername = req.user.username;

            try {
                const project = await projectsManager.findProjectById(projectId);
                if (!project) {
                    return res.status(404).json({ error: "Project not found" });
                }

                // Permitir solo a los admins o miembros del proyecto
                if(!await project.userIsMember(reqUsername) && req.user.role !== "admin") {
                    return res.status(403).json({ error: "Forbidden" });
                }
                
                res.status(201).json(await projectsManager.createProjectUpdate(projectId, req.body));

            } catch (error) {
                console.error(`Error creating update for project ID ${projectId}:`, error);
                res.status(400).json({ error: "Error creating project update" });
            }
        });

        /**
         * PUT /:id/updates/:updateId
         * @param {string} id - The ID of the project.
         * @param {string} updateId - The ID of the project update to update.
         * @body {Object} updatedData - The fields to update.
         * Updates a project update. Only project members or an admin can perform this action.
         */
        router.put("/:id/updates/:updateId", validateRequest({
            params: {
                id: { type: "identifier" },
                updateId: { type: "identifier" },
            },
            body: {
                required: true,
                nonEmpty: true,
                fields: {
                    title: { type: "string", maxLength: 200 },
                    description: { type: "string", maxLength: 65535 }
                },
            },
        }), async (req, res) => {
            const { id: projectId, updateId } = req.params;
            const reqUsername = req.user.username;

            try {
                const project = await projectsManager.findProjectById(projectId);
                if (!project) {
                    return res.status(404).json({ error: "Project not found" });
                }

                // Permitir solo a los admins o miembros del proyecto
                if(!await project.userIsMember(reqUsername) && req.user.role !== "admin") {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const existingUpdate = await projectsManager.findProjectUpdateById(updateId, projectId);
                if (!existingUpdate) {
                    return res.status(404).json({ error: "Project update not found" });
                }
                res.json(await projectsManager.updateProjectUpdate(updateId, req.body));

            } catch (error) {
                console.error(`Error updating project update ${updateId}:`, error);
                res.status(400).json({ error: "Error updating project update" });
            }
        });

        /**
         * DELETE /:id/updates/:updateId
         * @param {string} id - The ID of the project.
         * @param {string} updateId - The ID of the project update to delete.
         * Deletes a project update. Only project members or an admin can perform this action.
         */
        router.delete("/:id/updates/:updateId", validateRequest({
            params: {
                id: { type: "identifier" },
                updateId: { type: "identifier" },
            },
        }), async (req, res) => {
            const { id: projectId, updateId } = req.params;
            const reqUsername = req.user.username

            try {
                const project = await projectsManager.findProjectById(projectId)
                if (!project) {
                    return res.status(404).json({ error: "Project not found" });
                }

                // Permitir solo a los admins o miembros del proyecto
                if(!await project.userIsMember(reqUsername) && req.user.role !== "admin") {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const existingUpdate = await projectsManager.findProjectUpdateById(updateId, projectId);
                if (!existingUpdate) {
                    return res.status(404).json({ error: "Project update not found" });
                }
                await projectsManager.deleteProjectUpdate(updateId);
                res.json({ message: "Project update deleted successfully" });

            } catch (error) {
                console.error(`Error deleting project update ${updateId}:`, error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        /**
         * PUT /:id/update
         * @param {string} id - The ID of the project to update.
         * @body {Object} updatedData - The fields and relations to update.
         * Updates a project. Only the project owner or an admin can perform this action.
         */
        router.put("/:id/update", validateRequest({
            params: { id: { type: "identifier" } },
            body: {
                required: true,
                nonEmpty: true,
                fields: {
                    title: { type: "string", maxLength: 200 },
                    icon: { type: "string", maxLength: 100 },
                    icon_color: { type: "string", maxLength: 7, pattern: /^#[0-9A-Fa-f]{6}$/ },
                    status: { type: "string", enum: ["Ideado", "En progreso", "Finalizado", "Abortado"] },
                    description: { type: "string", maxLength: 65535 },
                    tags: { types: ["string", "array"] },
                    owner_name: { type: "string", maxLength: 100 },
                    owner_username: { type: "string", maxLength: 50 },
                    created_by: { type: "string", maxLength: 50 },
                    collabs: { type: "array" },
                    collaborators: { type: "array" },
                    relations: { type: "array" },
                    funding: { type: "array" },
                },
            },
        }), async (req, res) => {
            const projectId = req.params.id;
            const reqUsername = req.user.username;
            
            try {
                const project = await projectsManager.findProjectById(projectId);
                if (!project) {
                    return res.status(404).json({ error: "Project not found" });
                }
    
                // Permitir solo a los admins o owners del proyecto
                if(!project.userIsOwner(reqUsername) && req.user.role !== "admin") {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const updatedProject = await projectsManager.updateProject(projectId, req.body);
                if (updatedProject) {
                    res.json(updatedProject);
                } else {
                    res.status(404).json({ error: "Project not found" });
                }

            } catch (error) {
                console.error(`Error updating project with ID ${projectId}:`, error);
                res.status(400).json({ error: "Error updating project" });
            }
        });

        /**
         * DELETE /:id/delete
         * @param {string} id - The ID of the project to delete.
         * Deletes a project. Only the project owner or an admin can perform this action.
         */
        router.delete("/:id/delete", validateRequest({
            params: { id: { type: "identifier" } },
        }), async (req, res) => {
            const projectId = req.params.id;
            const reqUsername = req.user.username
            try {
                const project = await projectsManager.findProjectById(projectId);
                if (!project) {
                    return res.status(404).json({ error: "Project not found" });
                }
    
                // Permitir solo a los admins o owners del proyecto
                if(!project.userIsOwner(reqUsername) && req.user.role !== "admin") {
                    return res.status(403).json({ error: "Forbidden" });
                }

                const deleted = await projectsManager.deleteProject(projectId);
                if (deleted) {
                    res.json({ message: "Project deleted successfully" });
                } else {
                    res.status(404).json({ error: "Project not found" });
                }
                
            } catch (error) {
                console.error(`Error deleting project with ID ${projectId}:`, error);
                res.status(500).json({ error: "Internal Server Error" });
            }
        });

        return router;
    }
}

module.exports = { ProjectsRouter }