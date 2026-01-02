# -----------------------------------------
# Capstone Project - Flask Backend (Optimized)
# -----------------------------------------
from flask import Flask, request, jsonify
from flask_cors import CORS
import os
import traceback
import warnings
import pandas as pd
import numpy as np
import re
import joblib
from datetime import datetime, timezone, timedelta
from dotenv import load_dotenv
from threading import Thread # <-- Import Thread

# ML libs
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.metrics import r2_score
from sklearn.ensemble import RandomForestRegressor
from sklearn.multioutput import MultiOutputRegressor

# Auth / hashing / JWT
from flask_bcrypt import Bcrypt
from flask_jwt_extended import create_access_token, jwt_required, JWTManager, get_jwt_identity

# MongoDB
from db_config import users_collection, history_collection, login_history_collection
from bson import ObjectId


# -----------------------------------------
# Load .env and Flask app setup
# -----------------------------------------
load_dotenv()
app = Flask(__name__)
CORS(app)
bcrypt = Bcrypt(app)
app.config['JWT_SECRET_KEY'] = os.getenv("JWT_SECRET_KEY", "a-new-super-secret-key-for-this-project")
jwt = JWTManager(app)

# -----------------------------------------
# Configuration and dataset paths
# -----------------------------------------
DATA_DIR = os.path.dirname(os.path.abspath(__file__))
TRAINING_CSV = os.path.join(DATA_DIR, "Personalized_Diet_Recommendations_v2.csv")
MODEL_PATH = os.path.join(DATA_DIR, "ml_target_pipeline.joblib")
# --- NEW: Path to our single, clean food file ---
PROCESSED_FOOD_PATH = os.path.join(DATA_DIR, "processed_food_data.parquet")


# --- Global variables to hold our data ---
# We initialize them as None. The initialize_data() function will fill them.
diet_df = None
food_df = None
ml_model_pipeline = None


# -----------------------------------------
# Utility constants + helper functions
# (This section is much smaller now)
# -----------------------------------------
VEGETARIAN_FORBIDDEN_KEYWORDS = [
    'chicken', 'beef', 'pork', 'fish', 'tuna', 'salmon', 'mutton', 'lamb', 'shrimp',
    'prawn', 'crab', 'meat', 'turkey', 'bacon', 'sausage', 'veal', 'ham',
    'pepperoni', 'meatloaf', 'burger', 'steak', 'ribs', 'kebab', 'schnitzel', 'goulash',
    'jerky', 'spleen', 'liver', 'kidney', 'carne', 'boeuf', 'porc', 'poisson', 'viande', 'Egg'
]
VEGAN_FORBIDDEN_KEYWORDS = VEGETARIAN_FORBIDDEN_KEYWORDS + [
    'egg', 'milk', 'cheese', 'yogurt', 'paneer', 'butter', 'cream', 'honey', 'dairy',
    'gelatin', 'whey', 'casein', 'fromage', 'lait', 'oeuf', 'Egg'
]
DIABETES_FORBIDDEN_KEYWORDS = [
    'sugar', 'syrup', 'candy', 'cake', 'cookie', 'pastry', 'donut', 'sweetened',
    'glazed', 'frosted', 'ice cream', 'soda', 'juice', 'chocolate', 'muffin', 'caramel',
    'confection', 'candies', 'frybread', 'fried', 'fries',
    'honey', 'molasses', 'dextrose', 'fructose', 'maltodextrin', 'dessert'
]
# NOTE: IMPRACTICAL and UNHEALTHY keywords are now handled by preprocess_data.py
# We only need the diet-specific ones here.


def word_match_any(text: str, patterns: list) -> bool:
    if not text or not patterns:
        return False
    s = str(text).lower()
    for p in patterns:
        p = str(p).lower().strip()
        if not p:
            continue
        if re.search(r'\b' + re.escape(p) + r'\b', s):
            return True
        if p in s:
            return True
    return False

# NOTE: clean_food_name, normalize_columns, advanced_categorize
# have all been REMOVED. They are no longer needed in app.py.


def calculate_bmr_for_model(row: pd.Series) -> float:
    gender = str(row.get("Gender", "")).lower()
    weight = float(row.get("Weight_kg", 0))
    height = float(row.get("Height_cm", 0))
    age = int(row.get("Age", 0))
    if gender.startswith("m"):
        return (10 * weight) + (6.25 * height) - (5 * age) + 5
    return (10 * weight) + (6.25 * height) - (5 * age) - 161


def _series_to_plain_dict(series: pd.Series) -> dict:
    if series is None:
        return None
    d = series.to_dict()
    for k, v in list(d.items()):
        try:
            if pd.isna(v):
                d[k] = None
            elif isinstance(v, (np.integer, np.int64, np.int32)):
                d[k] = int(v)
            elif isinstance(v, (np.floating, np.float64, np.float32)):
                d[k] = float(v)
            else:
                d[k] = v
        except Exception:
            d[k] = str(v)
    return d

# -----------------------------------------
# ML training/loading
# (No changes in this section)
# -----------------------------------------

def train_target_prediction_model(diet_data: pd.DataFrame):
    # This function is unchanged
    diet_data = diet_data.copy()
    diet_data.columns = diet_data.columns.str.strip()
    diet_data["BMR"] = diet_data.apply(calculate_bmr_for_model, axis=1)
    diet_data.fillna({"Chronic_Disease": "None", "Dietary_Habits": "Regular"}, inplace=True)
    features = ["Age", "Gender", "Height_cm", "Weight_kg", "Activity_Level", "Dietary_Habits", "Chronic_Disease", "BMR"]
    targets = ["Recommended_Calories", "Recommended_Protein", "Recommended_Carbs", "Recommended_Fats"]
    for t in targets:
        if t not in diet_data.columns:
            raise KeyError(f"Training CSV missing expected target column after cleaning: {t}. Found columns: {list(diet_data.columns)}")
    for f in features:
        if f not in diet_data.columns:
            raise KeyError(f"Training CSV missing expected feature column after cleaning: {f}. Found columns: {list(diet_data.columns)}")
    X, y = diet_data[features], diet_data[targets]
    preprocessor = ColumnTransformer(transformers=[
        ("num", StandardScaler(), ["Age", "Height_cm", "Weight_kg", "BMR"]),
        ("cat", OneHotEncoder(handle_unknown="ignore"), ["Gender", "Activity_Level", "Dietary_Habits", "Chronic_Disease"])
    ], remainder="drop")
    model_pipeline = Pipeline([
        ("pre", preprocessor),
        ("reg", MultiOutputRegressor(RandomForestRegressor(n_estimators=100, random_state=42)))
    ])
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    model_pipeline.fit(X_train, y_train)
    preds = model_pipeline.predict(X_test)
    r2 = r2_score(y_test, preds)
    print(f"ML Model trained. R2: {r2:.4f}")
    return model_pipeline

# -----------------------------------------
# NEW: Data Initialization Function
# -----------------------------------------

def initialize_data():
    """
    Loads all data and models into global variables.
    This function is called in a background thread
    so it doesn't block the server from starting.
    """
    global diet_df, food_df, ml_model_pipeline
    
    print("⏳ [Thread] Initializing data...")

    try:
        # 1. Load Training CSV
        print("⏳ [Thread] Loading training data...")
        diet_df = pd.read_csv(TRAINING_CSV)
        print("✅ [Thread] Training data loaded.")

        # 2. Load or Train ML Model
        if os.path.exists(MODEL_PATH):
            try:
                ml_model_pipeline = joblib.load(MODEL_PATH)
                print("✅ [Thread] Loaded ML pipeline from disk.")
            except Exception:
                print("⚠️ [Thread] Failed to load saved model; retraining...")
                ml_model_pipeline = train_target_prediction_model(diet_df)
                joblib.dump(ml_model_pipeline, MODEL_PATH)
        else:
            print("⏳ [Thread] No model found. Training new model...")
            ml_model_pipeline = train_target_prediction_model(diet_df)
            joblib.dump(ml_model_pipeline, MODEL_PATH)
            print("✅ [Thread] New model trained and saved.")
        
        # 3. Load PRE-PROCESSED Food Data
        print("⏳ [Thread] Loading processed food data (Parquet)...")
        if not os.path.exists(PROCESSED_FOOD_PATH):
            print(f"❌ FATAL ERROR: '{PROCESSED_FOOD_PATH}' not found.")
            print("Please run `python preprocess_data.py` first!")
            return # Stop initialization
            
        food_df = pd.read_parquet(PROCESSED_FOOD_PATH)
        print(f"✅ [Thread] Food DB prepared. {len(food_df)} items loaded.")
        print("✅ [Thread] Data initialization complete!")

    except Exception as e:
        print(f"❌ [Thread] Failed to initialize data: {e}")
        traceback.print_exc()

# -----------------------------------------
# Planner class
# (No changes in this section, it will use the global food_df)
# -----------------------------------------

class AdvancedMealPlanner:
    MEAL_RATIOS = {'breakfast': 0.25, 'lunch': 0.35, 'dinner': 0.30, 'snack': 0.10}
    MEAL_PART_CONFIG = {
        'breakfast': {
            'Item': {
                'pool_cats': ['Grains', 'Protein', 'Dairy', 'Fruit'],
                'pool_fallbacks': [],
                'weights': {'calories': 0.5, 'protein_g': 0.3, 'carbs_g': 0.2}
            }
        },
        'lunch': {
            'Main': {
                'pool_cats': ['Protein'],
                'pool_fallbacks': ['Dairy', 'Other'],
                'weights': {'calories': 0.3, 'protein_g': 0.6, 'carbs_g': 0.1}
            },
            'Side': {
                'pool_cats': ['Vegetable', 'Grains', 'Nuts_Seeds'],
                'pool_fallbacks': ['Other', 'Grains', 'Vegetable'],
                'weights': {'calories': 0.5, 'protein_g': 0.1, 'carbs_g': 0.4}
            }
        },
        'dinner': {
            'Main': {
                'pool_cats': ['Protein'],
                'pool_fallbacks': ['Dairy', 'Other'],
                'weights': {'calories': 0.3, 'protein_g': 0.6, 'carbs_g': 0.1}
            },
            'Side': {
                'pool_cats': ['Vegetable', 'Grains', 'Nuts_Seeds'],
                'pool_fallbacks': ['Other', 'Grains', 'Vegetable'],
                'weights': {'calories': 0.4, 'protein_g': 0.1, 'carbs_g': 0.5}
            },
            'Extra': {
                'pool_cats': ['Fruit', 'Nuts_Seeds', 'Dairy', 'Protein', 'Vegetable', 'Grains', 'Other'],
                'pool_fallbacks': [],
                'weights': {'calories': 0.4, 'protein_g': 0.3, 'carbs_g': 0.2, 'fat_g': 0.1}
            }
        },
        'snack': {
            'Item': {
                'pool_cats': ['Fruit', 'Nuts_Seeds', 'Dairy', 'Protein', 'Vegetable'],
                'pool_fallbacks': [],
                'weights': {'calories': 0.5, 'protein_g': 0.2, 'carbs_g': 0.3}
            }
        }
    }

    def __init__(self, food_db: pd.DataFrame, sugar_threshold: float = 5.0, sodium_threshold: float = 300.0, sat_fat_threshold: float = 7.0):
        # IMPORTANT: food_db is passed in, not global
        self.food_db = food_db.copy() 
        self.sugar_threshold = sugar_threshold
        self.sodium_threshold = sodium_threshold
        self.sat_fat_threshold = sat_fat_threshold

    def apply_restrictions(self, prefs: dict, daily_targets: dict) -> (pd.DataFrame, list):  # type: ignore
        out = self.food_db.copy()
        warnings_local = []
        dh = str(prefs.get('Dietary_Habits', '')).lower()
        cd = str(prefs.get('Chronic_Disease', '')).lower()
        disliked = [d.lower() for d in prefs.get('Disliked_Foods', []) if d]

        if "vegetarian" in dh:
            out = out[~out['clean_name'].str.lower().apply(lambda t: word_match_any(t, VEGETARIAN_FORBIDDEN_KEYWORDS))]
            out = out[out['category'] != 'Other']
        if "vegan" in dh:
            out = out[~out['clean_name'].str.lower().apply(lambda t: word_match_any(t, VEGAN_FORBIDDEN_KEYWORDS))]
            out = out[~out['category'].isin(['Dairy'])]

        if "diabetes" in cd:
            out = out[~out['clean_name'].str.lower().apply(lambda t: word_match_any(t, DIABETES_FORBIDDEN_KEYWORDS))]
            out = out[(out['sugar_g'].fillna(0) <= self.sugar_threshold) & (out['carbs_g'].fillna(0) <= 45)]
            if daily_targets.get('protein_g', 0) > 100:
                out = out[~((out['category'] == 'Dairy') & (out['fat_g'].fillna(0) > 15))]
                if 'saturated_fats_g' in out.columns:
                    out = out[(out['saturated_fats_g'].fillna(0) <= self.sat_fat_threshold)]

        if "hypertension" in cd or "high blood pressure" in cd:
            out = out[~out['clean_name'].str.lower().apply(lambda t: word_match_any(t, ['cured', 'pickled', 'soy sauce', 'salty', 'salted', 'processed', 'instant']))]
            out = out[out['sodium_mg'].fillna(0) <= self.sodium_threshold]

        if "high cholesterol" in cd:
            if 'Cholesterol' in out.columns:
                out = out[out['Cholesterol'].fillna(0) <= 100]
            else:
                pass

        # Impractical/unhealthy filters are now done in pre-processing
        # We only need to filter disliked foods and category prefs
        for d in disliked:
            if not d:
                continue
            out = out[~out['clean_name'].str.lower().str.contains(re.escape(d), na=False)]
            out = out[~out['food_item'].astype(str).str.lower().str.contains(re.escape(d), na=False)]
            out = out[~out['category'].astype(str).str.lower().str.contains(re.escape(d), na=False)]

        pref_cats = prefs.get('Category_Preference') or []
        if pref_cats and "All" not in pref_cats:
            pref_cats_lower = [c.lower() for c in pref_cats]
            out = out[out['category'].str.lower().isin(pref_cats_lower)]

        if out.empty:
            warnings_local.append("Warning: No food items match your criteria after applying restrictions.")
        else:
            category_counts = out['category'].value_counts()
            if len(category_counts) == 1:
                warnings_local.append(f"Warning: Only foods from the '{category_counts.index[0]}' category are available after restrictions. Plan may be unbalanced.")
            elif category_counts.iloc[0] / len(out) > 0.7:
                warnings_local.append(f"Warning: The '{category_counts.index[0]}' category dominates available foods (>70%). Plan may lack variety.")

        return out.reset_index(drop=True), warnings_local

    # ... (Rest of AdvancedMealPlanner class is unchanged) ...
    def _find_best_food(self, pool: pd.DataFrame, targets: dict, weights: dict, used_indices: set, pref_cats: list = None, user_input: dict = None):
        pool = pool[~pool['orig_index'].isin(used_indices)].copy()
        if pool is None or pool.empty:
            return None
        epsilon = 1e-6
        score = pd.Series(0.0, index=pool.index)
        for k, w in weights.items():
            if k not in pool.columns:
                continue
            target_val = float(targets.get(k, 0.0))
            denom = target_val + epsilon
            score = score + (pool[k].astype(float).sub(target_val).abs().div(denom) * float(w))

        if 'Cholesterol' in pool.columns:
            score = score + (pool['Cholesterol'].fillna(0) * 0.01)
        if 'fiber_g' in pool.columns:
            score = score - (pool['fiber_g'].fillna(0) * 0.05)
        if 'Potassium' in pool.columns:
            score = score - (pool['Potassium'].fillna(0) * 0.001)
        if 'Iron' in pool.columns:
            score = score - (pool['Iron'].fillna(0) * 0.01)

        if 'protein_g' in pool.columns:
            score = score - (pool['protein_g'].fillna(0) * 0.02)

        DIABETES_PENALTY_KEYWORDS = ['potato', 'bread', 'white rice', 'sauce', 'paste', 'sweet', 'sugar', 'syrup', 'canned']
        if user_input:
            cd = str(user_input.get('Chronic_Disease', '')).lower()
            if "diabetes" in cd:
                penalty = pool['clean_name'].str.lower().apply(lambda t: word_match_any(t, DIABETES_PENALTY_KEYWORDS))
                score = score + (penalty.astype(float) * 0.2)

        if pref_cats and "All" not in pref_cats:
            score = score - pool['category'].isin(pref_cats).astype(float) * 0.1

        best_indices = score.nsmallest(10).index
        if best_indices.empty:
            score_fallback = (pool['calories'].astype(float).sub(float(targets.get('calories', 0.0))).abs())
            best_indices = score_fallback.nsmallest(10).index
            if best_indices.empty:
                return None

        chosen_index = np.random.choice(best_indices, 1, replace=False)[0]
        return pool.loc[chosen_index]

    def generate_plan(self, daily_targets: dict, user_input: dict):
        warnings_local = []
        available, restrict_warnings = self.apply_restrictions(user_input, daily_targets)
        warnings_local.extend(restrict_warnings)
        if available.empty:
            warnings_local.append("No foods available after applying your restrictions. Try relaxing preferences.")
            return {}, warnings_local, {}

        meal_plan = {}
        used = set()
        pref_cats = user_input.get('Category_Preference', []) or []

        # Breakfast
        meal = 'breakfast'
        mt = {k: daily_targets.get(k, 0.0) * self.MEAL_RATIOS[meal] for k in daily_targets}
        part_config = self.MEAL_PART_CONFIG[meal]['Item']
        pool = available[(available['category'].isin(part_config['pool_cats'])) & (~available['orig_index'].isin(used))]
        if pool.empty:
            pool = available[~available['orig_index'].isin(used)]
        item = self._find_best_food(pool, mt, part_config['weights'], used, pref_cats, user_input)
        if item is None:
            meal_plan[meal] = {}
        else:
            used.add(int(item['orig_index']))
            meal_plan[meal] = {'Item': _series_to_plain_dict(item)}

        # Lunch
        meal = 'lunch'
        mt = {k: daily_targets.get(k, 0.0) * self.MEAL_RATIOS[meal] for k in daily_targets}
        part_config_main = self.MEAL_PART_CONFIG[meal]['Main']
        main_pool = available[(available['category'].isin(part_config_main['pool_cats'])) & (~available['orig_index'].isin(used))]
        if main_pool.empty:
            main_pool = available[(available['category'].isin(part_config_main['pool_fallbacks'])) & (~available['orig_index'].isin(used))]
        main = self._find_best_food(main_pool, {k: v * 0.6 for k, v in mt.items()}, part_config_main['weights'], used, pref_cats, user_input)
        if main is None:
            meal_plan[meal] = {}
        else:
            used.add(int(main['orig_index']))
            part_config_side = self.MEAL_PART_CONFIG[meal]['Side']
            side_pool = available[(available['category'].isin(part_config_side['pool_cats'])) & (~available['orig_index'].isin(used))]
            if side_pool.empty:
                side_pool = available[(available['category'].isin(part_config_side['pool_fallbacks'])) & (~available['orig_index'].isin(used))]
            side_targets = {k: max(0.0, mt.get(k, 0.0) - float(main.get(k, 0.0))) for k in mt}
            side = self._find_best_food(side_pool, side_targets, part_config_side['weights'], used, pref_cats, user_input)
            if side is None:
                meal_plan[meal] = {'Main': _series_to_plain_dict(main)}
            else:
                used.add(int(side['orig_index']))
                meal_plan[meal] = {'Main': _series_to_plain_dict(main), 'Side': _series_to_plain_dict(side)}

        # Dinner
        meal = 'dinner'
        mt = {k: daily_targets.get(k, 0.0) * self.MEAL_RATIOS[meal] for k in daily_targets}
        part_config_main = self.MEAL_PART_CONFIG[meal]['Main']
        main_pool = available[(available['category'].isin(part_config_main['pool_cats'])) & (~available['orig_index'].isin(used))]
        if main_pool.empty:
            main_pool = available[(available['category'].isin(part_config_main['pool_fallbacks'])) & (~available['orig_index'].isin(used))]
        main = self._find_best_food(main_pool, {k: v * 0.5 for k, v in mt.items()}, part_config_main['weights'], used, pref_cats, user_input)
        if main is None:
            meal_plan[meal] = {}
        else:
            used.add(int(main['orig_index']))
            remaining_targets_after_main = {k: max(0.0, mt.get(k, 0.0) - float(main.get(k, 0.0))) for k in mt}
            part_config_side = self.MEAL_PART_CONFIG[meal]['Side']
            side_pool = available[(available['category'].isin(part_config_side['pool_cats'])) & (~available['orig_index'].isin(used))]
            if side_pool.empty:
                side_pool = available[(available['category'].isin(part_config_side['pool_fallbacks'])) & (~available['orig_index'].isin(used))]
            side_targets_dinner = {k: max(0.0, remaining_targets_after_main.get(k, 0.0) * 0.4) for k in remaining_targets_after_main}
            side = self._find_best_food(side_pool, side_targets_dinner, part_config_side['weights'], used, pref_cats, user_input)
            if side is None:
                meal_plan[meal] = {'Main': _series_to_plain_dict(main)}
                used_after_side = used
            else:
                used.add(int(side['orig_index']))
                meal_plan[meal] = {'Main': _series_to_plain_dict(main), 'Side': _series_to_plain_dict(side)}
                used_after_side = used.copy()

            part_config_extra = self.MEAL_PART_CONFIG[meal]['Extra']
            extra_pool = available[~available['orig_index'].isin(used_after_side)]
            remaining_targets_after_main_side = {k: max(0.0, remaining_targets_after_main.get(k, 0.0) - float(side.get(k, 0.0) if side is not None else 0.0)) for k in mt}
            extra_weights = part_config_extra['weights'].copy()
            if remaining_targets_after_main_side.get('protein_g', 0) > 20:
                extra_weights['protein_g'] += 0.3
                extra_weights['calories'] -= 0.1
            extra = self._find_best_food(extra_pool, remaining_targets_after_main_side, extra_weights, used_after_side, pref_cats, user_input)
            if extra is None:
                pass # No extra found, just keep main/side
            else:
                used.add(int(extra['orig_index']))
                if 'Main' in meal_plan.get(meal, {}):
                    meal_plan[meal]['Extra'] = _series_to_plain_dict(extra)
                else:
                    meal_plan[meal] = {'Extra': _series_to_plain_dict(extra)}

        # Snack
        meal = 'snack'
        mt = {k: daily_targets.get(k, 0.0) * self.MEAL_RATIOS[meal] for k in daily_targets}
        part_config = self.MEAL_PART_CONFIG[meal]['Item']
        pool = available[(available['category'].isin(part_config['pool_cats'])) & (~available['orig_index'].isin(used))]
        if pool.empty:
            pool = available[~available['orig_index'].isin(used)]
        item = self._find_best_food(pool, mt, part_config['weights'], used, pref_cats, user_input)
        if item is None:
            meal_plan[meal] = {}
        else:
            used.add(int(item['orig_index']))
            meal_plan[meal] = {'Item': _series_to_plain_dict(item)}

        # Totals
        final_totals = {"calories": 0.0, "protein_g": 0.0, "carbs_g": 0.0, "fat_g": 0.0, "fiber_g": 0.0, "Cholesterol": 0.0, "Iron": 0.0, "Potassium": 0.0}
        for m, items in meal_plan.items():
            if isinstance(items, dict):
                for part_key, item_details in items.items():
                    if isinstance(item_details, dict):
                        for nutrient_key in final_totals:
                            final_totals[nutrient_key] += float(item_details.get(nutrient_key, 0.0))
            elif isinstance(items, list):
                for item_details in items:
                    if isinstance(item_details, dict):
                        for nutrient_key in final_totals:
                            final_totals[nutrient_key] += float(item_details.get(nutrient_key, 0.0))

        # Internal warning generation
        for nutrient, target in daily_targets.items():
            if target > 0:
                percentage = (final_totals.get(nutrient, 0) / target) * 100
                if percentage < 80:
                    warnings_local.append(f"Warning: Daily {nutrient.replace('_g','').capitalize()} total ({final_totals.get(nutrient,0):.1f}{'g' if '_g' in nutrient else ''}) is significantly below target ({target:.1f}{'g' if '_g' in nutrient else ''}) - {percentage:.1f}%")
                elif percentage > 120:
                    warnings_local.append(f"Warning: Daily {nutrient.replace('_g','').capitalize()} total ({final_totals.get(nutrient,0):.1f}{'g' if '_g' in nutrient else ''}) is significantly above target ({target:.1f}{'g' if '_g' in nutrient else ''}) - {percentage:.1f}%")

        return meal_plan, warnings_local, final_totals

# -----------------------------------------
# Hybrid generator helper
# -----------------------------------------

def generate_hybrid_plan(user_input: dict, model_pipeline, food_data: pd.DataFrame):
    # Check if data is loaded
    if model_pipeline is None or food_data is None:
        raise RuntimeError("Data is not initialized yet. Please wait a moment and try again.")
        
    inp = pd.DataFrame([user_input])
    inp["BMR"] = inp.apply(calculate_bmr_for_model, axis=1)
    preds = model_pipeline.predict(inp)[0]
    daily_targets = {"calories": float(preds[0]), "protein_g": float(preds[1]), "carbs_g": float(preds[2]), "fat_g": float(preds[3])}
    
    # Pass the loaded food_data to the planner
    planner = AdvancedMealPlanner(food_data) 
    plan, warnings, totals = planner.generate_plan(daily_targets, user_input)
    return plan, daily_targets, warnings, totals

# -----------------------------------------
# Flask routes
# (UPDATED to check if data is loaded)
# -----------------------------------------


@app.route('/api/health', methods=['GET'])
def health():
    # NEW: Check if data is ready
    if food_df is None or ml_model_pipeline is None:
        return jsonify({"status": "loading", "message": "Server is initializing data, please wait..."}), 503
    return jsonify({"status": "ok", "message": "Server is ready."})


# ... (Signup, Login, Profile, Update Profile routes are unchanged) ...
@app.route('/api/signup', methods=['POST'])
def signup():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')
    if not username or not password:
        return jsonify({'error': 'Username and password required'}), 400
    if users_collection.find_one({"username": username}):
        return jsonify({'error': 'Username already exists'}), 409
    hashed_pw = bcrypt.generate_password_hash(password).decode('utf-8')
    user_doc = {
        "username": username,
        "password_hash": hashed_pw,
        "age": None, "height": None, "weight": None, "gender": None,
        "activity_level": None, "dietary_preference": None,
        "chronic_disease": None, "disliked_foods": "", "category_preference": ""
    }
    users_collection.insert_one(user_doc)
    return jsonify({'message': 'User created successfully'}), 201

@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')
    if not username or not password:
        return jsonify({'error': 'Username and password required'}), 400
    user = users_collection.find_one({"username": username})
    if user and bcrypt.check_password_hash(user['password_hash'], password):
        try:
            ist_tz = timezone(timedelta(hours=5, minutes=30))
            timestamp_ist = datetime.now(ist_tz).isoformat()
            login_record = {
                "username": username, "timestamp": timestamp_ist,
                "ip_address": request.remote_addr, "user_agent": request.user_agent.string
            }
            login_history_collection.insert_one(login_record)
        except Exception as e:
            print(f"Warning: Failed to record login history for {username}: {e}")
        access_token = create_access_token(identity=username)
        return jsonify({
            "access_token": access_token,
            "username": user.get("username"),
            "fullName": user.get("username"),
        }), 200
    return jsonify({'error': 'Invalid credentials'}), 401

@app.route('/api/profile', methods=['GET'])
@jwt_required()
def profile():
    username = get_jwt_identity()
    user = users_collection.find_one({"username": username}, {"password_hash": 0, "_id": 0})
    if not user:
        return jsonify({"error": "User not found"}), 404
    user_data = {
        "username": user.get("username"), "fullName": user.get("username"),
        "age": user.get("age"), "height": user.get("height"), "weight": user.get("weight"),
        "gender": user.get("gender"), "activity_level": user.get("activity_level"),
        "dietary_preference": user.get("dietary_preference"),
        "chronic_disease": user.get("chronic_disease"),
        "disliked_foods": user.get("disliked_foods"),
        "category_preference": user.get("category_preference"),
    }
    return jsonify(user_data), 200

@app.route('/api/update_profile', methods=['POST'])
@jwt_required()
def update_profile():
    current_username = get_jwt_identity()
    user = users_collection.find_one({"username": current_username})
    if not user:
        return jsonify({"error": "User not found"}), 404
    data = request.get_json()
    updates = {}
    if 'fullName' in data and data.get('fullName'):
        updates['username'] = data.get('fullName')
    if 'Age' in data: updates['age'] = data.get('Age')
    if 'Height_cm' in data: updates['height'] = data.get('Height_cm')
    if 'Weight_kg' in data: updates['weight'] = data.get('Weight_kg')
    if 'Gender' in data: updates['gender'] = data.get('Gender')
    if 'Activity_Level' in data: updates['activity_level'] = data.get('Activity_Level')
    if 'Dietary_Habits' in data: updates['dietary_preference'] = data.get('Dietary_Habits')
    chronic_diseases = data.get('Chronic_Disease')
    if isinstance(chronic_diseases, list):
        if "None" in chronic_diseases or not chronic_diseases: updates['chronic_disease'] = "None"
        else: updates['chronic_disease'] = ",".join([d for d in chronic_diseases if d != "None"])
    elif isinstance(chronic_diseases, str): updates['chronic_disease'] = chronic_diseases
    disliked_foods = data.get('Disliked_Foods')
    if isinstance(disliked_foods, list): updates['disliked_foods'] = ",".join(disliked_foods)
    elif isinstance(disliked_foods, str): updates['disliked_foods'] = disliked_foods
    category_preference = data.get('Category_Preference')
    if isinstance(category_preference, list): updates['category_preference'] = ",".join([str(c) for c in category_preference])
    elif isinstance(category_preference, str): updates['category_preference'] = category_preference
    try:
        users_collection.update_one({"username": current_username}, {"$set": updates})
        if 'username' in updates:
            new_access_token = create_access_token(identity=updates['username'])
            return jsonify({"message": "Profile updated successfully. New token issued.", "access_token": new_access_token}), 200
        return jsonify({"message": "Profile updated successfully"}), 200
    except Exception as e:
        return jsonify({"error": f"Failed to update profile: {str(e)}"}), 500


# Plan generation endpoint (5-day)
@app.route('/api/plan', methods=['POST'])
@jwt_required()
def api_plan():
    # --- NEW: Check if data is ready ---
    if food_df is None or ml_model_pipeline is None:
         return jsonify({"error": "Server is initializing data, please wait a moment and try again."}), 503
         
    try:
        username = get_jwt_identity()
        user = users_collection.find_one({"username": username})
        if not user:
            return jsonify({"error": "User not found"}), 404

        required_fields = ['age', 'height', 'weight', 'gender', 'activity_level', 'dietary_preference']
        if not all(user.get(field) for field in required_fields):
            return jsonify({"error": "User profile is incomplete. Please update your profile."}), 400

        user_input_data = {
            "Age": user.get('age'), "Gender": user.get('gender'),
            "Height_cm": user.get('height'), "Weight_kg": user.get('weight'),
            "Activity_Level": user.get('activity_level'),
            "Chronic_Disease": user.get('chronic_disease') or "None",
            "Dietary_Habits": user.get('dietary_preference') or "Regular",
            "Disliked_Foods": [food.strip() for food in (user.get('disliked_foods') or "").split(',') if food.strip()],
            "Category_Preference": [cat.strip() for cat in (user.get('category_preference') or "All").split(',') if cat.strip()] or ["All"]
        }

        five_day_plan = []
        daily_targets = {}

        for day in range(1, 6):
            # We pass the global variables to the generator
            plan, targets, _, totals = generate_hybrid_plan(user_input_data, ml_model_pipeline, food_df)

            if not plan or all(not v for v in plan.values()):
                return jsonify({"error": f"Could not generate a full 5-day plan. Failed on Day {day}. Check restrictions."}), 400
            if day == 1:
                daily_targets = targets
            five_day_plan.append({"day": day, "meals": plan, "totals": totals})

        ist_tz = timezone(timedelta(hours=5, minutes=30))
        timestamp_ist = datetime.now(ist_tz).isoformat()

        history_doc = {
            "username": username, "generated_at": timestamp_ist,
            "five_day_plan": five_day_plan, "targets": daily_targets,
        }
        history_collection.insert_one(history_doc)
        return jsonify({"five_day_plan": five_day_plan, "targets": daily_targets}), 200

    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e), "trace": traceback.format_exc()}), 500


# Swap item endpoint
@app.route('/api/swap_item', methods=['POST'])
@jwt_required()
def swap_item():
    # --- NEW: Check if data is ready ---
    if food_df is None or ml_model_pipeline is None:
         return jsonify({"error": "Server is initializing data, please wait a moment and try again."}), 503

    try:
        username = get_jwt_identity()
        user = users_collection.find_one({"username": username})
        if not user:
            return jsonify({"error": "User not found"}), 404

        user_input_data = {
            "Age": user.get('age'), "Gender": user.get('gender'),
            "Height_cm": user.get('height'), "Weight_kg": user.get('weight'),
            "Activity_Level": user.get('activity_level'),
            "Chronic_Disease": user.get('chronic_disease') or "None",
            "Dietary_Habits": user.get('dietary_preference') or "Regular",
            "Disliked_Foods": [food.strip() for food in (user.get('disliked_foods') or "").split(',') if food.strip()],
            "Category_Preference": [cat.strip() for cat in (user.get('category_preference') or "All").split(',') if cat.strip()] or ["All"]
        }

        inp = pd.DataFrame([user_input_data])
        inp["BMR"] = inp.apply(calculate_bmr_for_model, axis=1)
        preds = ml_model_pipeline.predict(inp)[0]
        daily_targets = {"calories": float(preds[0]), "protein_g": float(preds[1]), "carbs_g": float(preds[2]), "fat_g": float(preds[3])}

        data = request.get_json()
        meal_name = data.get('meal_name')
        part_name = data.get('part_name')
        used_indices = data.get('used_indices', [])

        if not meal_name or not part_name:
            return jsonify({"error": "meal_name and part_name are required."}), 400
        if meal_name not in AdvancedMealPlanner.MEAL_PART_CONFIG or part_name not in AdvancedMealPlanner.MEAL_PART_CONFIG[meal_name]:
            return jsonify({"error": f"Invalid meal/part combination: {meal_name}/{part_name}"}), 400

        part_config = AdvancedMealPlanner.MEAL_PART_CONFIG[meal_name][part_name]
        meal_targets = {k: daily_targets.get(k, 0.0) * AdvancedMealPlanner.MEAL_RATIOS[meal_name] for k in daily_targets}
        weights = part_config['weights']
        pool_cats = part_config['pool_cats']
        pool_fallbacks = part_config['pool_fallbacks']
        pref_cats = user_input_data.get('Category_Preference', [])

        planner = AdvancedMealPlanner(food_df) # <-- Use global food_df
        available_pool, _ = planner.apply_restrictions(user_input_data, daily_targets)

        part_pool = available_pool[available_pool['category'].isin(pool_cats)]
        new_item = planner._find_best_food(part_pool, meal_targets, weights, set(used_indices), pref_cats, user_input_data)

        if new_item is None and pool_fallbacks:
            part_pool_fallback = available_pool[available_pool['category'].isin(pool_fallbacks)]
            new_item = planner._find_best_food(part_pool_fallback, meal_targets, weights, set(used_indices), pref_cats, user_input_data)

        if new_item is None:
            remaining_pool = available_pool[~available_pool['orig_index'].isin(used_indices)]
            if not remaining_pool.empty:
                new_item = planner._find_best_food(remaining_pool, meal_targets, weights, set(used_indices), pref_cats, user_input_data)

        if new_item is None:
            return jsonify({"error": f"No suitable replacement found for {meal_name} - {part_name}"}), 400

        return jsonify({
            "meal_name": meal_name, "part_name": part_name,
            "new_item": _series_to_plain_dict(new_item),
        }), 200

    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e), "trace": traceback.format_exc()}), 500


# ... (get_generated_history, clear_generated_history, get_login_history, test_db routes are unchanged) ...
@app.route('/api/get_generated_history', methods=['GET'])
@jwt_required()
def get_generated_history():
    username = get_jwt_identity()
    docs = list(history_collection.find(
        {"username": username}, {"_id": 0}
    ).sort("generated_at", -1))
    return jsonify(docs), 200

@app.route('/api/clear_generated_history', methods=['DELETE'])
@jwt_required()
def clear_generated_history():
    username = get_jwt_identity()
    result = history_collection.delete_many({"username": username})
    return jsonify({"deleted_count": result.deleted_count}), 200

@app.route('/api/get_login_history', methods=['GET'])
@jwt_required()
def get_login_history():
    username = get_jwt_identity()
    docs = list(login_history_collection.find(
        {"username": username}, {"_id": 0, "username": 0}
    ).sort("timestamp", -1).limit(20))
    return jsonify(docs), 200

@app.route('/api/test_db', methods=['GET'])
def test_db():
    try:
        users_collection.database.command('ping')
        return jsonify({"message": "MongoDB Connected ✅"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# -----------------------------------------
# Run server (with Gunicorn/Render fix)
# -----------------------------------------

if __name__ == '__main__':
    # This block runs when you execute `python app.py`
    print("Starting in development mode...")
    initialize_data() # Load data immediately
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=True)
else:
    # This block runs when Gunicorn imports the file
    print("Starting in production mode (Gunicorn)...")
    # Start loading data in a background thread
    Thread(target=initialize_data).start()