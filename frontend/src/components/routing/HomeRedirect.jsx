import { Navigate } from 'react-router-dom';
import { getHomePath } from '../../lib/roles';
import { useAuthStore } from '../../store/authStore';

export default function HomeRedirect() {
  const user = useAuthStore((state) => state.user);

  return <Navigate to={user ? getHomePath(user.role) : '/login'} replace />;
}
