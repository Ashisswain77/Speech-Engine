// Do not reflect request bodies, provider details, SQL errors or stack traces.
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const status = [400, 413, 415].includes(err.status) ? err.status : 500;
  const messages = {
    400: 'Invalid request.',
    413: 'Request body too large.',
    415: 'Unsupported content encoding.',
    500: 'Internal server error',
  };
  res.status(status).json({ success: false, message: messages[status] });
}

export default errorHandler;
