import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getHomePath } from '../../lib/roles';
import { useAuthStore } from '../../store/authStore';

export default function RoleRoute({ allowedRoles }) {
  const user = useAuthStore((state) => state.user);
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getHomePath(user.role)} replace />;
  }

  return <Outlet />;
}
