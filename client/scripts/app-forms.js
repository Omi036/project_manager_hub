const FORM_QUESTION_TYPES = [
    ["short_text", "Texto corto"],
    ["long_text", "Texto largo"],
    ["number", "Número"],
    ["single_choice", "Opción única"],
    ["multiple_choice", "Selección múltiple"],
    ["checkbox", "Casillas"],
    ["rating_5", "Valoración (1-5)"],
    ["rating_10", "Valoración (1-10)"],
    ["date", "Fecha"],
    ["availability", "Disponibilidad"],
];

let editingFormQuestionId = null;
let editingForm = false;
let formActionError = "";
let formRespondentState = { formId: null, username: null, responses: null, loading: false, error: null };
let formReviewState = { formId: null, responses: [], loading: false, error: null, visible: false, selectedId: null };
let formQuestionOrderDraft = { formId: null, questionIds: [] };
let formQuestionOrderSaving = false;
let formQuestionOrderError = "";
let draggedFormQuestionId = null;
let formQuestionDropApplied = false;
let formQuestionDragPreviewOrder = null;
const formQuestionCardAnimations = new WeakMap();
const transparentFormQuestionDragImage = document.createElement("canvas");
transparentFormQuestionDragImage.width = 1;
transparentFormQuestionDragImage.height = 1;
transparentFormQuestionDragImage.style.position = "fixed";
transparentFormQuestionDragImage.style.top = "0";
transparentFormQuestionDragImage.style.left = "0";
transparentFormQuestionDragImage.style.pointerEvents = "none";
document.body.appendChild(transparentFormQuestionDragImage);

function getFormQuestionOrder(form) {
    const formId = String(form.id);
    const questionIds = form.questions.map((question) => String(question.id));
    if (formQuestionOrderDraft.formId !== formId) {
        formQuestionOrderDraft = { formId, questionIds };
        formQuestionOrderError = "";
        return questionIds;
    }

    const currentIds = new Set(questionIds);
    const orderedIds = [];
    const seenIds = new Set();
    for (const id of formQuestionOrderDraft.questionIds) {
        if (currentIds.has(id) && !seenIds.has(id)) {
            orderedIds.push(id);
            seenIds.add(id);
        }
    }
    for (const id of questionIds) {
        if (!seenIds.has(id)) orderedIds.push(id);
    }
    formQuestionOrderDraft = { formId, questionIds: orderedIds };
    return orderedIds;
}

function moveFormQuestion(form, questionId, offset) {
    const questionIds = [...getFormQuestionOrder(form)];
    const index = questionIds.indexOf(String(questionId));
    const nextIndex = index + offset;
    if (index < 0 || nextIndex < 0 || nextIndex >= questionIds.length) return;

    [questionIds[index], questionIds[nextIndex]] = [questionIds[nextIndex], questionIds[index]];
    formQuestionOrderDraft = { formId: String(form.id), questionIds };
    formQuestionOrderError = "";
    render();
}

async function applyFormQuestionOrder(form) {
    if (formQuestionOrderSaving) return;
    const questionIds = getFormQuestionOrder(form);
    const storedIds = form.questions.map((question) => String(question.id));
    if (questionIds.every((id, index) => id === storedIds[index])) return;

    formQuestionOrderSaving = true;
    formQuestionOrderError = "";
    render();
    try {
        await API.reorderFormQuestions(form.id, questionIds);
    } catch (error) {
        formQuestionOrderError = `No se pudo aplicar el nuevo orden: ${error.message}`;
    } finally {
        formQuestionOrderSaving = false;
        render();
    }
}

function renderForms() {
    if (API.formsLoading && !forms.length) {
        setAppDOM('<div class="empty"><p role="status">Cargando formularios…</p></div>');
        return;
    }

    if (API.formsError && !forms.length) {
        setAppDOM(`
            <div class="empty">
                <h2>No se pudieron cargar los formularios</h2>
                <p>Comprueba la conexión e inténtalo de nuevo.</p>
                <button class="btn pri" data-retryforms>Reintentar</button>
                <button class="btn" data-backhome>Volver al inicio</button>
            </div>
        `);
        return;
    }

    const formCards = forms.map((form) => `
        <article class="form-card">
            <button class="form-card-open" data-openform="${esc(form.id)}">
                <span class="form-card-title">${esc(form.title)}</span>
                <span class="form-card-description mute">${esc(form.description || "Sin descripción")}</span>
                <small>Creado por ${esc(getUserByName(form.created_by).nick)} · ${formatDay(form.created_at)}</small>
            </button>
            <span class="form-card-count mute">${form.questions.length} ${form.questions.length === 1 ? "pregunta" : "preguntas"}</span>
        </article>
    `).join("");

    // Previous form
    /**
     * 

    <form id="form_create_form" class="form-editor">
                    <h2>Crear formulario</h2>
                    <label>Título<input name="title" maxlength="160" required></label>
                    <label>Descripción<textarea name="description" rows="3" required></textarea></label>
                    <label>Respuestas permitidas por persona
                        <input name="max_responses" type="number" min="1" step="1" value="1" required>
                    </label>
                    <p class="form-error" id="form-create-error" role="alert"></p>
                    <button class="btn pri" type="submit">Crear formulario</button>
                </form>
     */

    setAppDOM(`

        <div class="head">
            <h1>Formularios</h1>
            <span>${forms.length}</span>

            <div class="head-actions">
                ${API.isAuthenticated ? 
                '<button class="btn pri" data-newforms>+ Nuevo formulario</button>' : ""}
                <button class="btn" data-backhome>Volver al inicio</button>
            </div>
        </div>

        

        <section class="panel form-list">
            ${API.isAuthenticated ? `
                
                
                
            ` : '<p class="muted margin_left">Inicia sesión para crear formularios o responder.</p>'}
            <div class="form-card-list">
                ${formCards || '<p class="muted margin_left margin_bottom">Aún no hay formularios.</p>'}
            </div>
        </section>
    `);
}

function formConfigMarkup(type, raw_config = "{}") {
    var config
    try {
        config = JSON.parse(raw_config)
    } catch(err) {
        config = raw_config
    }

    const input = (label, name, value, options = "") => `
        <label>${label}<input name="${name}" type="number" ${options} value="${value == null ? "" : esc(value)}"></label>
    `;
    const dateInput = (label, name, value) => `
        <label>${label}<input name="${name}" type="date" value="${esc(value ? String(value).slice(0, 10) : "")}" required></label>
    `;

    if (type === "short_text" || type === "long_text") {
        return input("Longitud máxima (opcional)", "maximum", config.maximum, 'min="0" step="1"');
    }
    if (type === "number") {
        return input("Valor mínimo (opcional)", "minimum", config.minimum, 'step="any"') +
            input("Valor máximo (opcional)", "maximum", config.maximum, 'step="any"');
    }
    if (type === "single_choice" || type === "multiple_choice" || type === "checkbox") {
        return `
            <label>Opciones (una por línea)
                <textarea name="options" rows="4" required>${esc((config.options || []).join("\n"))}</textarea>
            </label>
            ${type !== "single_choice" ? input("Máximo de selecciones (opcional)", "maximum", config.maximum, 'min="0" step="1"') : ""}
        `;
    }
    if (type === "date" || type === "availability") {
        return dateInput("Desde", "from", config.from) +
            dateInput("Hasta", "to", config.to) +
            (type === "availability" ? input("Niveles de preferencia", "preferenceLevels", config.preferenceLevels || 3, 'min="1" step="1" required') : "");
    }
    return '<p class="muted">Este tipo no requiere configuración.</p>';
}

function formQuestionEditorMarkup(form) {
    const question = form.questions.find((entry) => String(entry.id) === String(editingFormQuestionId));
    const config = question?.question || {};
    const type = question?.type || "short_text";

    return `
            <h2>${question ? "Editar pregunta" : "Añadir pregunta"}</h2>
            <label>Pregunta<input name="title" maxlength="200" value="${esc(question?.title || "")}" required></label>
            <label>Descripción (opcional)<textarea name="description" rows="2">${esc(question?.description || "")}</textarea></label>
            <label>Texto de ejemplo (opcional)<input name="placeholder" maxlength="200" value="${esc(question?.placeholder || "")}"></label>
            <label class="hor">
                <label>Tipo
                <select name="type" id="form_question_type">
                    ${FORM_QUESTION_TYPES.map(([value, label]) => `<option value="${value}"${value === type ? " selected" : ""}>${label}</option>`).join("")}
                </select>
                </label>
                <label class="form-checkbox">Obligatoria<input name="required" type="checkbox"${question?.required ? " checked" : ""}></label>
            </label>
            <div class="form-question-config" id="form_question_config">
                ${formConfigMarkup(type, config)}
            </div>
            <p class="form-error" id="form-question-error" role="alert"></p>
            <div class="form-actions">
                <button class="btn pri" type="submit">${question ? "Guardar pregunta" : "Añadir pregunta"}</button>
                ${question ? '<button class="btn del" data-delete-question="' + esc(question.id) + '">Eliminar pregunta</button>' : ""}
                <button class="btn" type="button" data-cancel-question-dialog>Cancelar</button>
            </div>
    `;
}

function openFormQuestion(formId) {
    const form = formId ? API.findForm(formId) : null;
    if (!form) return;
    formQuestionForm.className = "form-editor";
    formQuestionForm.innerHTML = formQuestionEditorMarkup(form);
    formQuestionDialog.showModal();
    formQuestionForm.elements.title.focus();
}

function formQuestionCard(question, canManage, index, canReorder) {
    const typeLabel = FORM_QUESTION_TYPES.find(([value]) => value === question.type)?.[1] || question.type;
    return `
        <article class="form-question-card"${canManage ? ` role="button" tabindex="0" aria-label="Editar pregunta: ${esc(question.title)}" data-edit-form-question="${esc(question.id)}"` : ""}${canReorder ? ` data-form-question-card="${esc(question.id)}"` : ""}>
            ${canReorder ? '<span class="form-question-drag-handle" data-question-drag-handle draggable="true" aria-hidden="true" title="Arrastrar para reordenar">::</span>' : ""}
            <div class="form-question-content">
                <h3>${esc(question.title)}${question.required ? ' <span class="form-required">Obligatoria</span>' : ""}</h3>
                <p>${question.description ? `${esc(question.description)}` : "<i>Sin descripción</i>"}</p>
                </div>
                <small class="form-question-type">${esc(typeLabel)}</small>
        </article>
    `;
}

function currentAvailabilityMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function availabilityMonthLabel(monthValue) {
    const [year, month] = monthValue.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString("es-ES", {
        month: "long",
        year: "numeric",
    });
}

function availabilityMonthNavigationMarkup(monthValue, from, to) {
    const fromMonth = from ? from.slice(0, 7) : "";
    const toMonth = to ? to.slice(0, 7) : "";
    const invalidRange = Boolean(fromMonth && toMonth && fromMonth > toMonth);
    const previousDisabled = invalidRange || Boolean(fromMonth && monthValue <= fromMonth);
    const nextDisabled = invalidRange || Boolean(toMonth && monthValue >= toMonth);

    return `
        <div class="form-availability-month">
            <button type="button" class="btn form-availability-month-step" data-availability-month-step="-1" aria-label="Mes anterior"${previousDisabled ? " disabled" : ""}>&lt;</button>
            <span class="form-availability-month-label" data-availability-month-label aria-live="polite">${esc(availabilityMonthLabel(monthValue))}</span>
            <button type="button" class="btn form-availability-month-step" data-availability-month-step="1" aria-label="Mes siguiente"${nextDisabled ? " disabled" : ""}>&gt;</button>
        </div>
    `;
}

function availabilityDayLabel(date, preference) {
    const [year, month, day] = date.split("-").map(Number);
    const label = new Date(year, month - 1, day).toLocaleDateString("es-ES", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    });
    return `${label}: ${preference ? `preferencia ${preference}` : "sin preferencia"}`;
}

function availabilityPriorityColor(preference, levels) {
    const minColor = [255, 26, 102];
    const maxColor = [22, 223, 95];
    const progress = levels === 1 ? 1 : (preference - 1) / (levels - 1);
    return `#${minColor.map((start, index) => {
        const channel = Math.round(start + (maxColor[index] - start) * progress);
        return channel.toString(16).padStart(2, "0");
    }).join("")}`;
}

function availabilityCalendarMarkup(monthValue, from, to, preferences = {}, levels = 1) {
    const [year, month] = monthValue.split("-").map(Number);
    const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month, 0).getDate();
    const cells = Array.from({ length: firstWeekday }, () => '<span aria-hidden="true"></span>');

    for (let day = 1; day <= daysInMonth; day += 1) {
        const date = `${monthValue}-${String(day).padStart(2, "0")}`;
        const preference = Number(preferences[date]) || 0;
        const locked = Boolean((from && date < from) || (to && date > to));
        const colorStyle = preference
            ? ` style="--availability-priority-color: ${availabilityPriorityColor(preference, levels)}"`
            : "";
        cells.push(`
            <button type="button" class="form-availability-day${preference ? " is-selected" : ""}" data-availability-day data-date="${date}" data-preference="${preference}"${colorStyle} aria-label="${esc(availabilityDayLabel(date, preference))}" aria-pressed="${preference > 0}"${locked ? " disabled" : ""}>
                <span class="form-availability-day-number">${day}</span>
                <span class="form-availability-day-preference"${preference ? "" : " hidden"}>${preference ? `P${preference}` : ""}</span>
            </button>
        `);
    }

    return `
        <div class="form-availability-weekdays" aria-hidden="true">
            ${["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((weekday) => `<span>${weekday}</span>`).join("")}
        </div>
        <div class="form-availability-days">
            ${cells.join("")}
        </div>
    `;
}

function updateAvailabilityPreference(button, direction) {
    const wrapper = button.closest(".form-availability");
    const preferences = JSON.parse(wrapper.dataset.preferences || "{}");
    const currentPreference = Number(button.dataset.preference) || 0;
    const maxPreference = Number(wrapper.dataset.preferenceLevels);
    const preference = currentPreference === 0
        ? (direction > 0 ? 1 : maxPreference)
        : direction > 0
            ? (currentPreference === maxPreference ? 0 : currentPreference + 1)
            : (currentPreference === 1 ? maxPreference : currentPreference - 1);

    const date = button.dataset.date;
    if (preference === 0) {
        delete preferences[date];
    } else {
        preferences[date] = preference;
    }
    wrapper.dataset.preferences = JSON.stringify(preferences);

    button.dataset.preference = String(preference);
    button.classList.toggle("is-selected", preference > 0);
    button.setAttribute("aria-pressed", String(preference > 0));
    button.setAttribute("aria-label", availabilityDayLabel(date, preference));
    if (preference > 0) {
        button.style.setProperty("--availability-priority-color", availabilityPriorityColor(preference, maxPreference));
    } else {
        button.style.removeProperty("--availability-priority-color");
    }
    const preferenceLabel = button.querySelector(".form-availability-day-preference");
    preferenceLabel.textContent = preference ? `P${preference}` : "";
    preferenceLabel.hidden = preference === 0;
}

function updateAvailabilityMonth(wrapper, direction) {
    const monthValue = wrapper.dataset.month;
    const [year, month] = monthValue.split("-").map(Number);
    const nextDate = new Date(year, month - 1 + direction, 1);
    const nextMonth = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}`;
    const fromMonth = wrapper.dataset.from ? wrapper.dataset.from.slice(0, 7) : "";
    const toMonth = wrapper.dataset.to ? wrapper.dataset.to.slice(0, 7) : "";

    if ((fromMonth && toMonth && fromMonth > toMonth) ||
        (fromMonth && nextMonth < fromMonth) ||
        (toMonth && nextMonth > toMonth)) return;

    wrapper.dataset.month = nextMonth;
    wrapper.querySelector("[data-availability-month-label]").textContent = availabilityMonthLabel(nextMonth);
    wrapper.querySelector('[data-availability-month-step="-1"]').disabled =
        Boolean((fromMonth && nextMonth <= fromMonth) || (fromMonth && toMonth && fromMonth > toMonth));
    wrapper.querySelector('[data-availability-month-step="1"]').disabled =
        Boolean((toMonth && nextMonth >= toMonth) || (fromMonth && toMonth && fromMonth > toMonth));
    const preferences = JSON.parse(wrapper.dataset.preferences || "{}");
    wrapper.querySelector("[data-availability-calendar]").innerHTML = availabilityCalendarMarkup(
        nextMonth,
        wrapper.dataset.from,
        wrapper.dataset.to,
        preferences,
        Number(wrapper.dataset.preferenceLevels)
    );
}

function formAnswerControl(question) {
    const raw_config = question.question || {};
    var config
    try {
        config = JSON.parse(raw_config)
    } catch(err) {
        config = raw_config
    }

    const id = esc(question.id);
    const controlAttrs = `data-answer="${id}"`;
    const requiredMark = question.required ? '<span class="form-required">Obligatoria</span>' : "";
    const placeholderAttr = question.placeholder ? ` placeholder="${esc(question.placeholder)}"` : "";
    let control = "";
    if (question.type === "short_text") {
        control = `<input type="text" ${controlAttrs}${placeholderAttr}${config.maximum == null ? "" : ` maxlength="${esc(config.maximum)}"`} autocomplete="off">`;
    } else if (question.type === "long_text") {
        control = `<textarea ${controlAttrs} rows="4"${placeholderAttr}${config.maximum == null ? "" : ` maxlength="${esc(config.maximum)}"`}></textarea>`;
    } else if (question.type === "number") {
        control = `<input type="number" ${controlAttrs}${placeholderAttr} min="${esc(config.minimum ?? "")}" max="${esc(config.maximum ?? "")}" step="any">`;
    } else if (question.type === "date") {
        control = `<input type="date" ${controlAttrs} min="${esc(config.from ? String(config.from).slice(0, 10) : "")}" max="${esc(config.to ? String(config.to).slice(0, 10) : "")}">`;
    } else if (question.type === "single_choice") {
        control = `
            <div class="form-single-choice-list" role="radiogroup" aria-label="${esc(question.title)}">
                ${(config.options || []).map((option, index) => `
                    <label class="form-single-choice-option">
                        <input type="radio" name="form_single_choice_${id}" ${controlAttrs} value="${esc(option)}"${question.required && index === 0 ? " required" : ""}>
                        <span>${esc(option)}</span>
                    </label>
                `).join("")}
            </div>
        `;
    } else if (question.type === "rating_5" || question.type === "rating_10") {
        const max = question.type === "rating_5" ? 5 : 10;
        control = `
            <div class="form-rating" role="radiogroup" aria-label="${esc(question.title)}">
                ${Array.from({ length: max }, (_, index) => {
                    const value = index + 1;
                    return `
                        <label class="form-rating-option">
                            <input type="radio" name="form_rating_${id}" ${controlAttrs} value="${value}"${question.required && index === 0 ? " required" : ""}>
                            <span>${value}</span>
                        </label>
                    `;
                }).join("")}
            </div>
        `;
    } else if (question.type === "multiple_choice" || question.type === "checkbox") {
        control = `
            <div class="form-choice-list">
                ${(config.options || []).map((option) => `
                    <label class="form-choice"><input type="checkbox" ${controlAttrs} value="${esc(option)}"> ${esc(option)}</label>
                `).join("")}
            </div>
            ${Number.isFinite(config.maximum) ? `<small>Máximo: ${config.maximum}</small>` : ""}
        `;
    } else if (question.type === "availability") {
        const levels = Math.max(1, Math.floor(Number(config.preferenceLevels)) || 1);
        const from = config.from ? String(config.from).slice(0, 10) : "";
        const to = config.to ? String(config.to).slice(0, 10) : "";
        const initialDate = /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(from) ? from : currentAvailabilityMonth();
        let initialMonth = initialDate.slice(0, 7);
        if (!from && to && initialMonth > to.slice(0, 7)) initialMonth = to.slice(0, 7);
        control = `
            <div class="form-availability" data-availability="${id}" data-preference-levels="${levels}" data-from="${esc(from)}" data-to="${esc(to)}" data-month="${initialMonth}" data-preferences="{}">
                ${availabilityMonthNavigationMarkup(initialMonth, from, to)}
                <div class="form-availability-calendar" data-availability-calendar>
                    ${availabilityCalendarMarkup(initialMonth, from, to, {}, levels)}
                </div>
            </div>
        `;
    }

    return `
        <fieldset class="form-answer-question">
            <legend>${esc(question.title)} ${requiredMark}</legend>
            ${question.description ? `<p>${esc(question.description)}</p>` : ""}
            ${control}
        </fieldset>
    `;
}

function getFormIdFromHash() {
    return location.hash.match(/^#form-(?:(?:reply|replies)-)?([A-Za-z0-9_-]+)$/)?.[1] || null;
}

function formResponseLimitReached(form) {
    const respondentStateMatches = formRespondentState.formId === form.id && formRespondentState.username === API.ME;
    const submittedResponses = respondentStateMatches ? formRespondentState.responses : null;
    const responseLimit = Number(form.max_responses);
    return Number.isFinite(responseLimit) && responseLimit > 0 &&
        Array.isArray(submittedResponses) && submittedResponses.length >= responseLimit;
}

function formRespondentStatusMarkup(form) {
    if (!API.isAuthenticated) {
        return '<p class="muted">Inicia sesión para responder a este formulario.</p>';
    }

    const respondentStateMatches = formRespondentState.formId === form.id && formRespondentState.username === API.ME;

    if (formRespondentState.loading && respondentStateMatches) {
        return '<p role="status">Comprobando tus respuestas…</p>';
    }
    if (formRespondentState.error && respondentStateMatches) {
        return `<p class="form-error" role="alert">No se pudo comprobar el estado de respuesta: ${esc(formRespondentState.error.message)}</p><button class="btn" data-retry-form-status>Reintentar</button>`;
    }
    if (formResponseLimitReached(form)) {
        const responseLimit = Number(form.max_responses);
        return `<p class="muted">Ya has alcanzado el máximo de ${responseLimit} ${responseLimit === 1 ? "respuesta permitida" : "respuestas permitidas"}.</p>`;
    }
    if (!form.questions.length) {
        return '<p class="muted">Este formulario todavía no tiene preguntas.</p>';
    }
    return "";
}

function ensureFormRespondentState(form) {
    if (!API.isAuthenticated ||
        (formRespondentState.formId === form.id && formRespondentState.username === API.ME)) return;
    const username = API.ME;
    formRespondentState = { formId: form.id, username, responses: null, loading: true, error: null };
    API.getFormResponsesByUser(form.id, username).then((responses) => {
        if (formRespondentState.formId !== form.id || formRespondentState.username !== username || API.ME !== username) return;
        formRespondentState = { formId: form.id, username, responses, loading: false, error: null };
        if (getFormIdFromHash() === String(form.id)) render();
    }).catch((error) => {
        if (formRespondentState.formId !== form.id || formRespondentState.username !== username || API.ME !== username) return;
        formRespondentState = { formId: form.id, username, responses: null, loading: false, error };
        if (getFormIdFromHash() === String(form.id)) render();
    });
}

function formResponseReviewMarkup(form) {
    if (!formReviewState.visible || formReviewState.formId !== form.id) {
        return '<p class="muted">No hay respuestas disponibles.</p>';
    }
    if (formReviewState.loading) return '<p role="status">Cargando respuestas…</p>';
    if (formReviewState.error) {
        return `<p class="form-error" role="alert">No se pudieron cargar las respuestas: ${esc(formReviewState.error.message)}</p><button class="btn" data-show-responses>Reintentar</button>`;
    }
    if (!formReviewState.responses.length) return '<p class="muted">Aún no hay respuestas.</p>';

    const selected = formReviewState.responses.find((response) => String(response.id) == String(formReviewState.selectedId));

    const detail = selected ? `
        <article class="form-response-detail">
            <h3>Respuesta de ${esc(getUserByName(selected.responder).nick)}</h3>
            <p class="muted">${formatDate(selected.created_at)}</p>
            ${form.questions.map((question) => {
                const response = JSON.parse(selected.response)
                const value = response?.[question.id];
                
                const display = Array.isArray(value)
                    ? value.map((entry) => typeof entry === "object" ? `${entry.date || ""} (preferencia ${entry.preference || ""})` : String(entry)).join(", ")
                    : value && typeof value === "object" ? JSON.stringify(value) : value;
                return `<div class="form-response-answer"><b>${esc(question.title)}</b><p>${esc(display == null || display === "" ? "Sin respuesta" : display)}</p></div>`;
            }).join("")}
            <button class="btn del" data-delete-response="${esc(selected.id)}">Eliminar respuesta</button>
        </article>
    ` : '<p class="muted">Selecciona una respuesta para ver sus detalles.</p>';

    return `
        <div class="form-response-review">
            <div class="form-response-list">
                <h3>Respuestas (${formReviewState.responses.length})</h3>
                ${formReviewState.responses.map((response) => `
                    <button class="form-response-row" data-select-response="${esc(response.id)}" aria-pressed="${String(response.id) === String(formReviewState.selectedId)}">
                        <b>${esc(getUserByName(response.responder).nick)}</b>
                        <small>${formatDay(response.created_at)}</small>
                    </button>
                `).join("")}
            </div>
            <div>${detail}</div>
        </div>
    `;
}

function renderForm(form) {
    if (!form) {
        setAppDOM('<div class="empty"><h2>Formulario no encontrado</h2><button class="btn" data-form-back>Ver formularios</button></div>');
        return;
    }

    const canManage = API.isAuthenticated && API.userCanEditItem(form);
    if (!canManage && API.isAuthenticated) ensureFormRespondentState(form);
    const respondentStatus = canManage ? "" : formRespondentStatusMarkup(form);

    const questionOrder = canManage ? getFormQuestionOrder(form) : form.questions.map((question) => String(question.id));
    const questionsById = new Map(form.questions.map((question) => [String(question.id), question]));
    const orderedQuestions = questionOrder.map((id) => questionsById.get(id)).filter(Boolean);
    const questionOrderChanged = orderedQuestions.some((question, index) =>
        String(question.id) !== String(form.questions[index]?.id)
    );
    const canReorderQuestions = canManage && orderedQuestions.length > 1;
    const questions = orderedQuestions.map((question, index) =>
        formQuestionCard(question, canManage, index, canReorderQuestions)
    ).join("");
    const canOpenReply = !canManage && form.questions.length > 0 && !formResponseLimitReached(form);

    setAppDOM(`
        <section class="form-view">
            <header class="form-header">
                <div>
                    <p class="form-eyebrow">Formulario</p>
                    <h1>${esc(form.title)}</h1>
                    <p>${esc(form.description || "")}</p>
                    <small>Creado por ${esc(getUserByName(form.created_by).nick)} · ${formatDay(form.created_at)} · Máximo ${esc(form.max_responses)} respuesta(s) por persona</small>
                </div>
                <div class="form-actions">
                    ${canOpenReply ? `<button class="btn pri" data-answer-form="${esc(form.id)}">Responder formulario</button>` : ""}
                    <button class="btn" data-form-back>Volver a formularios</button>
                    ${canManage ? `
                        <button class="btn" data-form-responses="${esc(form.id)}">Ver respuestas</button>
                        <button class="btn" data-edit-form="${esc(form.id)}">Editar</button>
                    ` : ""}
                    ${API.isAuthenticated && API.userCanDeleteItem(form) ? `<button class="btn del" data-delete-form="${esc(form.id)}">Eliminar</button>` : ""}
                </div>
            </header>
            ${formActionError ? `<p class="form-error" role="alert">${esc(formActionError)}</p>` : ""}
            ${canManage && editingForm ? `
                <form id="form_edit_form" class="form-editor">
                    <h2>Editar formulario</h2>
                    <label>Título<input name="title" maxlength="160" value="${esc(form.title)}" required></label>
                    <label>Contenido del encabezado (Markdown, opcional)<textarea name="header_content" rows="4">${esc(form.header_content || "")}</textarea></label>
                    <label>Descripción<textarea name="description" rows="3" required>${esc(form.description || "")}</textarea></label>
                    <label>Respuestas permitidas por persona
                        <input name="max_responses" type="number" min="1" step="1" value="${esc(form.max_responses)}" required>
                    </label>
                    <p class="form-error" id="form-edit-error" role="alert"></p>
                    <button class="btn pri" type="submit">Guardar cambios</button>
                </form>
            ` : ""}
            <section class="panel form_panel">
                <div class="form-panel-heading">
                    <h2>Preguntas (${form.questions.length})</h2>
                    <div class="form-question-order-actions">
                        ${canManage ? `
                            ${canReorderQuestions ? `<button class="btn pri" type="button" data-apply-question-order${!questionOrderChanged || formQuestionOrderSaving ? " disabled" : ""}>${formQuestionOrderSaving ? "Aplicando…" : "Aplicar cambios"}</button>` : ""}
                            <button class="btn pri" type="button" data-add-question>+ Añadir pregunta</button>
                        ` : ""}
                    </div>
                </div>
                ${canManage && formQuestionOrderError ? `<p class="form-error" role="alert">${esc(formQuestionOrderError)}</p>` : ""}
                
                <div class="form-question-list">${questions || '<p class="muted">Aún no se han añadido preguntas.</p>'}</div>
            </section>
            ${!canManage && respondentStatus ? `<section class="panel form-response-status">${respondentStatus}</section>` : ""}
        </section>
    `);
}

function ensureFormReviewState(form) {
    if (formReviewState.formId === form.id &&
        (formReviewState.loading || formReviewState.error || formReviewState.visible)) return;

    formReviewState = { formId: form.id, responses: [], loading: true, error: null, visible: true, selectedId: null };
    API.getFormResponses(form.id).then((responses) => {
        if (formReviewState.formId !== form.id) return;
        formReviewState = {
            formId: form.id,
            responses,
            loading: false,
            error: null,
            visible: true,
            selectedId: responses[0]?.id ?? null,
        };
        if (location.hash === `#form-replies-${form.id}`) render();
    }).catch((error) => {
        if (formReviewState.formId !== form.id) return;
        formReviewState = { formId: form.id, responses: [], loading: false, error, visible: true, selectedId: null };
        if (location.hash === `#form-replies-${form.id}`) render();
    });
}

function renderFormReplies(form) {
    if (!form) {
        setAppDOM('<div class="empty"><h2>Formulario no encontrado</h2><button class="btn" data-form-back>Ver formularios</button></div>');
        return;
    }

    if (!API.isAuthenticated || !API.userCanEditItem(form)) {
        setAppDOM('<div class="empty"><h2>No tienes permiso para ver estas respuestas</h2><button class="btn" data-form-overview="' + esc(form.id) + '">Volver al formulario</button></div>');
        return;
    }

    ensureFormReviewState(form);
    setAppDOM(`
        <section class="form-view">
            <header class="form-header">
                <div>
                    <p class="form-eyebrow">Respuestas del formulario</p>
                    <h1>${esc(form.title)}</h1>
                    <p>${esc(form.description || "")}</p>
                </div>
                <div class="form-actions">
                    <button class="btn" data-form-overview="${esc(form.id)}">Volver al formulario</button>
                </div>
            </header>
            <section class="panel form_answers_panel">
                <h2>Gestión de respuestas</h2>
                ${formResponseReviewMarkup(form)}
            </section>
        </section>
    `);
}

function renderFormReply(form) {
    if (!form) {
        setAppDOM('<div class="empty"><h2>Formulario no encontrado</h2><button class="btn" data-form-back>Ver formularios</button></div>');
        return;
    }

    const canManage = API.isAuthenticated && API.userCanEditItem(form);
    if (!canManage && API.isAuthenticated) ensureFormRespondentState(form);
    const respondentStatus = canManage
        ? '<p class="muted">No puedes responder a un formulario que gestionas.</p>'
        : formRespondentStatusMarkup(form);
    const responseForm = respondentStatus ? respondentStatus : `
        <form id="form_response_form" class="form-editor form-response-form">
            ${form.questions.map(formAnswerControl).join("")}
            <p class="form-error" id="form-response-error" role="alert"></p>
            <button class="btn pri" type="submit">Enviar respuesta</button>
        </form>
    `;
    const headerContentPanel = form.header_content?.trim()
        ? `<section class="panel form-header-content md" aria-label="Información del formulario">${MarkdownRenderer.render(form.header_content)}</section>`
        : "";

    setAppDOM(`
        <section class="form-view">
            <header class="form-header">
                <div>
                    <p class="form-eyebrow">Respuesta del formulario</p>
                    <h1>${esc(form.title)}</h1>
                    <p>${esc(form.description || "")}</p>
                </div>
                <div class="form-actions">
                    <button class="btn" data-form-overview="${esc(form.id)}">Volver al formulario</button>
                </div>
            </header>
            ${formActionError ? `<p class="form-error" role="alert">${esc(formActionError)}</p>` : ""}
            ${headerContentPanel}
            ${responseForm}
        </section>
    `);
}

function readQuestionConfig(form) {
    const type = form.elements.type.value;
    const readNumber = (name) => {
        const value = form.elements[name]?.value;
        return value === "" || value == null ? undefined : Number(value);
    };
    if (type === "short_text" || type === "long_text") {
        const maximum = readNumber("maximum");
        return maximum === undefined ? {} : { maximum };
    }
    if (type === "number") {
        const minimum = readNumber("minimum");
        const maximum = readNumber("maximum");
        return { ...(minimum === undefined ? {} : { minimum }), ...(maximum === undefined ? {} : { maximum }) };
    }
    if (type === "single_choice" || type === "multiple_choice" || type === "checkbox") {
        const options = form.elements.options.value.split("\n").map((option) => option.trim()).filter(Boolean);
        const maximum = readNumber("maximum");
        return { options, ...(maximum === undefined ? {} : { maximum }) };
    }
    if (type === "date" || type === "availability") {
        const config = { from: form.elements.from.value, to: form.elements.to.value };
        if (type === "availability") config.preferenceLevels = readNumber("preferenceLevels");
        return config;
    }
    return {};
}

function readFormResponse(form, questions) {
    const response = {};
    for (const question of questions) {
        const controls = Array.from(form.querySelectorAll(`[data-answer="${CSS.escape(String(question.id))}"]`));
        let value;
        if (question.type === "multiple_choice" || question.type === "checkbox") {
            value = controls.filter((control) => control.checked).map((control) => control.value);
        } else if (question.type === "availability") {
            const availability = form.querySelector(`[data-availability="${CSS.escape(String(question.id))}"]`);
            value = Object.entries(JSON.parse(availability.dataset.preferences || "{}"))
                .map(([date, preference]) => ({ date, preference: Number(preference) }))
                .sort((left, right) => left.date.localeCompare(right.date));
        } else if (question.type === "rating_5" || question.type === "rating_10") {
            const selected = controls.find((control) => control.checked);
            if (selected) value = Number(selected.value);
        } else {
            const rawValue = controls[0]?.value ?? "";
            if (rawValue !== "") {
                value = question.type === "number" || question.type === "rating_5" || question.type === "rating_10"
                    ? Number(rawValue)
                    : rawValue;
            }
        }

        const empty = value === undefined || value === null ||
            (typeof value === "string" && !value.trim()) ||
            (Array.isArray(value) && value.length === 0);
        if (question.required && empty) {
            throw new Error(`“${question.title}” es obligatorio.`);
        }
        if (!empty) response[question.id] = value;
    }
    return response;
}

const selectedToggleRadioOptions = new WeakSet();

document.addEventListener("change", (event) => {
    if (event.target.matches(".form-single-choice-list input[type='radio'], .form-rating input[type='radio']")) {
        const group = event.target.closest(".form-single-choice-list, .form-rating");
        group.querySelectorAll("input[type='radio']").forEach((input) => selectedToggleRadioOptions.delete(input));
        selectedToggleRadioOptions.add(event.target);
    }

    if (event.target.id === "form_question_type") {
        $("#form_question_config").innerHTML = formConfigMarkup(event.target.value);
    }
});

document.addEventListener("click", (event) => {
    const option = event.target.closest(".form-single-choice-option, .form-rating-option");
    const input = option?.querySelector("input[type='radio']");
    if (!input || !selectedToggleRadioOptions.has(input)) return;

    event.preventDefault();
    input.checked = false;
    selectedToggleRadioOptions.delete(input);
});

function getManagedFormInView() {
    const formId = location.hash.match(/^#form-([A-Za-z0-9_-]+)$/)?.[1];
    if (!formId) return null;
    const form = API.findForm(formId);
    return form && API.isAuthenticated && API.userCanEditItem(form) ? form : null;
}

function editFormQuestionFromCard(card) {
    const form = API.findForm(getFormIdFromHash());
    const questionId = card.dataset.editFormQuestion;
    if (!form || !API.isAuthenticated || !API.userCanEditItem(form) ||
        !form.questions.some((question) => String(question.id) === questionId)) return;

    editingFormQuestionId = questionId;
    openFormQuestion(form.id);
}

document.addEventListener("keydown", (event) => {
    const card = event.target.closest("[data-edit-form-question]");
    if (!card || (event.key !== "Enter" && event.key !== " ")) return;

    event.preventDefault();
    editFormQuestionFromCard(card);
});

function previewFormQuestionOrder(sourceId, targetCard, insertAfterTarget) {
    const list = targetCard.closest(".form-question-list");
    if (!list || !formQuestionDragPreviewOrder) return;

    const cards = Array.from(list.children).filter((card) => card.matches("[data-form-question-card]"));
    const sourceIndex = formQuestionDragPreviewOrder.indexOf(sourceId);
    const targetIndex = formQuestionDragPreviewOrder.indexOf(targetCard.dataset.formQuestionCard);
    if (sourceIndex < 0 || targetIndex < 0) return;

    let insertIndex = targetIndex + (insertAfterTarget ? 1 : 0);
    if (sourceIndex < insertIndex) insertIndex -= 1;
    if (insertIndex === sourceIndex) return;

    const previousTops = new Map(cards.map((card) => [card, card.getBoundingClientRect().top]));
    for (const card of cards) {
        const animation = formQuestionCardAnimations.get(card);
        if (animation) {
            animation.cancel();
            formQuestionCardAnimations.delete(card);
        }
    }

    const [sourceQuestionId] = formQuestionDragPreviewOrder.splice(sourceIndex, 1);
    formQuestionDragPreviewOrder.splice(insertIndex, 0, sourceQuestionId);
    for (const card of cards) {
        card.style.order = String(formQuestionDragPreviewOrder.indexOf(card.dataset.formQuestionCard));
    }

    const shouldAnimate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const card of cards) {
        const offset = previousTops.get(card) - card.getBoundingClientRect().top;
        if (Math.abs(offset) < 1 || !shouldAnimate) continue;

        const animation = card.animate(
            [{ transform: `translateY(${offset}px)` }, { transform: "translateY(0)" }],
            { duration: 180, easing: "ease-out" }
        );
        formQuestionCardAnimations.set(card, animation);
        animation.onfinish = () => {
            if (formQuestionCardAnimations.get(card) === animation) {
                formQuestionCardAnimations.delete(card);
            }
        };
    }
}

document.addEventListener("dragstart", (event) => {
    const card = event.target.closest("[data-form-question-card]");
    if (!card) return;
    const form = getManagedFormInView();
    if (!event.target.closest("[data-question-drag-handle]") || formQuestionOrderSaving || !form) {
        event.preventDefault();
        return;
    }

    formQuestionDropApplied = false;
    formQuestionDragPreviewOrder = [...getFormQuestionOrder(form)];
    draggedFormQuestionId = card.dataset.formQuestionCard;
    card.classList.add("is-dragging");
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", draggedFormQuestionId);
    event.dataTransfer.setDragImage(transparentFormQuestionDragImage, 0, 0);
});

document.addEventListener("dragover", (event) => {
    if (!draggedFormQuestionId || formQuestionOrderSaving) return;
    const targetCard = event.target.closest("[data-form-question-card]");
    if (!targetCard) return;

    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const bounds = targetCard.getBoundingClientRect();
    const position = event.clientY < bounds.top + bounds.height / 2 ? "before" : "after";
    previewFormQuestionOrder(draggedFormQuestionId, targetCard, position === "after");
});

document.addEventListener("drop", (event) => {
    const targetCard = event.target.closest("[data-form-question-card]");
    const form = getManagedFormInView();
    if (!draggedFormQuestionId || !targetCard || !form || formQuestionOrderSaving) return;
    event.preventDefault();

    const list = targetCard.closest(".form-question-list");
    const questionIds = formQuestionDragPreviewOrder;
    if (!list || !questionIds) return;
    if (!questionIds.includes(draggedFormQuestionId)) return;

    formQuestionOrderDraft = { formId: String(form.id), questionIds: [...questionIds] };
    formQuestionOrderError = "";
    formQuestionDropApplied = true;
    for (const card of list.querySelectorAll("[data-form-question-card]")) {
        card.style.removeProperty("order");
    }
    formQuestionDragPreviewOrder = null;
    draggedFormQuestionId = null;
    render();
});

document.addEventListener("dragend", () => {
    const restoreDraftOrder = Boolean(draggedFormQuestionId) && !formQuestionDropApplied;
    draggedFormQuestionId = null;
    document.querySelectorAll(".form-question-list [data-form-question-card]").forEach((card) => {
        card.style.removeProperty("order");
    });
    formQuestionDragPreviewOrder = null;
    if (restoreDraftOrder) render();
    formQuestionDropApplied = false;
});

// On form creation submit
document.addEventListener("submit", async (event) => {
    if (event.target.id === "forms_form") {
        event.preventDefault();
        const form = event.target;
        $("#form-create-error").textContent = "";
        try {
            const title = form.elements.title.value.trim();
            const header_content = form.elements.header_content.value;
            const description = form.elements.description.value.trim();
            if (!title || !description) throw new Error("El título y la descripción son obligatorios.");
            const formData = {
                title,
                header_content,
                description,
                max_responses: Number(form.elements.max_responses.value),
            };
            if (form.dataset.formId) {
                await API.updateForm(form.dataset.formId, formData);
                formActionError = "";
                formDialog.close();
                render();
            } else {
                const created = await API.createForm(formData);
                formActionError = "";
                location.hash = `form-${created.id}`;
                formDialog.close();
            }

        } catch (error) {
            $("#form-create-error").textContent = `No se pudo guardar el formulario: ${error.message}`;
        }
    } else if (event.target.id === "form_edit_form") {
        event.preventDefault();
        const editor = event.target;
        const form = API.findForm(getFormIdFromHash());
        if (!form) return;
        $("#form-edit-error").textContent = "";
        try {
            const title = editor.elements.title.value.trim();
            const header_content = editor.elements.header_content.value;
            const description = editor.elements.description.value.trim();
            if (!title || !description) throw new Error("El título y la descripción son obligatorios.");
            await API.updateForm(form.id, {
                title,
                header_content,
                description,
                max_responses: Number(editor.elements.max_responses.value),
            });
            editingForm = false;
            formActionError = "";
            render();
        } catch (error) {
            $("#form-edit-error").textContent = `No se pudo guardar el formulario: ${error.message}`;
        }
    } else if (event.target.id === "form_question_editor") {
        event.preventDefault();
        const editor = event.target;
        const form = API.findForm(getFormIdFromHash());
        if (!form) return;

        const editing = form.questions.find((question) => String(question.id) === String(editingFormQuestionId));
        const config = readQuestionConfig(editor);
        if ((config.options && !config.options.length) ||
            (editor.elements.type.value === "availability" && (!config.preferenceLevels || config.preferenceLevels < 1))) {
            $("#form-question-error").textContent = "Completa una configuración válida para esta pregunta.";
            return;
        }
        const question = {
            title: editor.elements.title.value.trim(),
            description: editor.elements.description.value.trim(),
            placeholder: editor.elements.placeholder.value.trim(),
            type: editor.elements.type.value,
            required: editor.elements.required.checked,
            position: editing ? editing.position : form.questions.length,
            question: config,
            options: config.options || [],
        };
        if (!question.title) {
            $("#form-question-error").textContent = "El título de la pregunta es obligatorio.";
            editor.elements.title.focus();
            return;
        }
        $("#form-question-error").textContent = "";
        try {
            if (editing) await API.updateFormQuestion(form.id, editing.id, question);
            else await API.createFormQuestion(form.id, question);
            editingFormQuestionId = null;
            formActionError = "";
            formQuestionDialog.close();
            render();
        } catch (error) {
            $("#form-question-error").textContent = `No se pudo guardar la pregunta: ${error.message}`;
        }
    } else if (event.target.id === "form_response_form") {
        event.preventDefault();
        const responseForm = event.target;
        const currentForm = API.findForm(getFormIdFromHash());
        if (!currentForm) return;
        $("#form-response-error").textContent = "";
        try {
            const response = readFormResponse(responseForm, currentForm.questions);
            const submittedResponse = await API.submitFormResponse(currentForm.id, response);
            const previousResponses = formRespondentState.responses || [];
            formRespondentState = {
                formId: currentForm.id,
                username: API.ME,
                responses: [...previousResponses, submittedResponse],
                loading: false,
                error: null,
            };
            formActionError = "";
            render();
        } catch (error) {
            $("#form-response-error").textContent = `No se pudo enviar la respuesta: ${error.message}`;
        }
    }
});

document.addEventListener("click", async (event) => {
    const questionCard = event.target.closest("[data-edit-form-question]");
    if (questionCard && !event.target.closest("[data-question-drag-handle]")) {
        editFormQuestionFromCard(questionCard);
        return;
    }

    const button = event.target.closest("button");
    if (!button) return;

    if (button.hasAttribute("data-availability-month-step")) {
        updateAvailabilityMonth(button.closest(".form-availability"), Number(button.dataset.availabilityMonthStep));
        return;
    }

    if (button.hasAttribute("data-availability-day")) {
        updateAvailabilityPreference(button, 1);
        return;
    }

    if (button.dataset.openform) {
        editingForm = false;
        editingFormQuestionId = null;
        location.hash = `form-${button.dataset.openform}`;

    } else if (button.dataset.answerForm) {
        location.hash = `form-reply-${button.dataset.answerForm}`;

    } else if (button.dataset.formOverview) {
        location.hash = `form-${button.dataset.formOverview}`;

    } else if (button.dataset.formResponses) {
        location.hash = `form-replies-${button.dataset.formResponses}`;

    } else if (button.hasAttribute("data-form-back")) {
        editingForm = false;
        editingFormQuestionId = null;
        location.hash = "formularios";

    } else if (button.hasAttribute("data-retryforms")) {
        API.loadForms().then(render).catch(() => render());

    } else if (button.hasAttribute("data-retry-form-status")) {
        formRespondentState = { formId: null, username: null, responses: null, loading: false, error: null };
        const form = API.findForm(getFormIdFromHash());
        if (form) {
            ensureFormRespondentState(form);
            render();
        }
    } else if (button.dataset.editForm) {
        const formId = getFormIdFromHash();
        openForms(formId)
        // editingForm = !editingForm;
        // render();

    } else if (button.dataset.moveQuestionUp) {
        const form = API.findForm(getFormIdFromHash());
        if (form) moveFormQuestion(form, button.dataset.moveQuestionUp, -1);

    } else if (button.dataset.moveQuestionDown) {
        const form = API.findForm(getFormIdFromHash());
        if (form) moveFormQuestion(form, button.dataset.moveQuestionDown, 1);

    } else if (button.hasAttribute("data-apply-question-order")) {
        const form = API.findForm(getFormIdFromHash());
        if (form) await applyFormQuestionOrder(form);

    } else if (button.dataset.editQuestion) {
        editingFormQuestionId = button.dataset.editQuestion;
        openFormQuestion(getFormIdFromHash());

    } else if (button.hasAttribute("data-add-question")) {
        editingFormQuestionId = null;
        openFormQuestion(getFormIdFromHash());

    } else if (button.dataset.deleteQuestion) {
        const form = API.findForm(getFormIdFromHash());
        const question = form?.questions.find((entry) => String(entry.id) === button.dataset.deleteQuestion);
        if (form && question && confirm(`¿Eliminar la pregunta “${question.title}”?`)) {
            try {
                await API.deleteFormQuestion(form.id, question.id);
                formActionError = "";
                formQuestionDialog.close();
                render();
            } catch (error) {
                formActionError = `No se pudo eliminar la pregunta: ${error.message}`;
                render();
            }
        }

    } else if (button.hasAttribute("data-show-responses")) {
        const form = API.findForm(getFormIdFromHash());
        if (!form) return;
        formReviewState = { formId: form.id, responses: [], loading: true, error: null, visible: true, selectedId: null };
        render();
        try {
            const responses = await API.getFormResponses(form.id);
            if (formReviewState.formId !== form.id) return;
            formReviewState = { formId: form.id, responses, loading: false, error: null, visible: true, selectedId: responses[0]?.id ?? null };
        } catch (error) {
            formReviewState = { formId: form.id, responses: [], loading: false, error, visible: true, selectedId: null };
        }
        render();
    } else if (button.dataset.selectResponse) {
        formReviewState.selectedId = button.dataset.selectResponse;
        render();
    } else if (button.dataset.deleteResponse) {
        const form = API.findForm(getFormIdFromHash());
        if (!form || !confirm("¿Eliminar esta respuesta? Esta acción no se puede deshacer.")) return;
        try {
            await API.deleteFormResponse(form.id, button.dataset.deleteResponse);
            formReviewState.responses = formReviewState.responses.filter((response) => String(response.id) !== button.dataset.deleteResponse);
            formReviewState.selectedId = formReviewState.responses[0]?.id ?? null;
            formActionError = "";
            render();
        } catch (error) {
            formActionError = `No se pudo eliminar la respuesta: ${error.message}`;
            render();
        }
    } else if (button.dataset.deleteForm) {
        const form = API.findForm(button.dataset.deleteForm);
        if (!form || !confirm(`¿Eliminar el formulario “${form.title}” y sus preguntas? Esta acción no se puede deshacer.`)) return;
        try {
            await API.deleteForm(form.id);
            formActionError = "";
            location.hash = "formularios";
            render();
        } catch (error) {
            formActionError = `No se pudo eliminar el formulario: ${error.message}`;
            render();
        }
    } else if (button.dataset) {
    }
});

document.addEventListener("contextmenu", (event) => {
    const button = event.target.closest("[data-availability-day]");
    if (!button) return;

    event.preventDefault();
    updateAvailabilityPreference(button, -1);
});
