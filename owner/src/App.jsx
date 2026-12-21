import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { OwnerAuthProvider } from "./context/OwnerAuthContext.jsx";
import OwnerLayout, {
  OwnerGuestRoute,
  OwnerProtectedRoute,
} from "./components/Layout.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import ForgotPasswordPage from "./pages/ForgotPasswordPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import DistributionsPage from "./pages/DistributionsPage.jsx";
import ExpensesPage from "./pages/ExpensesPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import ChangePasswordPage from "./pages/ChangePasswordPage.jsx";

export default function App() {
  return (
    <OwnerAuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <OwnerGuestRoute>
                <LoginPage />
              </OwnerGuestRoute>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <OwnerGuestRoute>
                <ForgotPasswordPage />
              </OwnerGuestRoute>
            }
          />
          <Route
            path="/reset-password"
            element={
              <OwnerGuestRoute>
                <ForgotPasswordPage />
              </OwnerGuestRoute>
            }
          />

          <Route
            element={
              <OwnerLayout>
                <OwnerProtectedRoute />
              </OwnerLayout>
            }
          >
            <Route path="/" element={<DashboardPage />} />
            <Route path="/distributions" element={<DistributionsPage />} />
            <Route path="/expenses" element={<ExpensesPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/change-password" element={<ChangePasswordPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      <ToastContainer
        position="top-right"
        autoClose={4000}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        pauseOnFocusLoss
        draggable
        theme="light"
      />
    </OwnerAuthProvider>
  );
}
