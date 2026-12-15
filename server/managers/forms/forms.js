const { FormRouter } = require("./forms_router")

class Form {
    constructor(formManager, { id, title, header_content, description, max_responses, created_at, created_by }) {
        this.formsManager = formManager;
        this.id = id;
        this.title = title;
        this.header_content = header_content ?? "";
        this.description = description;
        this.max_responses = max_responses;
        this.created_at = created_at;
        this.created_by = created_by;
    }

    toJSON() {
        return {
            id: this.id,
            title: this.title,
            header_content: this.header_content,
            description: this.description,
            max_responses: this.max_responses,
            created_at: this.created_at,
            created_by: this.created_by,
        };
    }
}


class FormQuestion {
    constructor(formManager, { id, form_id, title, description, placeholder, position, question, type, required }) {
        this.formsManager = formManager;

        this.id = id;
        this.form_id = form_id;
        this.title = title;
        this.description = description;
        this.placeholder = placeholder ?? "";
        this.position = position;
        this.question = question;
        this.type = type;
        this.required = required;
    }

    toJSON() {
        return {
            id: this.id,
            form_id: this.form_id,
            title: this.title,
            description: this.description,
            placeholder: this.placeholder,
            position: this.position,
            question: this.question,
            type: this.type,
            required: this.required,
        };
    }

    async delete() {
        return this.formsManager.deleteFormQuestion(this.id);
    }
}

class FormResponse {
    constructor(formManager, { id, form_id, responder, response, created_at }) {
        this.formsManager = formManager;
        this.id = id;
        this.form_id = form_id;
        this.responder = responder;
        this.response = response;
        this.created_at = created_at;
    }

    toJSON() {
        return {
            id: this.id,
            form_id: this.form_id,
            responder: this.responder,
            response: this.response,
            created_at: this.created_at,
        };
    }

    async delete() {
        return this.formsManager.deleteFormResponse(this.id);
    }
}


class FormManager {
    constructor(db) {
        this.db = db;
    }


    /** @returns {Promise<Form[]>} All forms in the database, ordered by creation date (newest first). */
    async getForms() {
        const [rows] = await this.db.query(`SELECT * FROM forms ORDER BY created_at DESC`);
        return rows.map(row => new Form(this, row));
    }

    /**
     * Gets a form by its ID.
     * @param {string} id The ID of the form to find.
     * @returns {Promise<Form|null>} The form if found, otherwise null.
     */
    async getFormById(formId) {
        const [rows] = await this.db.query(`SELECT * FROM forms WHERE id = ?`, [formId]);
        return rows.length ? new Form(this, rows[0]) : null;
    }

    /**
     * Creates  form.
     * @param {Object} formData Form data to insert.
     * @returns {Promise<Form>} The newly created form.
     */
    async createForm(formData) {
        const [result] = await this.db.query(`
            INSERT INTO forms (title, header_content, description, max_responses, created_by)
            VALUES (?, ?, ?, ?, ?)
        `, [
            formData.title,
            formData.header_content ?? "",
            formData.description,
            formData.max_responses > 0 ? formData.max_responses : 1,
            formData.created_by,
        ]);
        return this.getFormById(result.insertId);
    }
    
    /**
     * Updates a form with the given ID using the provided data.
     * @param {string} formId Form ID to update.
     * @param {*} formData Fields to update.
     */
    async updateForm(formId, formData) {
        const fields = {
            title: formData.title,
            header_content: formData.header_content,
            description: formData.description,
            max_responses: formData.max_responses,
        }

        const updates = Object.entries(fields).filter(([_, value]) => value !== undefined)
        const form = await this.getFormById(formId);
        if (!form) return null;

        const connection = await this.db.getConnection();

        try {
            await connection.beginTransaction();
            if (updates.length > 0) {
                const setClause = updates.map(([key]) => `${key} = ?`).join(", ");
                const values = updates.map(([_, value]) => value);
                await connection.query(`UPDATE forms SET ${setClause} WHERE id = ?`, [...values, formId]);
            }
            await connection.commit();
            return this.getFormById(formId);

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    }

    /**
     * Deletes a form with the given ID.
     * @param {string} formId Form ID to delete.
     */
    async deleteForm(formId) {
        const [result] = await this.db.query("DELETE FROM forms WHERE id = ?", [formId]);
        return result.affectedRows > 0; // Returns true if a row was deleted, false otherwise
    }




    /**
     * Retrieves all questions for a specific form, ordered by creation date (oldest first).
     * @param {string} formId 
     * @returns {Promise<FormQuestion[]>} All questions for the given form, ordered by creation date (oldest first).
     */
    async getFormQuestions(formId) {
        const [rows] = await this.db.query("SELECT * FROM forms_questions WHERE form_id = ? ORDER BY position", [formId]);
        return rows.map(row => new FormQuestion(this, row));
    }

    /**
     * Retrieves a specific question by its ID.
     * @param {string} questionId
     * @returns {Promise<FormQuestion|null>} The question if found, otherwise null.
     */
    async getFormQuestionById(questionId) {
        const [rows] = await this.db.query("SELECT * FROM forms_questions WHERE id = ?", [questionId]);
        return rows.length ? new FormQuestion(this, rows[0]) : null;
    }

    /**
     * Creates a new question for a specific form.
     * @param {string} formId The ID of the form to which the question belongs.
     * @param {Object} questionData The data for the new question.
     */
    async createFormQuestion(formId, questionData) {
        const [result] = await this.db.query(`
            INSERT INTO forms_questions (form_id, position, question, title, description, placeholder, type, options, required)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            formId, 
            questionData.position, 
            JSON.stringify(questionData.question),
            questionData.title, 
            questionData.description,
            questionData.placeholder ?? "",
            questionData.type, 
            JSON.stringify(questionData.options), 
            questionData.required]);
        return this.getFormQuestionById(result.insertId);
    }

    /**
     * Updates a specific question by its ID.
     * @param {string} questionId The ID of the question to update.
     * @param {Object} questionData The data to update the question with.
     * @returns {Promise<FormQuestion|null>} The updated question if found, otherwise null.
     */
    async updateFormQuestion(questionId, questionData) {
        const existingQuestion = questionData.placeholder === undefined
            ? await this.getFormQuestionById(questionId)
            : null;
        await this.db.query(`
            UPDATE forms_questions
            SET position = ?, question = ?, title = ?, description = ?, placeholder = ?, type = ?, options = ?, required = ?
            WHERE id = ?
        `, [
            questionData.position, 
            JSON.stringify(questionData.question),
            questionData.title, 
            questionData.description,
            questionData.placeholder ?? existingQuestion?.placeholder ?? "",
            questionData.type, 
            JSON.stringify(questionData.options), 
            questionData.required, 
            questionId]);
        return this.getFormQuestionById(questionId);
    }

    async reorderFormQuestions(formId, questionIds) {
        const orderedIds = questionIds.map(String);
        const requestedIds = new Set(orderedIds);
        const connection = await this.db.getConnection();

        try {
            await connection.beginTransaction();
            const [rows] = await connection.query(
                "SELECT id FROM forms_questions WHERE form_id = ? FOR UPDATE",
                [formId]
            );
            const existingIds = rows.map((row) => String(row.id));
            if (requestedIds.size !== orderedIds.length
                || existingIds.length !== orderedIds.length
                || existingIds.some((id) => !requestedIds.has(id))) {
                await connection.rollback();
                return null;
            }

            for (let position = 0; position < orderedIds.length; position += 1) {
                await connection.query(
                    "UPDATE forms_questions SET position = ? WHERE form_id = ? AND id = ?",
                    [position, formId, orderedIds[position]]
                );
            }

            await connection.commit();
            return this.getFormQuestions(formId);
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }

    /**
     * Deletes a specific question by its ID.
     * @param {string} questionId The ID of the question to delete.
     * @returns {Promise<boolean>} True if the question was deleted, false otherwise.
     */
    async deleteFormQuestion(questionId) {
        const [result] = await this.db.query("DELETE FROM forms_questions WHERE id = ?", [questionId]);
        return result.affectedRows > 0; // Returns true if a row was deleted, false otherwise
    }


    

    /**
     * Retrieves all responses for a specific form, ordered by creation date (newest first).
     * @param {string} formId The id of the form to look in
     * @returns 
     */
    async getFormResponses(formId) {
        const [rows] = await this.db.query("SELECT * FROM forms_responses WHERE form_id = ? ORDER BY created_at DESC", [formId]);
        return rows.map(row => new FormResponse(this, row));
    }

    /**
     * Retrieves a specific form response by its ID.
     * @param {string} responseId The ID of the response to retrieve.
     * @returns {Promise<FormResponse|null>} The form response if found, otherwise null.
     */
    async getFormResponseById(responseId) {
        const [rows] = await this.db.query("SELECT * FROM forms_responses WHERE id = ?", [responseId]);
        return rows.length ? new FormResponse(this, rows[0]) : null;
    }

    /**
     * Creates a new response for a specific form.
     * @param {string} formId The ID of the form to which the response belongs.
     * @param {Object} responseData The data for the new response.
     * @returns {Promise<FormResponse|null>} The new form response if created, otherwise null.
     */
    async createFormResponse(formId, responseData) {
        const [result] = await this.db.query(`
            INSERT INTO forms_responses (form_id, responder, response) 
            VALUES (?, ?, ?)
        `, [formId, responseData.responder, JSON.stringify(responseData.response)]);
        return this.getFormResponseById(result.insertId);
    }

    /**
     * Deletes a specific form response by its ID.
     * @param {string} responseId The ID of the response to delete.
     * @returns {Promise<boolean>} True if the response was deleted, false otherwise.
     */
    async deleteFormResponse(responseId) {
        const [result] = await this.db.query("DELETE FROM forms_responses WHERE id = ?", [responseId]);
        return result.affectedRows > 0; // Returns true if a row was deleted, false otherwise
    }

    /**
     * Gets all responses for a specific form submitted by a specific responder, ordered by creation date (newest first).
     * @param {string} formId The if of the form to look in
     * @param {string} responder The username of the responder to look for
     * @returns {Promise<FormResponse[]>} All responses for the given form and responder, ordered by creation date (newest first).
     */
    async getFormResponsesByResponder(formId, responder) {
        const [rows] = await this.db.query("SELECT * FROM forms_responses WHERE form_id = ? AND responder = ? ORDER BY created_at DESC", [formId, responder]);
        return rows.map(row => new FormResponse(this, row));
    }


    /**
     * Checks if a question is valid for a form.
     * @param {Object} questionData The question data to validate.
     * @param {string} type The type of the question to validate.
     * @returns {boolean}
     */
    isValidQuestion(questionData, type) {
        if (!questionData || typeof questionData !== "object") {
            return false;
        }

        const hasValidDateRange = () => {
            const fromMs = Date.parse(questionData.from);
            const toMs = Date.parse(questionData.to);
            return !Number.isNaN(fromMs) && !Number.isNaN(toMs) && fromMs <= toMs;
        };

        switch (type) {
            case "short_text":
            case "long_text":
                return questionData.maximum === undefined ||
                    (Number.isFinite(questionData.maximum) && questionData.maximum >= 0);

            case "number": {
                const { minimum, maximum } = questionData;
                const minValid = minimum === undefined || Number.isFinite(minimum);
                const maxValid = maximum === undefined || Number.isFinite(maximum);
                const rangeValid =
                    minimum === undefined ||
                    maximum === undefined ||
                    minimum <= maximum;
                return minValid && maxValid && rangeValid;
            }

            case "multiple_choice":
            case "single_choice":
                return Array.isArray(questionData.options) &&
                    questionData.options.every(option => typeof option === "string");

            case "rating_5":
            case "rating_10":
                return true;

            case "checkbox":
                return Array.isArray(questionData.options) &&
                    questionData.options.every(option => typeof option === "string") &&
                    (questionData.maximum === undefined ||
                        (Number.isFinite(questionData.maximum) &&
                            questionData.maximum >= 0 &&
                            questionData.maximum <= questionData.options.length));

            case "date":
                return hasValidDateRange();

            case "availability":
                return hasValidDateRange() &&
                    Number.isFinite(questionData.preferenceLevels) &&
                    questionData.preferenceLevels > 0;

            default:
                return false;
        }
    }

    /**
     * Checks if a response body is valid for a form.
     * @param {string} formId The ID of the form to validate against.
     * @param {Object} responseBody The response body to validate.
     * @returns {Promise<{success: boolean, questionId?: string, message?: string}>}
     */
    async isValidResponseBody(formId, responseBody) {
        if (!responseBody || typeof responseBody !== "object") {
            return { success: false, message: "Invalid response body" };
        }

        const questions = await this.getFormQuestions(formId);
        const questionMap = new Map(questions.map(q => [q.id, q]));

        const err = (questionId, message) => ({ success: false, questionId, message });

        const parseDateMs = (value) => {
            if (typeof value !== "string" && !(value instanceof Date)) return NaN;
            return value instanceof Date ? value.getTime() : Date.parse(value);
        };

        for (const [questionId, question] of questionMap) {
            const hasKey = Object.hasOwn(responseBody, questionId);
            const responseValue = hasKey ? responseBody[questionId] : undefined;
            const isEmpty = responseValue === undefined || responseValue === null || responseValue === "";

            if (question.required && isEmpty) {
                return err(questionId, "Response is required");
            }

            // Skip type validation for omitted/empty optional responses
            if (!question.required && (responseValue === undefined || responseValue === null)) {
                continue;
            }

            const config = question.question ?? {};
            const options = Array.isArray(config.options)
                            ? config.options
                            : [];

            switch (question.type) {
                case "short_text":
                case "long_text":
                    if (typeof responseValue !== "string") {
                        return err(questionId, "Response must be a string");
                    }
                    if (config.maximum !== undefined && responseValue.length > config.maximum) {
                        return err(questionId, "Response is too long");
                    }
                    break;

                case "multiple_choice":
                    if (!Array.isArray(responseValue)) {
                        return err(questionId, "Response must be an array");
                    }
                    if (!responseValue.every(val => typeof val === "string" && options.includes(val))) {
                        return err(questionId, "Response contains invalid values");
                    }
                    if (config.maximum !== undefined && responseValue.length > config.maximum) {
                        return err(questionId, "Response has too many values");
                    }
                    break;

                case "single_choice":
                    if (typeof responseValue !== "string") {
                        return err(questionId, "Response must be a string");
                    }
                    if (!options.includes(responseValue)) {
                        return err(questionId, "Response contains invalid values");
                    }
                    break;

                case "rating_5":
                case "rating_10": {
                    const maxRating = question.type === "rating_5" ? 5 : 10;
                    if (
                        typeof responseValue !== "number" ||
                        !Number.isInteger(responseValue) ||
                        responseValue < 1 ||
                        responseValue > maxRating
                    ) {
                        return err(questionId, `Response must be an integer between 1 and ${maxRating}`);
                    }
                    break;
                }

                case "checkbox":
                    if (!Array.isArray(responseValue)) {
                        return err(questionId, "Response must be an array");
                    }
                    if (!responseValue.every(val => typeof val === "string" && options.includes(val))) {
                        return err(questionId, "Response contains invalid values");
                    }
                    if (config.maximum !== undefined && responseValue.length > config.maximum) {
                        return err(questionId, "Response has too many values");
                    }
                    break;

                case "date": {
                    const valMs = parseDateMs(responseValue);
                    if (Number.isNaN(valMs)) {
                        return err(questionId, "Response must be a valid date");
                    }

                    const fromMs = config.from !== undefined ? parseDateMs(config.from) : NaN;
                    const toMs = config.to !== undefined ? parseDateMs(config.to) : NaN;
                    
                    if (!Number.isNaN(fromMs) && valMs < fromMs) {
                        return err(questionId, "Response is before the allowed date");
                    }
                    if (!Number.isNaN(toMs) && valMs > toMs) {
                        return err(questionId, "Response is after the allowed date");
                    }
                    break;
                }

                case "availability": {
                    if (!Array.isArray(responseValue)) {
                        return err(questionId, "Response must be an array");
                    }
                    const fromMs = config.from !== undefined ? parseDateMs(config.from) : NaN;
                    const toMs = config.to !== undefined ? parseDateMs(config.to) : NaN;

                    for (const slot of responseValue) {
                        if (!slot || typeof slot !== "object") {
                            return err(questionId, "Response must be an array of valid availability objects");
                        }
                        const slotMs = parseDateMs(slot.date);
                        if (Number.isNaN(slotMs)) {
                            return err(questionId, "Response must be an array of valid dates");
                        }
                        if (!Number.isNaN(fromMs) && slotMs < fromMs) {
                            return err(questionId, "Response contains dates before the allowed date");
                        }
                        if (!Number.isNaN(toMs) && slotMs > toMs) {
                            return err(questionId, "Response contains dates after the allowed date");
                        }
                        if (config.preferenceLevels !== undefined) {
                            if (
                                !Number.isInteger(slot.preference) ||
                                slot.preference < 1 ||
                                slot.preference > config.preferenceLevels
                            ) {
                                return err(questionId, "Response contains invalid preference levels");
                            }
                        }
                    }
                    break;
                }

                case "number":
                    if (typeof responseValue !== "number" || !Number.isFinite(responseValue)) {
                        return err(questionId, "Response must be a number");
                    }
                    if (config.minimum !== undefined && responseValue < config.minimum) {
                        return err(questionId, "Response is below the minimum value");
                    }
                    if (config.maximum !== undefined && responseValue > config.maximum) {
                        return err(questionId, "Response is above the maximum value");
                    }
                    break;

                default:
                    break;
            }
        }

        return { success: true };
    }

    createRouter() {
        return FormRouter.createRouter(this);
    }
}

module.exports = { FormManager, Form, FormQuestion, FormResponse };