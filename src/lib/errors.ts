export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    readonly code = "ERROR",
  ) {
    super(message);
  }
}

export const unauthorized = (message = "Unauthorized", code = "UNAUTHORIZED") =>
  new HttpError(401, message, code);
