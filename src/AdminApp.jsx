import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminPage } from './pages/AdminPage';
import { LoginPage } from './pages/LoginPage';

// The whole app of the separate admin deployment (WAXTREE_TARGET=admin): the
// back office and the sign-in it needs, nothing from the public site.
const AdminApp = () => (
  <Routes>
    <Route path="/admin" element={<AdminPage />} />
    <Route path="/login" element={<LoginPage admin />} />
    <Route path="*" element={<Navigate to="/admin" replace />} />
  </Routes>
);

export default AdminApp;
