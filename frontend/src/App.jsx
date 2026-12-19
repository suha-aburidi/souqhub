
import {
  BrowserRouter,
  Routes,
  Route,
} from "react-router-dom";

import HomePage from "./pages/customer/HomePage";
import CataloguePage from "./pages/customer/CataloguePage";
import ProductPage from "./pages/customer/ProductPage";
import CartPage from "./pages/customer/CartPage";
import CheckoutPage from "./pages/customer/CheckoutPage";
import OrdersPage from "./pages/customer/OrdersPage";
import OrderPage from "./pages/customer/OrderPage";
import CustomerNavbar from "./components/customer/CustomerNavbar";
import { CartProvider } from "./components/customer/CartProvider";
import MerchantPage from "./pages/merchant/MerchantPage";
import AdminPage from "./pages/admin/AdminPage";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import { AuthProvider, ProtectedRoute } from "./auth/AuthProvider";

import "./App.css";

const customer = (page) => <ProtectedRoute role="customer">{page}</ProtectedRoute>;

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
      <CartProvider>
      <CustomerNavbar />

      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/products" element={<CataloguePage />} />
        <Route path="/products/:id" element={<ProductPage />} />
        <Route path="/search" element={<CataloguePage search />} />
        <Route path="/cart" element={customer(<CartPage />)} />
        <Route path="/checkout" element={customer(<CheckoutPage />)} />
        <Route path="/orders" element={customer(<OrdersPage />)} />
        <Route path="/orders/:id" element={customer(<OrderPage />)} />
        <Route path="/merchant/*" element={<ProtectedRoute role="merchant"><MerchantPage /></ProtectedRoute>} />
        <Route path="/admin/*" element={<ProtectedRoute role="admin"><AdminPage /></ProtectedRoute>} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route
          path="*"
          element={<h1>404 - Page Not Found</h1>}
        />
      </Routes>
      </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
