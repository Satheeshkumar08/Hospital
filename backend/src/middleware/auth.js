/**
 * Role-Based Access Control (RBAC) Middleware
 * Simulates Amazon Cognito Authorizer token claims in API Gateway
 */

function authenticateUser(req) {
  // Support either 'x-user-role' header or 'Authorization: Bearer <Role>'
  let role = req.headers['x-user-role'];
  const authHeader = req.headers['authorization'];

  if (!role && authHeader && authHeader.startsWith('Bearer ')) {
    role = authHeader.substring(7).trim();
  }

  // Also support custom demo user ID / username if provided
  const username = req.headers['x-user-name'] || (role ? `${role.toLowerCase()}_user` : null);
  const doctorId = req.headers['x-doctor-id'] || 'D201'; // Default assigned doctor ID for doctor role

  if (!role) {
    return null;
  }

  return {
    role,
    username,
    doctorId,
    cognitoGroup: `Cognito-${role}s`
  };
}

/**
 * Enforces role restriction on backend endpoints
 * Returns error object if unauthorized, otherwise null
 */
function requireRoles(user, allowedRoles) {
  if (!user) {
    return {
      status: 401,
      error: 'Unauthorized: Missing authentication credentials or role header (x-user-role or Authorization Bearer token).'
    };
  }

  if (!allowedRoles.includes(user.role)) {
    return {
      status: 403,
      error: `Forbidden: User with role '${user.role}' lacks permission for this operation. Required: [${allowedRoles.join(', ')}].`
    };
  }

  return null;
}

module.exports = {
  authenticateUser,
  requireRoles
};
