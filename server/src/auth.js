const roles = new Set(["requester", "operator", "reviewer", "administrator"]);

export function actorFromRequest(req) {
  const role = roles.has(req.headers["x-user-role"]) ? req.headers["x-user-role"] : "operator";
  return { id: req.headers["x-user-id"] || "demo-user", role };
}

export function can(role, allowedRoles) {
  return allowedRoles.includes(role);
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const actor = actorFromRequest(req);
    if (!can(actor.role, allowedRoles)) return res.status(403).json({ error: "This role is not allowed to perform the action", role: actor.role });
    req.actor = actor;
    return next();
  };
}

