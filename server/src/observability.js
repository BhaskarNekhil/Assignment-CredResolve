import { randomUUID } from "node:crypto";

export function requestTelemetry(req, res, next) {
  const requestId = randomUUID();
  const startedAt = performance.now();
  res.setHeader("x-request-id", requestId);
  res.on("finish", () => {
    console.log(JSON.stringify({ type: "request", requestId, method: req.method, path: req.path, status: res.statusCode, durationMs: Math.round(performance.now() - startedAt) }));
  });
  return next();
}

export function toolTelemetry(name, startedAt, success, error = null) {
  console.log(JSON.stringify({ type: "tool", name, success, durationMs: Math.round(performance.now() - startedAt), error: error?.message || null }));
}

