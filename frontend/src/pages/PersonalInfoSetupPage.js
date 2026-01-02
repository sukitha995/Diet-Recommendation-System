// src/pages/PersonalInfoSetupPage.js
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './PersonalInfoSetupPage.css';

function PersonalInfoSetupPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    fullName: '',
    age: '',
    height: '',
    weight: '',
    gender: '',
  });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');

  // --- Helper: Determine gender theme ---
  const getThemeFromGender = (gender) => {
    switch ((gender || '').toLowerCase()) {
      case 'male':
        return 'male-theme';
      case 'female':
        return 'female-theme';
      case 'non-binary':
      case 'prefer not to say':
      default:
        return 'other-theme';
    }
  };

  // --- Multi-step questions ---
  const questions = [
    { id: 1, key: 'fullName', label: 'What is your full name?', type: 'text', placeholder: 'e.g., Anupam' },
    { id: 2, key: 'age', label: 'How old are you?', type: 'number', placeholder: 'e.g., 20' },
    { id: 3, key: 'height', label: 'What is your height (in cm)?', type: 'number', placeholder: 'e.g., 179' },
    { id: 4, key: 'weight', label: 'What is your weight (in kg)?', type: 'number', placeholder: 'e.g., 72' },
    { id: 5, key: 'gender', label: 'What is your gender?', type: 'select', options: ['Male', 'Female', 'Non-binary', 'Prefer not to say'] },
  ];

  const currentQuestion = questions.find(q => q.id === step);

  // --- Handle input changes ---
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }));
    setMessage('');
  };

  // --- Validate only current step ---
  const validateStep = () => {
    const key = currentQuestion.key;
    const value = formData[key];
    const err = {};

    if (key === 'fullName' && !value.trim()) err.fullName = 'Full name is required';
    if (key === 'age' && (!value || Number(value) <= 0)) err.age = 'Enter a valid age';
    if (key === 'height' && (!value || Number(value) <= 0)) err.height = 'Enter a valid height (cm)';
    if (key === 'weight' && (!value || Number(value) <= 0)) err.weight = 'Enter a valid weight (kg)';
    if (key === 'gender' && !value) err.gender = 'Please select a gender option';

    setErrors(err);
    return Object.keys(err).length === 0;
  };

  // --- Save final profile (local + backend) ---
  const handleSave = async () => {
    // 1. Save locally
    localStorage.setItem('userProfile', JSON.stringify(formData));
    localStorage.setItem('username', formData.fullName);

    // 2. Apply theme
    const theme = getThemeFromGender(formData.gender);
    localStorage.setItem('gender-theme', theme);
    document.body.classList.remove('male-theme', 'female-theme', 'other-theme');
    document.body.classList.add(theme);

    // 3. Save to backend
    const token = localStorage.getItem('token');
    if (token) {
      const backendPayload = {
        fullName: formData.fullName,
        Age: Number(formData.age),
        Height_cm: Number(formData.height),
        Weight_kg: Number(formData.weight),
        Gender: formData.gender,
        Activity_Level: 'Sedentary',
        Dietary_Habits: 'Regular',
      };

      try {
        const response = await fetch('http://127.0.0.1:5000/api/update_profile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(backendPayload)
        });

        const data = await response.json();
        if (response.ok) {
          console.log('Profile synced successfully.');
          setMessage('Profile saved ✔');
        } else {
          console.warn('Backend sync failed:', data.error);
          setMessage('Profile saved locally, but failed to sync to server.');
        }
      } catch (error) {
        console.error('Error syncing profile:', error);
        setMessage('Profile saved locally, but server connection failed.');
      }
    } else {
      setMessage('Profile saved locally (not logged in).');
    }

    // 4. Navigate to planner after short delay
    setTimeout(() => navigate('/planner', { replace: true }), 600);
  };

  // --- Step navigation ---
  const handleNext = (e) => {
    e.preventDefault();
    if (validateStep()) {
      if (step < questions.length) setStep(step + 1);
      else handleSave();
    }
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  // --- Animated illustration for context ---
  const renderAnimation = (key) => {
    switch (key) {
      case 'height':
        return (
          <div className="animation-pod">
            <div className="anim-scene height-check">
              <div className="anim-human"></div>
              <div className="anim-height-chart">
                <div className="anim-height-marker"></div>
              </div>
            </div>
          </div>
        );
      case 'weight':
        return (
          <div className="animation-pod">
            <div className="anim-scene weight-check">
              <div className="anim-human"></div>
              <div className="anim-scale"></div>
            </div>
          </div>
        );
      default:
        return (
          <div className="animation-pod">
            <div className="anim-scene wave-hello">
              <div className="anim-human">
                <div className="anim-arm"></div>
              </div>
            </div>
          </div>
        );
    }
  };

  const isStepComplete = formData[currentQuestion.key] && !errors[currentQuestion.key];

  return (
    <div className="setup-container">
      <div className="setup-card">
        <h2 className="setup-title">Set Up Your Profile</h2>
        <p className="setup-subtitle">This will help us personalize your plan.</p>

        {message && <div className="success-message">{message}</div>}

        <div className="progress-bar-bg">
          <div className="progress-bar-fg" style={{ width: `${(step / questions.length) * 100}%` }}></div>
        </div>

        <div className="card-container">
          {questions.map((q) => {
            let classes = 'step-card';
            if (q.id === step) classes += ' active';
            else if (q.id < step) classes += ' exit-left';
            else classes += ' enter-right';

            return (
              <div key={q.id} className={classes}>
                <form onSubmit={q.id === step ? handleNext : undefined}>
                  <div className="form-group">
                    <label className="form-label" htmlFor={q.key}>{q.label}</label>
                    {q.type === 'select' ? (
                      <select
                        id={q.key}
                        name={q.key}
                        value={formData[q.key]}
                        onChange={handleChange}
                        required
                        className="form-input"
                      >
                        <option value="">Select an option...</option>
                        {q.options.map(opt => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={q.key}
                        type={q.type}
                        name={q.key}
                        value={formData[q.key]}
                        onChange={handleChange}
                        placeholder={q.placeholder}
                        required
                        className="form-input"
                      />
                    )}
                    {errors[q.key] && <div className="field-error">{errors[q.key]}</div>}
                  </div>
                </form>
                {renderAnimation(q.key)}
              </div>
            );
          })}
        </div>

        <div className="button-nav-container">
          <button onClick={handleBack} disabled={step === 1} className="btn btn-back">Back</button>
          {step < questions.length ? (
            <button onClick={handleNext} disabled={!isStepComplete} className="btn btn-next">Next</button>
          ) : (
            <button onClick={handleSave} disabled={!isStepComplete} className="btn btn-save">Save & Continue</button>
          )}
        </div>
      </div>
    </div>
  );
}

export default PersonalInfoSetupPage;
