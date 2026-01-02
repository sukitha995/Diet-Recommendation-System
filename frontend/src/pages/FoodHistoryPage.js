// /frontend/pages/FoodHistoryPage.js
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import './FoodHistoryPage.css';

function FoodHistoryPage() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchHistory = async () => {
      setLoading(true);
      setError('');
      const token = localStorage.getItem('token');
      if (!token) {
        setError('You must be logged in to view history.');
        setLoading(false);
        return;
      }

      try {
        const response = await fetch('http://localhost:5000/api/get_generated_history', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        if (response.ok) {
          const data = await response.json();
          setHistory(data);
        } else {
          const errData = await response.json();
          setError(errData.error || 'Failed to fetch history.');
        }
      } catch (err) {
        setError('Could not connect to the server.');
        console.error('Fetch history error:', err);
      }
      setLoading(false);
    };

    fetchHistory();
  }, []);

  const renderTotals = (targets) => (
    <div className="history-targets">
      <strong>Targets:</strong>
      <span>Cal: {Math.round(targets.calories)}</span>
      <span>P: {Math.round(targets.protein_g)}g</span>
      <span>C: {Math.round(targets.carbs_g)}g</span>
      <span>F: {Math.round(targets.fat_g)}g</span>
    </div>
  );

  const renderWarnings = (warnings) => {
    if (!warnings || warnings.length === 0) return null;
    return (
      <ul className="history-warnings">
        {warnings.map((warn, index) => (
          <li key={index}>{warn}</li>
        ))}
      </ul>
    );
  };
  
  // ✅ NEW: Helper function to render meals
  const renderMeals = (meals) => (
    <div className="history-meals-grid">
      {Object.entries(meals).map(([mealName, mealParts]) => (
        <div key={mealName} className="history-meal-card">
          <h5 className={`meal-title ${mealName}`}>{mealName}</h5>
          <div className="history-meal-items">
            {Object.entries(mealParts).map(([partName, foodItem]) => (
              <p key={partName}>
                <strong>{partName}:</strong> {foodItem.clean_name}
              </p>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  // ✅ NEW: Function to render the full 5-day plan
  const renderFiveDayPlan = (fiveDayPlan) => (
    <div className="history-five-day-plan">
      {fiveDayPlan.map((dayPlan) => (
        <div key={dayPlan.day} className="history-day-card">
          <h4>Day {dayPlan.day}</h4>
          {renderMeals(dayPlan.meals)}
        </div>
      ))}
    </div>
  );

  const clearHistory = async () => {
    if (!window.confirm("Are you sure you want to delete all plan history? This cannot be undone.")) {
      return;
    }
    
    setLoading(true);
    setError('');
    const token = localStorage.getItem('token');
    
    try {
        const response = await fetch('http://localhost:5000/api/clear_generated_history', {
            method: 'DELETE',
            headers: {
            'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.ok) {
            setHistory([]); // Clear history from state
        } else {
            const errData = await response.json();
            setError(errData.error || 'Failed to clear history.');
        }
    } catch (err) {
        setError('Could not connect to the server.');
        console.error('Clear history error:', err);
    }
    setLoading(false);
  }

  return (
    <div className="history-page-container">
      <div className="history-header">
        <h1>Your Plan History</h1>
        <div className="history-header-actions">
            {history.length > 0 && (
                 <button onClick={clearHistory} className="btn-clear-history">
                    Clear All History
                 </button>
            )}
            <Link to="/planner" className="btn-back-to-planner">
                Back to Planner
            </Link>
        </div>
      </div>

      {loading && <div className="loading-message">Loading history...</div>}
      {error && <div className="error-message">{error}</div>}
      
      {!loading && !error && history.length === 0 && (
        <div className="no-history-message">
          <p>You haven't generated any plans yet.</p>
          <p>Go to the <Link to="/planner">Planner</Link> to create your first one!</p>
        </div>
      )}

      <div className="history-list">
        {history.map((plan, index) => (
          <div className="history-card" key={index}>
            <div className="history-card-header">
              <strong>Plan Generated:</strong>
              {/* --- MODIFIED: Force display to IST (Asia/Kolkata) --- */}
              <span>
                {new Date(plan.generated_at).toLocaleString('en-IN', { 
                  timeZone: 'Asia/Kolkata',
                  year: 'numeric',
                  month: 'numeric',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: 'numeric',
                  second: 'numeric',
                  hour12: true
                })}
              </span>
            </div>
            <div className="history-card-body">
              {plan.targets && renderTotals(plan.targets)}
              {plan.warnings && renderWarnings(plan.warnings)}
              
              {/* ✅ MODIFIED: This line now renders the full plan */}
              {plan.five_day_plan && renderFiveDayPlan(plan.five_day_plan)}
              
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default FoodHistoryPage;