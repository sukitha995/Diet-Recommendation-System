import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './UserDashboardSidebar.css';

function UserDashboardSidebar({
  isOpen,
  onClose,
  username: propUsername,
  fullName: propFullName,
  genderTheme: propTheme,
  goal
}) {
  const navigate = useNavigate();
  const [username, setUsername] = useState(propUsername || '');
  const [fullName, setFullName] = useState(propFullName || '');
  const [lastLogin, setLastLogin] = useState('Loading...');
  const [genderTheme, setGenderTheme] = useState(
    propTheme || localStorage.getItem('gender-theme') || 'other-theme'
  );
  const [themeName, setThemeName] = useState('Other Theme');

  // ✅ Load stored username and full name
  useEffect(() => {
    const storedUsername = localStorage.getItem('username');
    const storedFullName = localStorage.getItem('fullName');
    if (!propUsername && storedUsername) setUsername(storedUsername);
    if (!propFullName && storedFullName) setFullName(storedFullName);
  }, [propUsername, propFullName]);

  // ✅ Listen for theme updates across app
  useEffect(() => {
    const updateTheme = () => {
      const newTheme = localStorage.getItem('gender-theme') || 'other-theme';
      setGenderTheme(newTheme);
    };

    // Custom app event listener
    window.addEventListener('themeChange', updateTheme);

    // Also run once immediately when sidebar opens
    if (isOpen) updateTheme();

    return () => window.removeEventListener('themeChange', updateTheme);
  }, [isOpen]);

  // ✅ Apply and validate theme safely
  useEffect(() => {
    const validThemes = ['male-theme', 'female-theme', 'other-theme'];
    const safeTheme = validThemes.includes(genderTheme)
      ? genderTheme
      : 'other-theme';

    document.body.classList.remove('male-theme', 'female-theme', 'other-theme');
    document.body.classList.add(safeTheme);

    if (safeTheme === 'male-theme') setThemeName('Male Theme');
    else if (safeTheme === 'female-theme') setThemeName('Female Theme');
    else setThemeName('Other Theme');
  }, [genderTheme]);

  // ✅ Fetch last login (IST formatted)
  useEffect(() => {
    const fetchLoginHistory = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        setLastLogin('N/A (not logged in)');
        return;
      }

      try {
        const res = await fetch('http://127.0.0.1:5000/api/get_login_history', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();

        if (res.ok && data.length > 0) {
          const latest = data[0].timestamp;
          const formatted = new Date(latest).toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });
          setLastLogin(formatted);
        } else {
          setLastLogin('No login history');
        }
      } catch (err) {
        console.error('Error loading login history:', err);
        setLastLogin('Error loading');
      }
    };

    if (isOpen) fetchLoginHistory();
  }, [isOpen]);

  // ✅ Logout safely
  const handleLogout = () => {
    try {
      localStorage.clear();
      document.body.classList.remove('male-theme', 'female-theme', 'other-theme');
      onClose();
      navigate('/login', { replace: true });
    } catch (err) {
      console.error('Error during logout:', err);
    }
  };

  // ✅ Navigate to history
  const handleHistoryClick = () => {
    onClose();
    navigate('/history');
  };

  return (
    <>
      {isOpen && <div className="sidebar-overlay" onClick={onClose}></div>}

      <div className={`sidebar-container ${isOpen ? 'open' : ''} ${genderTheme}`}>
        <button className="sidebar-close-btn" onClick={onClose} title="Close Menu">
          &times;
        </button>

        <div className="sidebar-header">
          <h3>Welcome back,</h3>
          <h2>{fullName || username || 'User'}</h2>
          <p className="last-login">
            Last login: <span>{lastLogin}</span>
          </p>
        </div>

        <div className="sidebar-info">
          <div className="info-item">
            <span>Your Goal</span>
            <p>{goal || 'Stay healthy'}</p>
          </div>

          <div className="info-item">
            <span>Active Theme</span>
            <p className="theme-name">{themeName}</p>
          </div>
        </div>

        <div className="sidebar-controls">
          <button className="sidebar-history-button" onClick={handleHistoryClick}>
            View Food History
          </button>
          <button className="sidebar-logout-button" onClick={handleLogout}>
            Logout
          </button>
        </div>

        <div className="sidebar-footer">
          <p>&copy; 2025 Diet Planner</p>
        </div>
      </div>
    </>
  );
}

export default UserDashboardSidebar;
