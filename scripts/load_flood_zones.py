"""
Load one county's FEMA flood zones into PostGIS.

Usage:
    python scripts/load_flood_zones.py [--dfirm 48209C]

The DFIRM ID is FEMA's name for a flood map: usually the county FIPS code plus "C".
The default is Hays County, Texas. Running it again replaces the county's old data.
"""

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.adapters.db import get_engine
from app.adapters.flood_zones import replace_flood_zones
from app.adapters.nfhl import fetch_flood_features


def main() -> None:
    parser = argparse.ArgumentParser(description="Load FEMA flood zones for one county")
    parser.add_argument("--dfirm", default="48209C", help="FEMA DFIRM ID (default: Hays County)")
    dfirm_id = parser.parse_args().dfirm

    engine = get_engine()
    if engine is None:
        sys.exit("DATABASE_URL is not set. Copy .env.example to .env first.")

    print(f"Downloading flood zones for {dfirm_id} from FEMA...")
    features = list(fetch_flood_features(dfirm_id))
    if not features:
        sys.exit(f"FEMA has no flood zones for {dfirm_id}. Check the ID.")
    with engine.begin() as connection:
        count = replace_flood_zones(connection, dfirm_id, features)
    print(f"Loaded {count} flood hazard areas.")


if __name__ == "__main__":
    main()
