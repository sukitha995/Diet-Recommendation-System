import { useEffect, useState } from 'react';
import { Routes, Route, useLocation, useNavigate, Navigate } from 'react-router-dom';

// Import all your page components
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignUpPage';
import PlannerPage from './pages/PlannerPage';
import LandingPage from './pages/LandingPage';
import PersonalInfoSetupPage from './pages/PersonalInfoSetupPage';
import UserDashboardSidebar from './pages/UserDashboardSidebar';
import FoodHistoryPage from './pages/FoodHistoryPage';

// Import global styles
import './App.css';

// Public paths (no authentication required)
const publicPaths = ['/', '/login', '/signup', '/about'];

function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // ✅ Manage background themes (Aurora for Auth pages, Gender Themes for others)
  useEffect(() => {
    const { pathname } = location;
    const isAuthPage = pathname === '/login' || pathname === '/signup';

    // Clear all existing classes first
    document.body.classList.remove(
      'animated-bg',
      'male-theme',
      'female-theme',
      'other-theme',
      'aurora-bg'
    );

    if (isAuthPage) {
      // ✅ Apply Aurora Gradient Background for Login & Signup
      document.body.classList.add('aurora-bg');
    } else {
      // ✅ Apply user’s gender theme for main app pages
      const savedGenderTheme = localStorage.getItem('gender-theme') || 'other-theme';
      document.body.classList.add(savedGenderTheme);
    }

    // ✅ Apply Light/Dark Mode from localStorage
    const savedMode = localStorage.getItem('theme-mode') || 'light';
    document.documentElement.setAttribute('data-theme', savedMode);
  }, [location]);

  // ✅ Redirect users if not logged in (Route Protection)
  useEffect(() => {
    const rawPath = location.pathname || '/';
    const pathname = rawPath.replace(/\/+$/, '') || '/'; // Normalize URL
    const isPublic = publicPaths.includes(pathname);

    if (!isPublic) {
      const token = localStorage.getItem('token');
      const allowSetup = localStorage.getItem('allowSetup') === '1';

      // Allow PersonalInfoSetupPage only after signup
      if (pathname === '/PersonalInfoSetupPage') {
        if (!token && !allowSetup) {
          navigate('/login', { replace: true });
        }
        return;
      }

      // Redirect to login if accessing private routes without token
      if (!token) {
        navigate('/login', { replace: true });
      }
    }
  }, [location, navigate]);

  // ✅ Sidebar user data
  const username = localStorage.getItem('username') || 'Guest User';
  const genderTheme = localStorage.getItem('gender-theme') || 'Not set';
  const goal = localStorage.getItem('user-goal') || 'Stay healthy';

  return (
    <>
      {/* ✅ Global Sidebar */}
      <UserDashboardSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        username={username}
        genderTheme={genderTheme}
        goal={goal}
      />

      {/* ✅ Main App Routes */}
      <main className="app-content-wrapper">
        <Routes>
          {/* --- Public Routes --- */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />

          {/* --- Protected Routes --- */}
          <Route path="/PersonalInfoSetupPage" element={<PersonalInfoSetupPage />} />
          <Route path="/planner" element={<PlannerPage />} />
          <Route path="/history" element={<FoodHistoryPage />} />

          {/* --- Fallback --- */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}

export default App;
