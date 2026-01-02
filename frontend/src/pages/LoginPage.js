import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ThemeToggle from './ThemeToggle'; // ✅ Make sure this component exists
import './LoginPage.css';

function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      const response = await fetch('http://127.0.0.1:5000/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      if (!response.ok) {
        let errorData;
        try {
          errorData = await response.json();
        } catch {
          throw new Error('Invalid credentials');
        }
        throw new Error(errorData.message || errorData.error || 'Invalid credentials');
      }

      const data = await response.json();

      // ✅ Store all essential details for other pages
      localStorage.setItem('token', data.access_token);
      localStorage.setItem('username', data.username || username);
      localStorage.setItem('fullName', data.fullName || data.username || username);
      localStorage.setItem('gender-theme', 'other-theme'); // default theme
      localStorage.setItem('user-goal', 'Stay healthy'); // default goal text

      // ✅ Optionally fetch profile to decide where to go next
      const profileRes = await fetch('http://127.0.0.1:5000/api/profile', {
        headers: { Authorization: `Bearer ${data.access_token}` },
      });

      if (profileRes.ok) {
        navigate('/planner'); // profile exists
      } else {
        navigate('/setup'); // profile missing → setup page
      }
    } catch (err) {
      setError(err.message || 'Login failed. Please try again.');
    }
  };

  return (
    <div className="auth-container">
      {/* 🏠 Home button */}
      <Link to="/" className="home-button" title="Go Home" aria-label="Go to Homepage"></Link>

      {/* 🌙 Theme toggle button */}
      <ThemeToggle />

      <form onSubmit={handleSubmit} className="auth-form">
        <h2>Login</h2>

        {error && <p className="auth-error">{error}</p>}

        <div className="form-group">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            type="text"
            placeholder="Enter your username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button type="submit">Login</button>

        <p className="auth-switch">
          Don’t have an account? <Link to="/signup">Sign Up</Link>
        </p>
      </form>
    </div>
  );
}

export default LoginPage;
