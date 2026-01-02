
import React, { useState, useEffect } from 'react';
import './GenderSelector.css'; // This will now work

// Define the options for the buttons
const genderOptions = [
    { value: 'Male', label: '♂️', theme: 'male' },
    { value: 'Female', label: '♀️', theme: 'female' },
    { value: 'Other', label: '⚧️', theme: 'other' },
    
];

function GenderSelector({ value, onChange }) {
    // This state controls the subtle background color effect
    const [activeTheme, setActiveTheme] = useState('theme-male');

    // Update the background theme whenever the selected value (prop) changes
    useEffect(() => {
        const selectedOption = genderOptions.find(opt => opt.value === value);
        setActiveTheme(selectedOption ? `theme-${selectedOption.theme}` : 'theme-none');
    }, [value]);

    return (
        <div className="form-group full-width">
            <label className="gender-label">Please Select Your Gender</label>
            {/* This container holds the buttons and the background effect.
              The activeTheme class changes the ::before pseudo-element's color.
            */}
            <div className={`gender-selector-container ${activeTheme}`}>
                <div className="gender-buttons-wrapper">
                    {genderOptions.map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            // Set className for the button's color and active state
                            className={`gender-button ${option.theme}-btn ${value === option.value ? 'active' : ''}`}
                            // Call the onChange handler passed from PlannerPage
                            onClick={() => onChange(option.value)}
                            title={option.value} // Tooltip for accessibility
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

export default GenderSelector;