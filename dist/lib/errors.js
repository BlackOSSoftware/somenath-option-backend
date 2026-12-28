export class HttpError extends Error {
    statusCode;
    code;
    constructor(statusCode, message, code = "ERROR") {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
    }
}
export const unauthorized = (message = "Unauthorized", code = "UNAUTHORIZED") => new HttpError(401, message, code);
//# sourceMappingURL=errors.js.map