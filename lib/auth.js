/**
 * Simplified auth for local-only usage
 * Returns a default local user for all requests
 */

const LOCAL_USER = {
  userId: 'local-user',
  email: 'local@localhost',
  name: 'Local User',
  image: null,
};

/**
 * Get the current session - always returns local user
 */
export async function getSession() {
  return LOCAL_USER;
}

/**
 * Get session from request - always returns local user
 */
export function getSessionFromRequest(request) {
  return LOCAL_USER;
}

/**
 * Get user by ID - returns local user
 */
export async function getUserById(userId) {
  return {
    _id: 'local-user',
    ...LOCAL_USER,
    createdAt: new Date(),
    lastLoginAt: new Date(),
  };
}

/**
 * Get user by email - returns local user
 */
export async function getUserByEmail(email) {
  return {
    _id: 'local-user',
    ...LOCAL_USER,
    createdAt: new Date(),
    lastLoginAt: new Date(),
  };
}
