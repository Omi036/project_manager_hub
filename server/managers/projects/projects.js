const { FormManager } = require("../forms/forms");
const { DiscussionsManager } = require("../discussions/discussions");
const { ProjectsRouter } = require("./projects_router")

class Project {
    /**
     * Creates a project model backed by a projects manager.
     * @param {ProjectsManager} projectsManager Manager used for project operations.
     * @param {Object} data Project data returned by the database.
     */
    constructor(projectsManager, { id, title, icon, icon_color, status, description, tags, owner_name, owner_username, created_at, created_by }) {
        this.projectsManager = projectsManager;

        this.id = id;
        this.title = title;
        this.icon = icon;
        this.icon_color = icon_color;
        this.status = status;
        this.description = description;
        this.tags = tags ? tags.split(",").map((tag) => tag.trim()).filter(Boolean) : [];
        this.owner_name = owner_name;
        this.owner_username = owner_username;
        this.created_at = created_at;
        this.created_by = created_by;
    }

    toJSON() {
        return {
            id: this.id,
            title: this.title,
            icon: this.icon,
            icon_color: this.icon_color,
            status: this.status,
            description: this.description,
            tags: this.tags,
            owner_name: this.owner_name,
            owner_username: this.owner_username,
            created_at: this.created_at,
            created_by: this.created_by,
        };
    }

    /** @returns {string[]} The project's tags. */
    getTags() { return this.tags }
    /** @returns {Promise<Object[]>} The project's relations. */
    getRelations() { return this.projectsManager.getProjectRelations(this.id) }
    /** @returns {Promise<Object[]>} The project's collaborators. */
    getCollaborators() { return this.projectsManager.getProjectCollaborators(this.id) }
    /** @returns {Promise<Object[]>} The project's funding entries. */
    getFunding() { return this.projectsManager.getProjectFunding(this.id) }
    /** @returns {Promise<ProjectUpdate[]>} The project's updates. */
    getUpdates() { return this.projectsManager.getProjectUpdates(this.id) } 

    /** @param {ProjectRelation} relation Relation to add. */
    addRelation(relation) { return this.projectsManager.addProjectRelation(this.id, relation) }
    /** @param {number|string} relationId Relation ID to remove. */
    removeRelation(relationId) { return this.projectsManager.removeProjectRelation(this.id, relationId) }


    /** @param {Object|string} collaborator Collaborator to add. */
    addCollaborator(collaborator) { return this.projectsManager.addProjectCollaborator(this.id, collaborator) }
    /** @param {string} collaboratorName Collaborator name to remove. */
    removeCollaborator(collaboratorName) { return this.projectsManager.removeProjectCollaborator(this.id, collaboratorName) }
    /** @param {Object} funding Funding entry to add. */
    addFunding(funding) { return this.projectsManager.addProjectFunding(this.id, funding) }
    /** @param {number|string} fundingId Funding entry ID to remove. */
    removeFunding(fundingId) { return this.projectsManager.removeProjectFunding(this.id, fundingId) }
    /** @returns {Promise<Object|null>} The project's owner, if found. */
    getOwnerUser() { return this.projectsManager.getProjectOwner(this.owner_username)}
    

    /**
     * Checks whether a username belongs to the project owner.
     * @param {string} username Username to compare.
     * @returns {boolean} Whether the username is the owner.
     */
    userIsOwner(username) { return this.owner_username === username }


    /**
     * Checks whether a username belongs to one of the project collaborators.
     * @param {string} username Username to check.
     * @returns {Promise<boolean>} Whether the username is a collaborator.
     */
    async userIsCollab(username) {
        const collaborators = await this.getCollaborators();
        return collaborators.some((collab) => collab.username === username);
    }


    /**
     * Checks whether a username belongs to the project owner or one of the collaborators.
     * @param {string} username Username to check.
     * @returns {Promise<boolean>} Whether the username is a member of the project.
     */
    async userIsMember(username) {
        if (this.userIsOwner(username)) return true;
        return this.userIsCollab(username);
    }

    /**
     * Updates this project.
     * @param {Object} updatedData Fields to update.
     * @returns {Promise<Project|null>} The updated project, or null if it does not exist.
     */
    update(updatedData) { return this.projectsManager.updateProject(this.id, updatedData) }
    /** @returns {Promise<boolean>} Whether the project was deleted. */
    delete() { return this.projectsManager.deleteProject(this.id)}
}


class ProjectRelation {
    constructor(projectsManager, { project_id, comment, type, related_id, related }) {
        this.projectsManager = projectsManager;
        this.project_id = project_id;
        this.comment = comment;
        this.type = type;
        this.related = related
        this.related_id = related_id;
    }

    toJSON(){
        return {
            project_id: this.project_id,
            comment: this.comment,
            type: this.type,
            related_id: this.related_id
        }
    }

    delete() { 
        return this.projectsManager.removeProjectRelation(this.project_id, this.related_id)
    }
}

class ProjectUpdate {
    /**
     * Creates a project update model backed by a projects manager.
     * @param {ProjectsManager} projectsManager Manager used for update operations.
     * @param {Object} data Update data returned by the database.
     */
    constructor(projectsManager, { id, project_id, title, description, created_at }) {
        this.projectsManager = projectsManager;
        this.id = id;
        this.project_id = project_id;
        this.title = title;
        this.description = description;
        this.created_at = created_at;
    }

    toJSON() {
        return {
            id: this.id,
            project_id: this.project_id,
            title: this.title,
            description: this.description,
            created_at: this.created_at,
        };
    }

    /**
     * Updates this project update.
     * @param {Object} updatedData Fields to update.
     * @returns {Promise<ProjectUpdate|null>} The updated project update, or null if it does not exist.
     */
    update(updatedData) {
        return this.projectsManager.updateProjectUpdate(this.id, updatedData);
    }

    /**
     * Deletes this project update.
     * @returns {Promise<boolean>} Whether the project update was deleted.
     */
    delete() {
        return this.projectsManager.deleteProjectUpdate(this.id);
    }
}

class ProjectsManager {
    /**
     * Creates a projects manager.
     * @param {Object} db Database pool or connection.
     */
    constructor(db) {
        this.db = db;
    }

    /** @returns {Promise<Project[]>} All projects ordered by creation date. */
    async getProjects() {
        const [rows] = await this.db.query(`
            SELECT id, title, icon, icon_color, status, description,
                   tags, owner_name, owner_username, created_at, created_by
            FROM projects
            ORDER BY created_at DESC
        `);

        return rows.map((row) => new Project(this, row));
    }

    /**
     * Creates a project and its related collaborators and funding entries.
     * @param {Object} projectData Project data to insert.
     * @returns {Promise<Project>} The created project.
     */
    async createProject(projectData) {
        const title = this._requiredField(projectData.title, "title");
        const description = this._requiredField(projectData.description, "description");
        const ownerName = this._requiredField(projectData.owner_name, "owner_name");
        const connection = await this.db.getConnection();

        try {
            await connection.beginTransaction();
            const [result] = await connection.query(`
                INSERT INTO projects (
                    title, icon, icon_color, status, description,
                    tags, owner_name, owner_username, created_by
                )
                VALUES (?, COALESCE(?, 'tabler:rocket'),
                        COALESCE(?, '#2d4ca3'), COALESCE(?, 'Ideado'),
                        COALESCE(?, ''), ?, ?, ?, ?)
            `, [
                title,
                projectData.icon ?? null,
                projectData.icon_color ?? projectData.icon_color ?? null,
                projectData.status ?? null,
                description,
                this._serializeTags(projectData.tags),
                ownerName,
                projectData.owner_username ?? null,
                projectData.created_by ?? null,
            ]);

            await this._replaceProjectRelations(result.insertId, projectData, connection);
            await connection.commit();
            return this.findProjectById(result.insertId, connection);

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    }

    /**
     * Finds a project by ID.
     * @param {string} projectId Project ID to find.
     * @param {Object} [db=this.db] Database pool or connection to query.
     * @returns {Promise<Project|null>} The matching project, or null.
     */
    async findProjectById(projectId) {
        const [rows] = await this.db.query(`
            SELECT id, title, icon, icon_color, status, description,
                   tags, owner_name, owner_username, created_at, created_by
            FROM projects
            WHERE id = ?
        `, [projectId]);

        return rows.length ? new Project(this, rows[0]) : null;
    }

    /**
     * Updates a project and any supplied related data.
     * @param {string} projectId Project ID to update.
     * @param {Object} updatedData Fields and relations to update.
     * @returns {Promise<Project|null>} The updated project, or null if it does not exist.
     */
    async updateProject(projectId, updatedData) {
        const fields = {
            title: updatedData.title,
            icon: updatedData.icon,
            icon_color: updatedData.icon_color, // Nota: Corregí el "updatedData.icon_color ?? updatedData.icon_color" que era redundante
            status: updatedData.status,
            description: updatedData.description,
            tags: updatedData.tags !== undefined ? this._serializeTags(updatedData.tags) : undefined,
            owner_name: updatedData.owner_name,
            owner_username: updatedData.owner_username,
            created_by: updatedData.created_by
        };

        const updates = Object.entries(fields).filter(([_, value]) => value !== undefined);
        const project = await this.findProjectById(projectId);
        if (!project) return null;

        const connection = await this.db.getConnection();

        try {
            await connection.beginTransaction();
            if (updates.length) {
                const values = updates.map(([, value]) => value);
                const assignments = updates.map(([field]) => `${field} = ?`);
                await connection.query(`
                    UPDATE projects
                    SET ${assignments.join(", ")}
                    WHERE id = ?
                `, [...values, projectId]);
            }

            // Updates foreign tables
            await this._replaceProjectRelations(projectId, updatedData, connection);

            await connection.commit();
            return this.findProjectById(projectId, connection);

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    }

    /**
     * Deletes a project and its related collaborators and funding entries.
     * @param {string} projectId Project ID to delete.
     * @returns {Promise<boolean>} Whether the project was deleted.
     */
    async deleteProject(projectId) {
        const connection = await this.db.getConnection();

        try {
            await connection.beginTransaction();
            await connection.query("DELETE FROM project_collaborators WHERE project_id = ?", [projectId]);
            await connection.query("DELETE FROM project_funding WHERE project_id = ?", [projectId]);
            const [result] = await connection.query("DELETE FROM projects WHERE id = ?", [projectId]);
            await connection.commit();
            return result.affectedRows > 0;

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    }

    /**
     * Gets the collaborators for a project.
     * @param {string} projectId Project ID whose collaborators should be returned.
     * @returns {Promise<Object[]>} Project collaborators.
     */
    async getProjectCollaborators(projectId) {
        const [rows] = await this.db.query(`
            SELECT collaborator_name, collaborator_username
            FROM project_collaborators
            WHERE project_id = ?
            ORDER BY collaborator_name
        `, [projectId]);
        return rows.map(({ collaborator_name, collaborator_username }) => ({
            name: collaborator_name,
            username: collaborator_username,
        }));
    }

    /**
     * Gets the relations for a project.
     * @param {string} projectId Project ID whose relations should be returned.
     * @returns {Promise<Object[]>} Project relations.
     */
    async getProjectRelations(projectId) {
        const [rows] = await this.db.query(`
            SELECT *
            FROM project_relation
            WHERE project_id = ?
        `, [projectId]);

        // Obtain every related object for the given relations
        const parsedRelations = [];
        for (const row of rows) {
            var relatedObject
            // If relation is a discussion, fetch the discussion data
            if (row.type === 'discussion') {
                const discussionManager = new DiscussionsManager(this.db);
                const discussion = await discussionManager.findDiscussionById(row.related_id);

                if (!discussion) {
                    // Handle the case where the discussion is not found
                    console.warn(`Discussion with ID ${row.related_id} not found for project ${projectId}`);
                    continue; // Skip this relation if the discussion is not found
                }

                relatedObject = discussion

            // If relation is a form, fetch the form data
            } else if (row.type === 'form') {
                const formManager = new FormManager(this.db);
                const form = await formManager.getFormById(row.related_id);

                if (!form) {
                    // Handle the case where the form is not found
                    console.warn(`Form with ID ${row.related_id} not found for project ${projectId}`);
                    continue; // Skip this relation if the form is not found
                }

                relatedObject = form

            } else if (row.type === 'contract') {
                const contractManager = new ContractManager(this.db);
                const contract = await contractManager.getContractById(row.related_id);

                if (!contract) {
                    // Handle the case where the contract is not found
                    console.warn(`Contract with ID ${row.related_id} not found for project ${projectId}`);
                    continue; // Skip this relation if the contract is not found
                }

                relatedObject = contract

            } else if (row.type === 'link') {
                relatedObject = {}
            }
            
            parsedRelations.push(new ProjectRelation(this, {
                project_id: row.project_id,
                type: row.type,
                comment: row.comment,
                related: relatedObject,
                related_id: row.related_id,
            }));
        } 

        return parsedRelations;
    }


    /**
     * Gets the funding entries for a project.
     * @param {string} projectId Project ID whose funding should be returned.
     * @returns {Promise<Object[]>} Project funding entries.
     */
    async getProjectFunding(projectId) {
        const [rows] = await this.db.query(`
            SELECT id, contributor, contribution
            FROM project_funding
            WHERE project_id = ?
            ORDER BY id
        `, [projectId]);
        return rows.map(({ id, contributor, contribution }) => ({
            id,
            who: contributor,
            what: contribution,
        }));
    }

    /**
     * Adds one collaborator to a project.
     * @param {string} projectId Project ID.
     * @param {Object|string} collaborator Collaborator name or data.
     * @returns {Promise<Object>} The added collaborator.
     */
    async addProjectCollaborator(projectId, collaborator) {
        const { name, username } = this._normalizeCollaborator(collaborator);
        const [result] = await this.db.query(
            `INSERT INTO project_collaborators
                (project_id, collaborator_name, collaborator_username)
             VALUES (?, ?, ?)`,
            [projectId, name, username],
        );
        return { name, username, projectId, added: result.affectedRows > 0 };
    }

    /**
     * Removes one collaborator from a project.
     * @param {string} projectId Project ID.
     * @param {string} collaboratorName Collaborator name.
     * @returns {Promise<boolean>} Whether a collaborator was removed.
     */
    async removeProjectCollaborator(projectId, collaboratorName) {
        const name = this._requiredField(collaboratorName, "collaborator name");
        const [result] = await this.db.query(
            "DELETE FROM project_collaborators WHERE project_id = ? AND collaborator_name = ?",
            [projectId, name],
        );
        return result.affectedRows > 0;
    }

    /**
     * Adds one funding entry to a project.
     * @param {string} projectId Project ID.
     * @param {Object} funding Funding data.
     * @returns {Promise<Object>} The added funding entry.
     */
    async addProjectFunding(projectId, funding) {
        const { contributor, contribution } = this._normalizeFunding(funding);
        const [result] = await this.db.query(
            `INSERT INTO project_funding
                (project_id, contributor, contribution)
             VALUES (?, ?, ?)`,
            [projectId, contributor, contribution],
        );
        return { id: result.insertId, who: contributor, what: contribution };
    }

    /**
     * Removes one funding entry from a project.
     * @param {string} projectId Project ID.
     * @param {number|string} fundingId Funding entry ID.
     * @returns {Promise<boolean>} Whether a funding entry was removed.
     */
    async removeProjectFunding(projectId, fundingId) {
        const id = this._requiredField(fundingId, "funding id");
        const [result] = await this.db.query(
            "DELETE FROM project_funding WHERE project_id = ? AND id = ?",
            [projectId, id],
        );
        return result.affectedRows > 0;
    }

    /**
     * Gets all updates for a project, ordered from newest to oldest.
     * @param {string} projectId Project ID whose updates should be returned.
     * @returns {Promise<ProjectUpdate[]>} Project updates.
     */
    async getProjectUpdates(projectId) {
        const [rows] = await this.db.query(`
            SELECT id, project_id, title, description, created_at
            FROM project_updates
            WHERE project_id = ?
            ORDER BY created_at DESC
        `, [projectId]);
        return rows.map((row) => new ProjectUpdate(this, row));
    }

    /**
     * Finds a project update by ID.
     * @param {string} updateId Project update ID to find.
     * @param {string} [projectId] Optional project ID used to scope the lookup.
     * @returns {Promise<ProjectUpdate|null>} The matching project update, or null.
     */
    async findProjectUpdateById(updateId, projectId) {
        const conditions = ["id = ?"];
        const values = [updateId];
        if (projectId !== undefined) {
            conditions.push("project_id = ?");
            values.push(projectId);
        }

        const [rows] = await this.db.query(`
            SELECT id, project_id, title, description, created_at
            FROM project_updates
            WHERE ${conditions.join(" AND ")}
        `, values);
        return rows.length ? new ProjectUpdate(this, rows[0]) : null;
    }

    /**
     * Creates a project update.
     * @param {string} projectId Project ID to update.
     * @param {Object} updateData Project update data to insert.
     * @returns {Promise<ProjectUpdate>} The created project update.
     */
    async createProjectUpdate(projectId, updateData) {
        const title = this._requiredField(updateData.title, "title");
        const description = this._requiredField(
            updateData.description,
            "description",
        );

        const [result] = await this.db.query(`
            INSERT INTO project_updates (project_id, title, description)
            VALUES (?, ?, ?)
        `, [projectId, title, description]);
        return this.findProjectUpdateById(result.insertId, projectId);
    }

    /**
     * Updates a project update.
     * @param {string} updateId Project update ID to update.
     * @param {Object} updatedData Fields to update.
     * @returns {Promise<ProjectUpdate|null>} The updated project update, or null if it does not exist.
     */
    async updateProjectUpdate(updateId, updatedData) {
        const fields = Object.entries({
            title: updatedData.title,
            description: updatedData.description,
        }).filter(([, value]) => value !== undefined);

        if (!fields.length) return this.findProjectUpdateById(updateId);

        const assignments = fields.map(([field]) => `${field} = ?`);
        const [result] = await this.db.query(`
            UPDATE project_updates
            SET ${assignments.join(", ")}
            WHERE id = ?
        `, [...fields.map(([, value]) => value), updateId]);
        return result.affectedRows ? this.findProjectUpdateById(updateId) : null;
    }

    /**
     * Deletes a project update.
     * @param {string} updateId Project update ID to delete.
     * @returns {Promise<boolean>} Whether the project update was deleted.
     */
    async deleteProjectUpdate(updateId) {
        const [result] = await this.db.query(
            "DELETE FROM project_updates WHERE id = ?",
            [updateId],
        );
        return result.affectedRows > 0;
    }

    /**
     * Finds a user by username to use as the project owner.
     * @param {string} username Owner username.
     * @returns {Promise<Object|null>} The owner user, or null when no username or user exists.
     */
    async getProjectOwner(username) {
        if (!username) return null;

        const [rows] = await this.db.query(
            "SELECT username, nick, role, discord_id, avatar_url, created_at FROM users WHERE username = ?",
            [username],
        );
        return rows[0] || null;
    }

    /**
     * Replaces supplied collaborator and funding relations for a project.
     * @param {string} projectId Project ID whose relations should be replaced.
     * @param {Object} projectData Data containing optional collaborator and funding arrays.
     * @param {Object} [db=this.db] Database pool or connection to query.
     * @returns {Promise<void>}
     */
    async _replaceProjectRelations(projectId, projectData, db = this.db) {
        // Handle collaborators
        if (projectData.collabs !== undefined || projectData.collaborators !== undefined) {
            const collaborators = projectData.collabs ?? projectData.collaborators ?? [];
            if (!Array.isArray(collaborators)) {
                throw new TypeError("Project collaborators must be an array");
            }

            await db.query("DELETE FROM project_collaborators WHERE project_id = ?", [projectId]);
            for (const collaborator of collaborators) {
                const { name, username } = this._normalizeCollaborator(collaborator);
                await db.query(
                    `INSERT INTO project_collaborators
                        (project_id, collaborator_name, collaborator_username)
                     VALUES (?, ?, ?)`,
                    [projectId, name, username],
                );
            }
        }

        // Handle funding
        if (projectData.funding !== undefined) {
            if (!Array.isArray(projectData.funding)) {
                throw new TypeError("Project funding must be an array");
            }

            await db.query("DELETE FROM project_funding WHERE project_id = ?", [projectId]);
            for (const funding of projectData.funding) {
                const { contributor, contribution } = this._normalizeFunding(funding);

                await db.query(
                    `INSERT INTO project_funding
                        (project_id, contributor, contribution)
                     VALUES (?, ?, ?)`,
                    [projectId, contributor, contribution],
                );
            }
        }

        // Handle element relations
        if (projectData.relations !== undefined) {
            if(!Array.isArray(projectData.relations)) {
                throw new Error("Project relations must be an array")
            }

            await db.query("DELETE FROM project_relation WHERE project_id = ?", [projectId]);
            for (const relation of projectData.relations) {
                const { type, comment, related_id } = this._normalizeRelation(relation);

                await db.query(
                    `INSERT INTO project_relation
                        (project_id, type, comment, related_id)
                     VALUES (?, ?, ?, ?)`,
                    [projectId, type, comment, related_id],
                );
            }
        }
    }

    _normalizeCollaborator(collaborator) {
        if (!collaborator || (typeof collaborator !== "string" && typeof collaborator.name !== "string")) {
            throw new TypeError("Each project collaborator must have a name");
        }

        const name = typeof collaborator === "string" ? collaborator.trim() : collaborator.name.trim();
        if (!name) throw new TypeError("Project collaborator name is required");

        return {
            name,
            username: typeof collaborator === "string" ? null : collaborator.username ?? null,
        };
    }

    _normalizeFunding(funding) {
        if (!funding || typeof funding !== "object") {
            throw new TypeError("Each project funding entry must be an object");
        }

        return {
            contributor: String(funding.who ?? funding.contributor ?? "").trim(),
            contribution: String(funding.what ?? funding.contribution ?? "").trim(),
        };
    }

    _normalizeRelation(relation) {
        if(!relation || typeof relation !== "object") {
            throw new TypeError("Each project relation must be an object");
        }

        return {
            type: String(relation.type ?? "").trim(),
            comment: String(relation.comment ?? "").trim(),
            related_id: String(relation.related_id ?? "").trim(),
        }
    }

    /**
     * Serializes tags into the database representation.
     * @param {string|string[]} tags Tags to serialize.
     * @returns {string} Comma-separated tags.
     */
    _serializeTags(tags) {
        const values = Array.isArray(tags) ? tags : String(tags || "").split(",");
        return values.map((tag) => String(tag).trim()).filter(Boolean).join(", ");
    }

    /**
     * Validates that a required project field is present.
     * @param {*} value Field value to validate.
     * @param {string} fieldName Field name used in the error message.
     * @returns {*} The validated value.
     * @throws {TypeError} If the value is null or undefined.
     */
    _requiredField(value, fieldName) {
        if (value === undefined || value === null) {
            throw new TypeError(`Project ${fieldName} is required`);
        }
        return value;
    }

    /**
     * Creates a router for project-related endpoints.
     * @returns {express.Router} Router for project-related endpoints.
     */
    createRouter() {
        return ProjectsRouter.createRouter(this);
    }
}

module.exports = { Project, ProjectUpdate, ProjectsManager };