import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { TenantAuthProvider } from "./context/TenantAuthContext.jsx";
import PortalLayout, { PortalProtectedRoute, PortalGuestRoute } from "./components/Layout.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import ForgotPasswordPage from "./pages/ForgotPasswordPage.jsx";
import ChangePasswordPage from "./pages/ChangePasswordPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import BillsPage from "./pages/BillsPage.jsx";
import BillDetailPage from "./pages/BillDetailPage.jsx";
import PaystackPaymentPage from "./pages/PaystackPaymentPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";

function App() {
  return (
    <TenantAuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public routes */}
          <Route
            path="/login"
            element={
              <PortalGuestRoute>
                <LoginPage />
              </PortalGuestRoute>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <PortalGuestRoute>
                <ForgotPasswordPage />
              </PortalGuestRoute>
            }
          />
          <Route
            path="/reset-password"
            element={
              <PortalGuestRoute>
                <ForgotPasswordPage />
              </PortalGuestRoute>
            }
          />

          {/* Protected routes (require login) */}
          <Route
            element={
              <PortalLayout>
                <PortalProtectedRoute />
              </PortalLayout>
            }
          >
            <Route path="/" element={<DashboardPage />} />
            <Route path="/bills" element={<BillsPage />} />
            <Route path="/bills/:billId" element={<BillDetailPage />} />
            <Route path="/bills/:billId/pay" element={<PaystackPaymentPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/change-password" element={<ChangePasswordPage />} />
          </Route>

          {/* Catch-all redirect */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      <ToastContainer
        position="top-right"
        autoClose={4000}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        theme="light"
      />
    </TenantAuthProvider>
  );
}

export default App;
