import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { RentablesProvider, useRentables } from './context/RentablesContext';
import { AuthProvider } from './context/AuthContext';
import { LocationProvider } from './context/LocationContext';
import { CartProvider } from './context/CartContext';
import Navbar from './components/Navbar';
import Drawers from './components/Drawers';
import Footer from './components/Footer';
import PostLoginSplash from './components/PostLoginSplash';
import LocationPickerModal from './components/LocationPickerModal';
import { ProtectedRoute, AdminRoute, PublicOnlyRoute } from './components/RouteGuards';

import LoginPage from './pages/LoginPage';
import AuthCallbackPage from './pages/AuthCallbackPage';
import HomePage from './pages/HomePage';
import BrowsePage from './pages/BrowsePage';
import ProductDetailPage from './pages/ProductDetailPage';
import StorefrontPage from './pages/StorefrontPage';
import MerchantDashboardPage from './pages/MerchantDashboardPage';
import OwnerHubPage from './pages/OwnerHubPage';
import ListProductPage from './pages/ListProductPage';
import AdminApprovalsPage from './pages/AdminApprovalsPage';
import AdminEmailActionPage from './pages/AdminEmailActionPage';
import AdminPipelinePage from './pages/AdminPipelinePage';
import KycPage from './pages/KycPage';
import InspectionPage from './pages/InspectionPage';
import RenterPage from './pages/RenterPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import OrderConfirmationPage from './pages/OrderConfirmationPage';
import CustomerServicePage from './pages/CustomerServicePage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function ReplayQueryWatcher() {
  const { search } = useLocation();
  const { triggerLoginIntro } = useRentables();

  useEffect(() => {
    const params = new URLSearchParams(search);
    if (params.get('replayIntro') === 'true') {
      triggerLoginIntro(true);
    }
  }, [search, triggerLoginIntro]);

  return null;
}

function AppContent() {
  const { pathname } = useLocation();
  const isAuthScreen = pathname === '/login' || pathname === '/auth/callback';

  return (
    <div
      className={
        isAuthScreen
          ? 'min-h-screen bg-[#F8FAFC] text-[#134252] antialiased selection:bg-[#28B49E] selection:text-white'
          : 'min-h-screen flex flex-col bg-[#F3F4F6] text-[#1E2A2F] antialiased pb-20 md:pb-0 selection:bg-[#F2B134] selection:text-[#134454]'
      }
    >
      {!isAuthScreen && <Navbar />}
      <Routes>
        {/* Public Auth Routes */}
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <LoginPage />
            </PublicOnlyRoute>
          }
        />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/admin/email-action" element={<AdminEmailActionPage />} />
        <Route path="/customer-service" element={<CustomerServicePage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />

        {/* Public Storefront & Catalog Routes (visible to everyone without login) */}
        <Route path="/" element={<HomePage />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/browse" element={<BrowsePage />} />
        <Route path="/map" element={<BrowsePage />} />
        <Route path="/product" element={<ProductDetailPage />} />
        <Route path="/product-detail" element={<ProductDetailPage />} />
        <Route path="/item/:id" element={<ProductDetailPage />} />
        <Route path="/store/:slug" element={<StorefrontPage />} />
        <Route
          path="/list-product"
          element={
            <ProtectedRoute>
              <ListProductPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/merchant"
          element={
            <ProtectedRoute>
              <MerchantDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/owner"
          element={
            <ProtectedRoute>
              <OwnerHubPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/list"
          element={
            <ProtectedRoute>
              <OwnerHubPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/approvals"
          element={
            <AdminRoute>
              <AdminApprovalsPage />
            </AdminRoute>
          }
        />
        <Route
          path="/admin/listings"
          element={
            <AdminRoute>
              <AdminPipelinePage />
            </AdminRoute>
          }
        />
        <Route
          path="/admin/listings/:id"
          element={
            <AdminRoute>
              <AdminPipelinePage />
            </AdminRoute>
          }
        />
        <Route
          path="/kyc"
          element={
            <ProtectedRoute>
              <KycPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/onboarding"
          element={
            <ProtectedRoute>
              <KycPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/inspection"
          element={
            <ProtectedRoute>
              <InspectionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/quality-inspection"
          element={
            <ProtectedRoute>
              <InspectionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/renter"
          element={
            <ProtectedRoute>
              <RenterPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout"
          element={
            <ProtectedRoute>
              <CheckoutPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/order-confirmation/:orderId"
          element={
            <ProtectedRoute>
              <OrderConfirmationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/rentals"
          element={
            <ProtectedRoute>
              <RenterPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<HomePage />} />
      </Routes>
      {!isAuthScreen && <Footer />}
      {!isAuthScreen && <Drawers />}
      {!isAuthScreen && <LocationPickerModal />}
    </div>
  );
}

function AppShell() {
  const { splashActive, onSplashRevealStart, onSplashComplete } = useRentables();

  return (
    <>
      <PostLoginSplash
        active={splashActive}
        onRevealStart={onSplashRevealStart}
        onComplete={onSplashComplete}
      />
      <BrowserRouter>
        <ScrollToTop />
        <ReplayQueryWatcher />
        <AppContent />
      </BrowserRouter>
    </>
  );
}

export default function App() {
  return (
    <RentablesProvider>
      <AuthProvider>
        <LocationProvider>
          <CartProvider>
            <AppShell />
          </CartProvider>
        </LocationProvider>
      </AuthProvider>
    </RentablesProvider>
  );
}
