import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './PlannerPage.css';
import UserDashboardSidebar from './UserDashboardSidebar';
import './UserDashboardSidebar.css';

const CATEGORY_OPTIONS = ["meat", "Dairy", "Nuts_Seeds", "Grains", "Fruit", "Vegetable", "Other"];
const ALL_CATEGORIES_KEY = "All of the above";
const DISEASE_OPTIONS = ["None", "Hypertension", "Diabetes", "High Cholesterol"];
const NONE_DISEASE_KEY = "None";

const getInitialFormData = () => {
  const defaults = {
    Age: '35',
    Gender: 'Male',
    Height_cm: '170',
    Weight_kg: '75',
    Activity_Level: 'Lightly Active',
    Dietary_Habits: 'Regular',
    Disliked_Foods: '',
  };

  try {
    const storedProfile = localStorage.getItem('userProfile');
    if (storedProfile) {
      const profile = JSON.parse(storedProfile);
      return {
        ...defaults,
        Age: profile.age || defaults.Age,
        Gender: profile.gender || defaults.Gender,
        Height_cm: profile.height || defaults.Height_cm,
        Weight_kg: profile.weight || defaults.Weight_kg,
      };
    }
  } catch (e) {
    console.error("Failed to parse userProfile from localStorage", e);
  }

  return defaults;
};

function PlannerPage() {
  const [formData, setFormData] = useState(getInitialFormData);
  const [selectedDiseases, setSelectedDiseases] = useState({ [NONE_DISEASE_KEY]: true });
  const [selectedCategories, setSelectedCategories] = useState({ [ALL_CATEGORIES_KEY]: true });
  const [planData, setPlanData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [swapError, setSwapError] = useState(null);
  const [swappingState, setSwappingState] = useState({});
  const [formErrors, setFormErrors] = useState({});
  const [userProfile, setUserProfile] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const [sidebarProps, setSidebarProps] = useState({
    username: localStorage.getItem('username') || '',
    fullName: localStorage.getItem('fullName') || '',
    genderTheme: localStorage.getItem('gender-theme') || 'other-theme',
    goal: localStorage.getItem('user-goal') || 'Stay healthy'
  });

  // ✅ Check login token and apply theme
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) navigate('/login');

    const themeMap = { Male: 'male-theme', Female: 'female-theme', Other: 'other-theme' };
    const initialTheme = themeMap[formData.Gender] || 'other-theme';
    document.body.classList.remove('male-theme', 'female-theme', 'other-theme');
    document.body.classList.add(initialTheme);
    localStorage.setItem('gender-theme', initialTheme);

    const username = localStorage.getItem('username') || '';
    const fullName = localStorage.getItem('fullName') || username || 'User';
    const goal = localStorage.getItem('user-goal') || 'Stay healthy';
    setSidebarProps({ username, fullName, genderTheme: initialTheme, goal });
  }, [navigate, formData.Gender]);

  // ✅ Load stored user profile
  useEffect(() => {
    const savedProfile = localStorage.getItem('userProfile');
    if (savedProfile) setUserProfile(JSON.parse(savedProfile));
  }, []);

  // ✅ Handle gender/theme change live
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });

    if (name === 'Gender') {
      const themeMap = { Male: 'male-theme', Female: 'female-theme', Other: 'other-theme' };
      const newTheme = themeMap[value] || 'other-theme';

      document.body.classList.remove('male-theme', 'female-theme', 'other-theme');
      document.body.classList.add(newTheme);
      localStorage.setItem('gender-theme', newTheme);

      setSidebarProps(prev => ({ ...prev, genderTheme: newTheme }));
    }

    const errorKeyMap = { Age: 'age', Height_cm: 'height_cm', Weight_kg: 'weight_kg' };
    const errorKey = errorKeyMap[name];
    if (errorKey && formErrors[errorKey]) setFormErrors(prev => ({ ...prev, [errorKey]: null }));
  };

  const handleDiseaseChange = (e) => {
    const { name, checked } = e.target;
    setSelectedDiseases(prev => {
      const newState = { ...prev };
      if (name === NONE_DISEASE_KEY) return { [NONE_DISEASE_KEY]: checked };
      if (checked) {
        newState[name] = true;
        delete newState[NONE_DISEASE_KEY];
      } else delete newState[name];
      const anyIndividual = DISEASE_OPTIONS.some(d => d !== NONE_DISEASE_KEY && newState[d]);
      if (!anyIndividual) newState[NONE_DISEASE_KEY] = true;
      return newState;
    });
  };

  const handleCategoryChange = (e) => {
    const { name, checked } = e.target;
    setSelectedCategories(prev => {
      const newState = { ...prev };
      if (name === ALL_CATEGORIES_KEY) return checked ? { [ALL_CATEGORIES_KEY]: true } : {};
      if (checked) {
        newState[name] = true;
        delete newState[ALL_CATEGORIES_KEY];
      } else delete newState[name];
      const anySelected = CATEGORY_OPTIONS.some(cat => newState[cat]);
      if (!anySelected) newState[ALL_CATEGORIES_KEY] = true;
      return newState;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    const age = Number(formData.Age);
    const height = Number(formData.Height_cm);
    const weight = Number(formData.Weight_kg);

    if (isNaN(age) || age < 3 || age > 120) errors.age = 'Age must be between 3 and 120.';
    if (isNaN(height) || height < 50 || height > 250) errors.height_cm = 'Height must be between 50 and 250 cm.';
    if (isNaN(weight) || weight < 15 || weight > 250) errors.weight_kg = 'Weight must be between 15 and 250 kg.';
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsLoading(true);
    setError(null); setSwapError(null); setPlanData(null);

    const token = localStorage.getItem('token');
    if (!token) { navigate('/login'); return; }

    const categoriesToSend = selectedCategories[ALL_CATEGORIES_KEY]
      ? ["All"]
      : Object.keys(selectedCategories).filter(cat => selectedCategories[cat] && cat !== ALL_CATEGORIES_KEY);

    const diseasesToSend = Object.keys(selectedDiseases).filter(d => selectedDiseases[d]);

    const dataToSend = {
      ...formData,
      Age: age,
      Height_cm: height,
      Weight_kg: weight,
      Disliked_Foods: formData.Disliked_Foods.split(',').map(s => s.trim()).filter(Boolean),
      Category_Preference: categoriesToSend,
      Chronic_Disease: diseasesToSend
    };

    try {
      const res = await fetch('http://127.0.0.1:5000/api/update_profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify(dataToSend)
      });
      if (!res.ok) throw new Error('Failed to update profile');

      const profileToStore = {
        fullName: localStorage.getItem('fullName'),
        username: localStorage.getItem('username'),
        age: dataToSend.Age,
        gender: dataToSend.Gender,
        height: dataToSend.Height_cm,
        weight: dataToSend.Weight_kg
      };
      localStorage.setItem('userProfile', JSON.stringify(profileToStore));
      setUserProfile(profileToStore);

      const planRes = await fetch('http://127.0.0.1:5000/api/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }
      });
      const data = await planRes.json();
      if (!planRes.ok) throw new Error(data.error || 'Failed to generate plan');
      setPlanData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwap = async (dayIndex, mealName, partName) => {
    const swapKey = `${dayIndex}-${mealName}-${partName}`;
    setSwappingState(prev => ({ ...prev, [swapKey]: true }));
    const token = localStorage.getItem('token');
    if (!token) { navigate('/login'); return; }

    try {
      const response = await fetch('http://127.0.0.1:5000/api/swap_item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ meal_name: mealName.toLowerCase(), part_name: partName })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);

      setPlanData(prev => {
        const newPlan = JSON.parse(JSON.stringify(prev));
        const currentDay = newPlan.five_day_plan[dayIndex];
        if (currentDay?.meals?.[mealName]?.[partName]) {
          currentDay.meals[mealName][partName] = data.new_item;
        }
        return newPlan;
      });
    } catch (err) {
      setSwapError(err.message);
    } finally {
      setSwappingState(prev => ({ ...prev, [swapKey]: false }));
    }
  };

  return (
    <div className="app-background-theme">
      <button className="menu-toggle-btn" onClick={() => setIsSidebarOpen(true)} title="Open user dashboard">
        <span className="bar"></span><span className="bar"></span><span className="bar"></span>
      </button>

      <div className="planner-container">
        <Header />
        <main>
          {userProfile && (
            <div className="profile-summary-card">
              <h3>Welcome, {userProfile.fullName || userProfile.username || 'User'}!</h3>
              <p>Here are the details we're using for your plan:</p>
              <ul className="profile-details-list">
                <li><strong>Age:</strong> {userProfile.age || '-'}</li>
                <li><strong>Height:</strong> {userProfile.height || '-'} cm</li>
                <li><strong>Weight:</strong> {userProfile.weight || '-'} kg</li>
                <li><strong>Gender:</strong> {userProfile.gender || '-'}</li>
              </ul>
            </div>
          )}

          <PlannerForm
            formData={formData}
            handleChange={handleChange}
            handleSubmit={handleSubmit}
            isLoading={isLoading}
            formErrors={formErrors}
            selectedCategories={selectedCategories}
            handleCategoryChange={handleCategoryChange}
            currentDiet={formData.Dietary_Habits}
            selectedDiseases={selectedDiseases}
            handleDiseaseChange={handleDiseaseChange}
          />

          <div className="status-container">
            {isLoading && <LoadingSpinner />}
            {!isLoading && (swapError || error) && <ErrorMessage message={swapError || error} />}
          </div>

          {planData && (
            <ResultsSection
              planData={planData}
              formErrors={formErrors}
              handleSwap={handleSwap}
              swappingState={swappingState}
            />
          )}
        </main>
      </div>

      <UserDashboardSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        {...sidebarProps}
      />
    </div>
  );
}

const Header = () => (
  <header>
    <h1>Diet Planner</h1>
    <p>Enter your details to generate a personalized 5-day meal plan.</p>
  </header>
);
const LoadingSpinner = () => <div className="loader"></div>;
const ErrorMessage = ({ message }) => <div className="error-message">{message}</div>;


const CircularProgress = ({ percentage }) => {
  const angle = (percentage / 100) * 360;
  return (
    <div className="progress-widget">
      <div className="circular-progress" style={{ '--progress-angle': `${angle}deg` }} data-percentage={percentage}>
        <span className="progress-value highlight-text">{Math.round(percentage)}%</span>
      </div>
      <p className="progress-label">Diet Progress</p>
    </div>
  );
};

// --- PlannerForm ---
const PlannerForm = ({
  formData, handleChange, handleSubmit, isLoading, formErrors,
  selectedCategories, handleCategoryChange, currentDiet,
  selectedDiseases, handleDiseaseChange
}) => {
  const getIsCategoryDisabled = (categoryName) => {
    const catLower = categoryName.toLowerCase();
    if (currentDiet === 'Vegetarian' && catLower === 'meat') return true;
    if (currentDiet === 'Vegan' && (catLower === 'meat' || catLower === 'dairy')) return true;
    return false;
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="user-form">
      <div className="form-grid">
        <div className="form-group">
          <label>Age</label>
          <input type="number" name="Age" value={formData.Age} onChange={handleChange} required />
          {formErrors.age && <p className="validation-error">{formErrors.age}</p>}
        </div>
        <div className="form-group">
          <label>Height (cm)</label>
          <input type="number" name="Height_cm" value={formData.Height_cm} onChange={handleChange} required />
          {formErrors.height_cm && <p className="validation-error">{formErrors.height_cm}</p>}
        </div>
        <div className="form-group">
          <label>Weight (kg)</label>
          <input type="number" name="Weight_kg" value={formData.Weight_kg} onChange={handleChange} required />
          {formErrors.weight_kg && <p className="validation-error">{formErrors.weight_kg}</p>}
        </div>
        <div className="form-group">
          <label>Gender</label>
          <select name="Gender" value={formData.Gender} onChange={handleChange}>
            <option>Male</option><option>Female</option><option>Other</option>
          </select>
        </div>
        <div className="form-group">
          <label>Activity Level</label>
          <select name="Activity_Level" value={formData.Activity_Level} onChange={handleChange}>
            <option>Sedentary</option><option>Lightly Active</option><option>Moderately Active</option><option>Very Active</option>
          </select>
        </div>
        <div className="form-group">
          <label>Dietary Habit</label>
          <select name="Dietary_Habits" value={formData.Dietary_Habits} onChange={handleChange}>
            <option>Regular</option><option>Vegetarian</option><option>Vegan</option>
          </select>
        </div>
        <div className="form-group full-width">
          <label>Chronic Disease (select all that apply)</label>
          <div className="checkbox-grid">
            {DISEASE_OPTIONS.map(disease => (
              <div key={disease} className="checkbox-item">
                <input
                  type="checkbox"
                  id={`disease-${disease}`}
                  name={disease}
                  checked={!!selectedDiseases[disease]}
                  onChange={handleDiseaseChange}
                />
                <label htmlFor={`disease-${disease}`}>{disease}</label>
              </div>
            ))}
          </div>
        </div>
        <div className="form-group full-width">
          <label>Disliked Foods (comma-separated)</label>
          <input type="text" name="Disliked_Foods" value={formData.Disliked_Foods}
            onChange={handleChange} placeholder="e.g., spinach, tofu, broccoli" />
        </div>
        <div className="form-group full-width">
          <label>Preferred Food Categories (select one or more)</label>
          <div className="checkbox-grid">
            {CATEGORY_OPTIONS.map(cat => {
              const isDisabled = getIsCategoryDisabled(cat);
              return (
                <div key={cat} className="checkbox-item">
                  <input
                    type="checkbox"
                    id={`cat-${cat}`}
                    name={cat}
                    checked={!isDisabled && !!selectedCategories[cat]}
                    onChange={handleCategoryChange}
                    disabled={isDisabled}
                  />
                  <label htmlFor={`cat-${cat}`} className={isDisabled ? 'disabled-label' : ''}>{cat}</label>
                </div>
              );
            })}
            <div className="checkbox-item">
              <input
                type="checkbox"
                id={`cat-${ALL_CATEGORIES_KEY}`}
                name={ALL_CATEGORIES_KEY}
                checked={!!selectedCategories[ALL_CATEGORIES_KEY]}
                onChange={handleCategoryChange}
              />
              <label htmlFor={`cat-${ALL_CATEGORIES_KEY}`}>All of the above</label>
            </div>
          </div>
        </div>
      </div>
      <button type="submit" disabled={isLoading}>{isLoading ? 'Generating Plan...' : 'Generate 5-Day Plan'}</button>
    </form>
  );
};

// --- Results & Display Components ---
const ResultsSection = ({ planData, formErrors, handleSwap, swappingState }) => {
  const [selectedDay, setSelectedDay] = useState('All');
  const { five_day_plan, targets, warnings } = planData || {};

  if (!five_day_plan || five_day_plan.length === 0) {
    return (
      Object.keys(formErrors || {}).length === 0 &&
      <ErrorMessage message="Could not generate a meal plan. Please adjust preferences." />
    );
  }

  const handleDayChange = (e) => setSelectedDay(e.target.value);
  const progressPercentage = selectedDay === 'All' ? 100 : (Number(selectedDay) / 5) * 100;
  const filteredPlan = five_day_plan.filter(p => selectedDay === 'All' || p.day.toString() === selectedDay);

  return (
    <div className="results-container">
      <div className="results-header">
        <h2>Your 5-Day Personalized Plan</h2>
        <div className="plan-controls">
          <CircularProgress percentage={progressPercentage} />
          <div className="day-selector-container">
            <label htmlFor="day-select">Show Plan For:</label>
            <select id="day-select" value={selectedDay} onChange={handleDayChange}>
              <option value="All">All Days</option>
              {[1, 2, 3, 4, 5].map(day => <option key={day} value={day}>Day {day}</option>)}
            </select>
          </div>
        </div>
      </div>
      <TargetsCard targets={targets || {}} />
      {warnings && warnings.length > 0 && <WarningsCard warnings={warnings} />}
      <hr />
      {filteredPlan.map((dailyPlan, i) => (
        <DailyPlanDisplay
          key={i}
          dayIndex={five_day_plan.findIndex(p => p.day === dailyPlan.day)}
          dailyPlan={dailyPlan}
          handleSwap={handleSwap}
          swappingState={swappingState}
        />
      ))}
    </div>
  );
};

const DailyPlanDisplay = ({ dayIndex, dailyPlan, handleSwap, swappingState }) => {
  const { day, meals, totals } = dailyPlan;
  const mealOrder = ['breakfast', 'lunch', 'dinner', 'snack'];
  return (
    <div className="daily-plan-card">
      <h3>Day {day}</h3>
      <div className="meals-grid">
        {mealOrder.map(mealKey => {
          const mealDetails = meals[mealKey];
          return mealDetails && Object.keys(mealDetails).length > 0 ? (
            <MealCard
              key={mealKey}
              dayIndex={dayIndex}
              mealName={mealKey}
              details={mealDetails}
              handleSwap={handleSwap}
              swappingState={swappingState}
            />
          ) : null;
        })}
      </div>
      <TotalsCard totals={totals} />
    </div>
  );
};

const TargetsCard = ({ targets }) => (
  <div className="targets-card">
    <h3>🎯 Your Average Daily Targets</h3>
    <div className="nutrient-pills">
      <span><strong>Calories:</strong> {Math.round(targets.calories || 0)} kcal</span>
      <span><strong>Protein:</strong> {Math.round(targets.protein_g || 0)} g</span>
      <span><strong>Carbs:</strong> {Math.round(targets.carbs_g || 0)} g</span>
      <span><strong>Fat:</strong> {Math.round(targets.fat_g || 0)} g</span>
    </div>
  </div>
);

const WarningsCard = ({ warnings }) => (
  <div className="warnings-card">
    <h3>⚠ Notes & Warnings</h3>
    <ul>{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
  </div>
);

const MealCard = ({ dayIndex, mealName, details, handleSwap, swappingState }) => {
  const { Main, Side, Extra, Item } = details;
  const displayName = (item) => item?.clean_name || item?.food_item || 'N/A';
  const renderItem = (item, partName) => {
    if (!item) return null;
    const swapKey = `${dayIndex}-${mealName}-${partName}`;
    const isSwapping = swappingState[swapKey];
    return (
      <div className="meal-item-row">
        <p>
          {partName !== 'Item' && <strong>{partName}: </strong>}
          {displayName(item)} <span>({Math.round(Number(item.calories) || 0)} kcal)</span>
        </p>
        <button
          onClick={() => handleSwap(dayIndex, mealName, partName)}
          disabled={isSwapping}
          className="swap-button"
        >
          {isSwapping ? '...' : 'Swap'}
        </button>
      </div>
    );
  };
  return (
    <div className="meal-card">
      <h3 className={`meal-title ${mealName}`}>{mealName}</h3>
      <div className="meal-items">
        {renderItem(Item, 'Item')}
        {renderItem(Main, 'Main')}
        {renderItem(Side, 'Side')}
        {renderItem(Extra, 'Extra')}
      </div>
    </div>
  );
};

const TotalsCard = ({ totals }) => (
  <div className="totals-card">
    <h4>Day's Totals</h4>
    <div className="nutrient-pills">
      <span><strong>Calories:</strong> {Math.round(totals.calories)} kcal</span>
      <span><strong>Protein:</strong> {Math.round(totals.protein_g)} g</span>
      <span><strong>Carbs:</strong> {Math.round(totals.carbs_g)} g</span>
      <span><strong>Fat:</strong> {Math.round(totals.fat_g)} g</span>
    </div>
    <div className="nutrient-pills micro">
      <span><strong>Fiber:</strong> {Math.round(totals.fiber_g || 0)} g</span>
      <span><strong>Chol:</strong> {Math.round(totals.Cholesterol || 0)} mg</span>
      <span><strong>Iron:</strong> {Math.round(totals.Iron || 0)} mg</span>
      <span><strong>K:</strong> {Math.round(totals.Potassium || 0)} mg</span>
    </div>
  </div>
);

export default PlannerPage;
