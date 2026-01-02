# Backend/db_config.py

from pymongo import MongoClient
from dotenv import load_dotenv
import os

load_dotenv()  # loads .env file variables

MONGO_URI = os.getenv("MONGO_URI", "mongodb+srv://newone:thecap@cluster0.q0wmpez.mongodb.net/?appName=Cluster0")
client = MongoClient(MONGO_URI)

# Choose or create a database
db = client["capstone_meal_planner"]

# Collections (tables equivalent)
users_collection = db["users"]
history_collection = db["food_history"]
login_history_collection = db["login_history"] # <-- Added this line