import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';

export default function ProtectedRoute() {
  const user = useAuthStore((state) => state.user);
  const authNotice = useAuthStore((state) => state.authNotice);
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location, notice: authNotice || undefined }} />;
  }

  return <Outlet />;
}
