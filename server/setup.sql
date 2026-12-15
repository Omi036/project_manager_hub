CREATE TABLE IF NOT EXISTS users (
    username       VARCHAR(50) PRIMARY KEY,
    nick           VARCHAR(100) NOT NULL,
    role           VARCHAR(20) NOT NULL DEFAULT 'member'
                   CHECK (role IN ('member', 'admin')),
    discord_id     VARCHAR(100) UNIQUE,
    avatar_url     VARCHAR(255),
    created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
    token_hash  CHAR(64) PRIMARY KEY,
    username    VARCHAR(50) NOT NULL,
    expires_at  TIMESTAMP NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_sessions_expires_at (expires_at),
    INDEX idx_sessions_username (username),

    CONSTRAINT fk_sessions_user
        FOREIGN KEY (username) REFERENCES users(username)
        ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS projects (
    id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    title          VARCHAR(200) NOT NULL,
    icon           VARCHAR(100) NOT NULL DEFAULT 'tabler:rocket',
    icon_color     CHAR(7) NOT NULL DEFAULT '#2d4ca3'
                   CHECK (icon_color REGEXP '^#[0-9A-Fa-f]{6}$'),
    status         VARCHAR(20) NOT NULL DEFAULT 'Ideado'
                   CHECK (status IN ('Ideado', 'En progreso', 'Finalizado', 'Abortado')),
    description    TEXT NOT NULL,
    tags           TEXT NOT NULL DEFAULT '',
    owner_name     VARCHAR(100) NOT NULL,
    owner_username VARCHAR(50),
    created_by     VARCHAR(50),
    created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    INDEX idx_projects_created_at (created_at DESC),
    INDEX idx_projects_owner_username (owner_username),

    CONSTRAINT fk_projects_owner
        FOREIGN KEY (owner_username) REFERENCES users(username)
        ON DELETE SET NULL,

    CONSTRAINT fk_projects_creator
        FOREIGN KEY (created_by) REFERENCES users(username)
        ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=1000000000000;

CREATE TABLE IF NOT EXISTS project_relation (
    project_id BIGINT UNSIGNED NOT NULL,
    comment    TEXT,
    type       VARCHAR(20) NOT NULL
               CHECK (type IN ('discussion', 'form', 'contract', 'link')),
    related_id TEXT NOT NULL,

    PRIMARY KEY (project_id, type),

    CONSTRAINT fk_project_relation_project
        FOREIGN KEY (project_id) REFERENCES projects(id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS project_collaborators (
    project_id            BIGINT UNSIGNED NOT NULL,
    collaborator_name     VARCHAR(100) NOT NULL,
    collaborator_username VARCHAR(50),

    PRIMARY KEY (project_id, collaborator_name),

    CONSTRAINT fk_collaborators_project
        FOREIGN KEY (project_id) REFERENCES projects(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_collaborators_user
        FOREIGN KEY (collaborator_username) REFERENCES users(username)
        ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS project_funding (
    id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    project_id   BIGINT UNSIGNED NOT NULL,
    contributor  VARCHAR(100) NOT NULL DEFAULT '',
    contribution TEXT NOT NULL,

    PRIMARY KEY (id),

    CONSTRAINT fk_funding_project
        FOREIGN KEY (project_id) REFERENCES projects(id)
        ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=12000000000000;

CREATE TABLE IF NOT EXISTS project_updates (
    id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    project_id      BIGINT UNSIGNED NOT NULL,
    title           VARCHAR(200) NOT NULL,
    description     TEXT NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    INDEX idx_project_updates_project_created (project_id, created_at DESC),

    CONSTRAINT fk_project_updates_project
        FOREIGN KEY (project_id) REFERENCES projects(id)
        ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2000000000000;

CREATE TABLE IF NOT EXISTS discussions (
    id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    title       VARCHAR(200) NOT NULL,
    owner       VARCHAR(50) NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    INDEX idx_discussions_created_at (created_at DESC),

    CONSTRAINT fk_discussions_owner
        FOREIGN KEY (owner) REFERENCES users(username)
        ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=3000000000000;

CREATE TABLE IF NOT EXISTS discussion_messages (
    id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    discussion_id   BIGINT UNSIGNED NOT NULL,
    author          VARCHAR(50) NOT NULL,
    text            TEXT NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    INDEX idx_discussion_messages_discussion_created
        (discussion_id, created_at ASC),

    CONSTRAINT fk_messages_discussion
        FOREIGN KEY (discussion_id) REFERENCES discussions(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_messages_author
        FOREIGN KEY (author) REFERENCES users(username)
        ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=4000000000000;

CREATE TABLE IF NOT EXISTS news (
    id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    title       VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    banner      TEXT NOT NULL,
    created_by  VARCHAR(50) NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    INDEX idx_news_created_at (created_at DESC),

    CONSTRAINT fk_news_creator
        FOREIGN KEY (created_by) REFERENCES users(username)
        ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=5000000000000;

CREATE TABLE IF NOT EXISTS news_comments (
    id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    news_id     BIGINT UNSIGNED NOT NULL,
    author      VARCHAR(50) NOT NULL,
    text        TEXT NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    CONSTRAINT fk_news_comments_news
        FOREIGN KEY (news_id) REFERENCES news(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_news_comments_author
        FOREIGN KEY (author) REFERENCES users(username)
        ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=6000000000000;

CREATE TABLE IF NOT EXISTS forms (
    id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    title           VARCHAR(200) NOT NULL,
    header_content  TEXT NOT NULL,
    description     TEXT NOT NULL,
    max_responses   INT NOT NULL DEFAULT 1,
    created_by      VARCHAR(50) NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    INDEX idx_forms_created_at (created_at DESC),

    CONSTRAINT fk_forms_creator
        FOREIGN KEY (created_by) REFERENCES users(username)
        ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=7000000000000;


-- Question JSON can contain:
-- question.options: string[]      (for single_choice, multiple_choice and checkbox)
-- question.from: Date             (for date and availability)
-- question.to: Date               (for date and availability)
-- question.preferenceLevels: int  (for availability)
-- question.minimum: int           (for number)
-- question.maximum: int           (for short_test, long_text, number and checkbox)
CREATE TABLE IF NOT EXISTS forms_questions (
    id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    form_id     BIGINT UNSIGNED NOT NULL,
    position    INT NOT NULL,
    question    JSON NOT NULL,
    title       VARCHAR(200) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    placeholder VARCHAR(200) NOT NULL DEFAULT '',
    type        VARCHAR(20) NOT NULL
        CHECK (type IN (
            'short_text', 'long_text', 'multiple_choice',
            'single_choice', 'rating_5', 'rating_10',
            'checkbox', 'date', 'availability', 'number'
            )),
        options     JSON,
    required    BOOLEAN NOT NULL DEFAULT FALSE,

    PRIMARY KEY (id),

    CONSTRAINT fk_forms_questions_form
        FOREIGN KEY (form_id) REFERENCES forms(id)
        ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=8000000000000;

CREATE TABLE IF NOT EXISTS forms_responses (
    id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    form_id     BIGINT UNSIGNED NOT NULL,
    responder   VARCHAR(50),
    response    JSON NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    CONSTRAINT fk_forms_responses_form
        FOREIGN KEY (form_id) REFERENCES forms(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_forms_responses_user
        FOREIGN KEY (responder) REFERENCES users(username)
        ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=9000000000000;

CREATE TABLE IF NOT EXISTS contract (
    id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    title       VARCHAR(200) NOT NULL,
    content     TEXT NOT NULL,
    issuer      VARCHAR(50) NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    INDEX idx_contracts_created_at (created_at DESC),

    CONSTRAINT fk_contract_issuer
        FOREIGN KEY (issuer) REFERENCES users(username)
        ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=10000000000000;

CREATE TABLE IF NOT EXISTS contract_signatures (
    id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    contract_id BIGINT UNSIGNED NOT NULL,
    signer      VARCHAR(50) NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE KEY uq_contract_signer (contract_id, signer),

    CONSTRAINT fk_signatures_contract
        FOREIGN KEY (contract_id) REFERENCES contract(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_signatures_signer
        FOREIGN KEY (signer) REFERENCES users(username)
        ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=11000000000000;

CREATE TABLE IF NOT EXISTS profile {
    id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    type        VARCHAR(20) NOT NULL DEFAULT 'user'
                CHECK (type IN ('user', 'organization')),
    username    VARCHAR(50) NOT NULL,
    bio         TEXT NOT NULL DEFAULT '',
    

    PRIMARY KEY (id),
    UNIQUE KEY uq_profile_username (username)
} ENGINE=InnoDB AUTO_INCREMENT=12000000000000;