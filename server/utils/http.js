/**
 * Codes HTTP communs
 * Autres codes à ajouter au besoin
 */
const HTTP_STATUS = {
    SUCCESS: 200,
    CREATED: 201,
    NO_CONTENT: 204,
    REDIRECT: 302,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    SERVER_ERROR: 500,
    INSUFFICIENT_STORAGE: 507,
};

module.exports = {
    HTTP_STATUS,
};
