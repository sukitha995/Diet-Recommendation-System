# -----------------------------------------
# preprocess_data.py
#
# RUN THIS FILE ONCE to combine all your
# CSVs into one fast, clean Parquet file.
# -----------------------------------------
import os
import pandas as pd
import re

print("Starting data pre-processing...")

# --- Define constants ---
DATA_DIR = os.path.dirname(os.path.abspath(__file__))
FOOD_FILES = [os.path.join(DATA_DIR, f"FOOD-DATA-GROUP{i}.csv") for i in range(1, 7)]
OUTPUT_PATH = os.path.join(DATA_DIR, "processed_food_data.parquet")

# --- Copy helper functions ---
# (We copy these here so this script can run independently)
IMPRACTICAL_FOOD_KEYWORDS = [
    'raw', 'uncooked', 'powder', 'flour', 'dry', 'mix', 'base', 'extract',
    'concentrate', 'bran', 'oil', 'seed', 'spice', 'herb', 'flavoring', 'additive',
    'coloring', 'thickener', 'emulsifier', 'ingredient', 'component'
]
UNHEALTHY_FOOD_KEYWORDS = [
    'burger', 'pizza', 'fries', 'fried', 'chip', 'chips', 'nachos', 'donut', 'cookie', 'cake',
    'bacon', 'candy', 'ice cream', 'sausage', 'mcdonald', 'whopper', 'ramen', 'instant',
    'hot dog', 'onion rings', 'processed', 'junk food', 'fast food'
]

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

def clean_food_name(raw: str) -> str:
    s = str(raw or "").strip()
    s = re.sub(r"\(.?\)|\[.?\]", "", s)
    s = re.sub(r"\bper\s*\d+\w*\b", "", s, flags=re.IGNORECASE)
    s = re.sub(r"[_\-]{1,}", " ", s)
    s = re.sub(r"\s{2,}", " ", s)
    s = s.strip()
    return s.title() if s else str(raw).strip().title()

def normalize_columns(df: pd.DataFrame) -> pd.DataFrame:
    canonical_map = {
        'food_item': ['food item', 'food', 'name', 'food_name', 'item'],
        'calories': ['calories', 'kcal', 'energy', 'cal', 'caloric value'],
        'protein_g': ['protein', 'protein_g', 'protein (g)'],
        'carbs_g': ['carb', 'carbs', 'carbohydrates', 'carbs_g', 'carbohydrates'],
        'fat_g': ['fat', 'total fat', 'fat_g'],
        'sodium_mg': ['sodium', 'sodium_mg', 'salt'],
        'sugar_g': ['sugar', 'sugar_g', 'sugars'],
        'fiber_g': ['fiber', 'fibre', 'dietary fiber'],
        'saturated_fats_g': ['saturated fat', 'saturated_fat_g', 'sat fat (g)', 'saturated_fats'],
        'Cholesterol': ['cholesterol'],
        'Potassium': ['potassium'],
        'Iron': ['iron'],
    }
    mapping = {}
    current_cols_lower = {col.lower().replace("_", " ").strip(): col for col in df.columns}
    for canon, pats in canonical_map.items():
        for p in [canon] + pats:
            p_lower = p.lower().replace("_", " ").strip()
            if p_lower in current_cols_lower:
                mapping[current_cols_lower[p_lower]] = canon
                break
    for canon, pats in canonical_map.items():
        if canon in mapping.values():
            continue
        for col in df.columns:
            if col in mapping:
                continue
            low = col.lower().replace("_", " ").strip()
            for p in pats:
                p_lower = p.lower().replace("_", " ").strip()
                if p_lower == low:
                    mapping[col] = canon
                    break
            if col in mapping:
                break
    return df.rename(columns=mapping)

def advanced_categorize(item: str) -> str:
    s = str(item).lower()
    if word_match_any(s, UNHEALTHY_FOOD_KEYWORDS):
        return "Unhealthy"
    if word_match_any(s, ['yogurt', 'milk', 'cheese', 'paneer', 'curd', 'butter', 'cream']):
        return "Dairy"
    if word_match_any(s, ['tofu', 'tempeh', 'lentil', 'bean', 'soy', 'edame', 'chickpea', 'egg', 'seitan']):
        return "Protein"
    if word_match_any(s, ['nut', 'almond', 'walnut', 'peanut', 'cashew', 'pistachio', 'chia', 'flax', 'seed']):
        return "Nuts_Seeds"
    if word_match_any(s, ['rice', 'bread', 'pasta', 'quinoa', 'oat', 'porridge', 'roti', 'noodle', 'bagel', 'cereal', 'potato']):
        return "Grains"
    if word_match_any(s, ['broccoli', 'spinach', 'carrot', 'salad', 'lettuce', 'tomato', 'cabbage', 'cauliflower', 'potato', 'onion', 'garlic', 'pepper', 'cucumber']):
        return "Vegetable"
    if word_match_any(s, ['apple', 'banana', 'orange', 'mango', 'berry', 'grape', 'melon', 'pineapple', 'kiwi', 'peach', 'pear']):
        return "Fruit"
    return "Other"

# --- Main processing logic ---
try:
    print(f"Loading {len(FOOD_FILES)} CSV files...")
    food_df_raw = pd.concat([pd.read_csv(f) for f in FOOD_FILES], ignore_index=True)
    food_df_raw = food_df_raw.reset_index(drop=True)
    print("All CSVs loaded.")

    print("Normalizing columns...")
    food_df = normalize_columns(food_df_raw)
    food_df = food_df.reset_index().rename(columns={"index": "orig_index"})

    required = ["food_item", "calories", "protein_g", "carbs_g", "fat_g"]
    for r in required:
        if r not in food_df.columns:
            raise KeyError(f"Required column '{r}' not found after normalization.")
    
    print("Cleaning numeric data...")
    num_cols = [
        "calories", "protein_g", "carbs_g", "fat_g", "sodium_mg", "sugar_g",
        "fiber_g", "saturated_fats_g", "Cholesterol", "Potassium", "Iron",
    ]
    for col in num_cols:
        if col not in food_df.columns:
            food_df[col] = 0.0
    for nc in num_cols:
        food_df[nc] = pd.to_numeric(food_df[nc], errors="coerce").fillna(0.0)

    print("Filtering impractical/low-calorie foods...")
    food_df = food_df[(food_df["calories"] > 5) & (food_df["calories"] < 750)].reset_index(drop=True)
    
    print("Cleaning food names...")
    food_df["clean_name"] = food_df["food_item"].apply(clean_food_name)
    
    print("Categorizing foods...")
    food_df["category"] = food_df["clean_name"].apply(advanced_categorize)
    
    # Add a filter for impractical keywords AFTER categorization
    print("Filtering impractical food keywords...")
    food_df = food_df[~food_df['clean_name'].str.lower().apply(lambda t: word_match_any(t, IMPRACTICAL_FOOD_KEYWORDS))]
    food_df = food_df[food_df['category'] != 'Unhealthy'].reset_index(drop=True)

    print(f"Processing complete. {len(food_df)} clean items.")
    
    print(f"Saving to {OUTPUT_PATH}...")
    food_df.to_parquet(OUTPUT_PATH, index=False)
    
    print("✅ Success! Your processed_food_data.parquet file is ready.")

except Exception as e:
    print(f"❌ Error during pre-processing: {e}")
    traceback.print_exc()