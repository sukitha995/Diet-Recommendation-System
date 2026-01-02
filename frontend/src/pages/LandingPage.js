import React from 'react';
import { Link } from 'react-router-dom';
import './LandingPage.css';

// Note: App.css is already imported in your App.js, so these styles will apply.

function LandingPage() {
  return (
    // This .landing-page class wrapper is key to overriding the .App container's default width
    <div className="landing-page"> 
      
      <nav className="landing-nav">
        {/* This Link takes the user back to the landing page (home) */}
        <Link to="/" className="nav-logo">
          DietPlanner
        </Link>
        
        {/* These are your top-right login/signup buttons, now styled */}
        <div className="nav-links">
          <Link to="/login" className="nav-button">
            {/* User Icon */}
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
            Login
          </Link>
          <Link to="/signup" className="nav-button primary">
            {/* User Plus Icon */}
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="8.5" cy="7" r="4"></circle>
              <line x1="20" y1="8" x2="20" y2="14"></line>
              <line x1="17" y1="11" x2="23" y2="11"></line>
            </svg>
            Sign Up
          </Link>
        </div>
      </nav>

      <main>
        {/* This is the first section the user sees */}
        <section className="hero-section">
          
          {/* This content will sit on top (z-index: 2) */}
          <div className="hero-content">
            <h1 className="website-name">Welcome to Diet Planner</h1>
            <p className="caption">Your intelligent guide to healthy eating.</p>
            <p className="info">
              Stop wondering what to eat. We analyze your goals, preferences,
              and schedule to build the perfect meal plan for you.
            </p>
          </div>

          

        </section>

        {/* This is the "About Us" section that appears when scrolling down */}
        <section className="content-section" id="about-us">
          <h2>About Us</h2>
          <p>
            We believe that healthy eating should be simple, not stressful.
            Our mission is to take the guesswork out of meal planning so you
            can focus on living a healthy, happy life. Our tool provides
            personalized meal plans, automated grocery lists, and more.
          </p>
        </section>
      </main>
      
    </div>
  );
}

export default LandingPage;

