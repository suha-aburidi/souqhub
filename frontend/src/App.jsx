
import { useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
} from "react-router-dom";

import CustomerPage from "./pages/customer/CustomerPage";
import MerchantPage from "./pages/merchant/MerchantPage";
import AdminPage from "./pages/admin/AdminPage";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import { AccountControl, AuthProvider, ProtectedRoute } from "./auth/AuthProvider";

import "./App.css";

function Home() {
  const [message, setMessage] = useState("Connecting to backend...");

  useEffect(() => {
    fetch("http://localhost:5000/api/health")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend request failed");
        }

        return response.json();
      })
      .then((data) => {
        setMessage(`${data.service} - ${data.status}`);
      })
      .catch(() => {
        setMessage("Backend disconnected");
      });
  }, []);

  return (
    <div className="app">
      <h1>Welcome to SouqHub</h1>
      <h2>Multi-Tenant eCommerce Marketplace</h2>

      <p>Backend Connection:</p>
      <strong>{message}</strong>

      <p>
        SouqHub connects customers and independent merchants
        through one centralized marketplace.
      </p>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
      <nav
        style={{
          display: "flex",
          gap: "20px",
          padding: "20px",
          flexWrap: "wrap",
        }}
      >
        <Link to="/">Home</Link>
        <Link to="/products">Products</Link>
        <Link to="/merchant">Merchant</Link>
        <Link to="/admin">Admin</Link>
        <AccountControl />
      </nav>

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/products" element={<CustomerPage />} />
        <Route path="/merchant/*" element={<ProtectedRoute role="merchant"><MerchantPage /></ProtectedRoute>} />
        <Route path="/admin/*" element={<ProtectedRoute role="admin"><AdminPage /></ProtectedRoute>} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route
          path="*"
          element={<h1>404 - Page Not Found</h1>}
        />
      </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
