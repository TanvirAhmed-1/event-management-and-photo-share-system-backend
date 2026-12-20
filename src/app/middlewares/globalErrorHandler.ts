import { ErrorRequestHandler } from "express";
import { Prisma } from "@prisma/client";
import { ZodError, ZodIssue } from "zod";
import httpStatus from "http-status";
import AppError from "../errors/AppError";

type TSingleIssue = {
  field: string;
  message: string;
};

type TIssues = {
  issues: TSingleIssue[];
};

const zodErrorMessageGenerator = (err: ZodError) => {
  let errorMessage = "";
  const errorDetails: TIssues = {
    issues: [],
  };

  err?.issues.forEach((item: ZodIssue) => {
    const fieldName = String(item.path[item.path.length - 1]);
    const singleMsg = `${fieldName} is ${item.message.toLowerCase()}. `;

    const issueObj: TSingleIssue = {
      field: item.path[item.path.length - 1] as string,
      message: item.message,
    };

    errorMessage += singleMsg;
    errorDetails.issues.push(issueObj);
  });

  return {
    errorMessage: errorMessage.trim(),
    errorDetails,
  };
};

const globalErrorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let statusCode = err?.statusCode || httpStatus.INTERNAL_SERVER_ERROR;
  let message = err?.message || "Something went wrong!";
  let errorDetails: unknown = err;
  let isHandled = err instanceof AppError;

  // Handling Zod validation errors
  if (err instanceof ZodError) {
    const parsedZod = zodErrorMessageGenerator(err);
    statusCode = httpStatus.BAD_REQUEST;
    message = parsedZod.errorMessage;
    errorDetails = parsedZod.errorDetails;
    isHandled = true;
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    isHandled = true;
    if (err.code === "P2002") {
      const target = Array.isArray(err.meta?.target)
        ? err.meta.target.join(", ")
        : String(err.meta?.target || "field");
      statusCode = httpStatus.CONFLICT;
      message = `Duplicate value for ${target}.`;
    } else if (err.code === "P2025") {
      statusCode = httpStatus.NOT_FOUND;
      message = "Requested record was not found.";
    } else if (err.code === "P2003") {
      statusCode = httpStatus.BAD_REQUEST;
      message = "Invalid reference: related record does not exist or is still in use.";
    } else {
      statusCode = httpStatus.BAD_REQUEST;
      message = "Database request could not be completed.";
    }
    errorDetails = { code: err.code };
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    isHandled = true;
    statusCode = httpStatus.BAD_REQUEST;
    message = "Invalid request payload.";
    errorDetails = undefined;
  } else if (
    err?.message === "Unauthorized Access" ||
    err?.message === "Invalid or expired token!" ||
    err?.message === "Incorrect password!" ||
    err?.message === "Current password is incorrect!"
  ) {
    statusCode = httpStatus.UNAUTHORIZED;
    isHandled = true;
  } else if (
    err?.message?.includes("Forbidden") ||
    err?.message?.includes("deactivated")
  ) {
    statusCode = httpStatus.FORBIDDEN;
    isHandled = true;
  } else if (err?.message?.includes("not found")) {
    statusCode = httpStatus.NOT_FOUND;
    isHandled = true;
  } else if (
    err?.message?.includes("already exists") ||
    err?.message?.includes("limit exceeded") ||
    err?.message?.includes("required") ||
    err?.message?.includes("cannot be activated") ||
    err?.message?.includes("inactive")
  ) {
    statusCode = httpStatus.BAD_REQUEST;
    isHandled = true;
  }

  const isProd = process.env.NODE_ENV === "production";
  if (!isHandled && statusCode >= 500) {
    console.error("[GlobalErrorHandler]", err);
    if (isProd) {
      message = "Internal server error. Please try again later.";
    }
  }

  res.status(statusCode).json({
    success: false,
    message,
    errorDetails: !isProd ? errorDetails : undefined,
    stack: !isProd ? err?.stack : undefined,
  });
};

export default globalErrorHandler;
