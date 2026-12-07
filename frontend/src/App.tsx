import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { Spinner } from './components/ui';
import Home from './pages/Home';
import Shop from './pages/Shop';
import ProductPage from './pages/Product';
import Plans from './pages/Plans';
import Subscribe from './pages/Subscribe';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import OrderPlaced from './pages/OrderPlaced';
import { Login, Signup, Forgot } from './pages/Auth';
import AccountLayout, { Orders, Subscriptions, Addresses, Profile } from './pages/account/Account';
import OrderDetail from './pages/account/OrderDetail';
import NotFound from './pages/NotFound';
import About from './pages/About';
import Health from './pages/Health';
import Credits from './pages/Credits';
import Contact from './pages/Contact';

// The store admin is a separate bundle, loaded only by staff.
const AdminApp = lazy(() => import('./pages/admin/AdminApp'));

export default function App() {
  return (
    <Routes>
      <Route path="/admin/*" element={<Suspense fallback={<Spinner className="py-40" />}><AdminApp /></Suspense>} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="about" element={<About />} />
        <Route path="contact" element={<Contact />} />
        <Route path="health" element={<Health />} />
        <Route path="credits" element={<Credits />} />
        <Route path="shop" element={<Shop />} />
        <Route path="shop/:slug" element={<ProductPage />} />
        <Route path="subscriptions" element={<Plans />} />
        <Route path="subscribe/:slug" element={<Subscribe />} />
        <Route path="cart" element={<Cart />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="order-placed/:number" element={<OrderPlaced />} />
        <Route path="login" element={<Login />} />
        <Route path="signup" element={<Signup />} />
        <Route path="forgot-password" element={<Forgot />} />
        <Route path="account" element={<AccountLayout />}>
          <Route index element={<Orders />} />
          <Route path="subscriptions" element={<Subscriptions />} />
          <Route path="addresses" element={<Addresses />} />
          <Route path="profile" element={<Profile />} />
        </Route>
        <Route path="account/orders/:number" element={<OrderDetail />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
