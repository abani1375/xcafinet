export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export function badRequest(message: string, code = 'BAD_REQUEST') {
  return new AppError(400, code, message)
}

export function unauthorized(message = 'برای ادامه وارد حساب کاربری شوید.', code = 'UNAUTHORIZED') {
  return new AppError(401, code, message)
}

export function forbidden(message = 'اجازهٔ انجام این عملیات را ندارید.') {
  return new AppError(403, 'FORBIDDEN', message)
}

export function notFound(message = 'مورد درخواستی پیدا نشد.') {
  return new AppError(404, 'NOT_FOUND', message)
}

export function serviceUnavailable(message: string, code = 'SERVICE_UNAVAILABLE') {
  return new AppError(503, code, message)
}
