export const ROLES = Object.freeze({
  USER: 'USER',
  SALESPERSON: 'SALESPERSON',
  ADMIN: 'ADMIN',
});

export const ROLE_LABELS = Object.freeze({
  USER: 'Customer',
  SALESPERSON: 'Seller',
  ADMIN: 'Administrator',
});

export const ROLE_HOME = Object.freeze({
  USER: '/account',
  SALESPERSON: '/seller',
  ADMIN: '/admin',
});

export function getHomePath(role) {
  return ROLE_HOME[role] || '/login';
}

export function canAccessPath(pathname, role) {
  if (!role) return false;
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return role === 'ADMIN';
  if (pathname === '/seller' || pathname.startsWith('/seller/')) return role === 'SALESPERSON';
  return true;
}
