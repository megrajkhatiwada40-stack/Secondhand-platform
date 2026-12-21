import { Navigate, Outlet } from 'react-router-dom';
import { getHomePath } from '../../lib/roles';
import { useAuthStore } from '../../store/authStore';

export default function PublicOnlyRoute() {
  const user = useAuthStore((state) => state.user);

  if (user) {
    return <Navigate to={getHomePath(user.role)} replace />;
  }

  return <Outlet />;
}
