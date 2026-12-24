"""Keeps the default test run away from any database named in a local .env file."""

import os

# load_dotenv() never overrides a variable that is already set, even to an empty string.
os.environ["DATABASE_URL"] = ""
