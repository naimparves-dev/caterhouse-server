import type { ErrorRequestHandler, RequestHandler } from "express";

export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.path}` });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let status: number = err.status ?? err.statusCode ?? 500;
  let message: string = err.message;
  if (err.code === 11000) [status, message] = [409, "This record already exists"];
  if (err.name === "ValidationError" || err.name === "CastError") status = 400;
  if (status >= 500) {
    console.error(err);
    message = "Something went wrong on our side. Please try again.";
  }
  res.status(status).json({ success: false, message });
};
