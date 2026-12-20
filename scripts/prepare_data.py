import glob
import json
import os
import pandas as pd
import numpy as np

GTC_TO_GTCO2 = 3.664
OWID_URLS = [
    "https://catalog.ourworldindata.org/garden/emissions/2026-11-10/owid_co2/owid_co2.csv",
    "https://raw.githubusercontent.com/owid/co2-data/master/owid-co2-data.csv",
]


def load_gcb_planetary(raw_dir: str) -> list[dict]:
    matches = sorted(glob.glob(os.path.join(raw_dir, "Global_Carbon_Budget*.xlsx")))
    if not matches:
        raise FileNotFoundError(
            "Place Global_Carbon_Budget_2026v1.1.xlsx inside data/raw/ "
            "(download from https://meta.icos-cp.eu/objects/GCFsrGBkZ3KHniYKBJtdnRRL)."
        )

    xlsx_path = matches[-1]
    sheet_name = "Global Carbon Budget"
    preview = pd.read_excel(xlsx_path, sheet_name=sheet_name, header=None, nrows=40)

    header_idx = None
    for idx, row in preview.iterrows():
        first_cell = str(row.iloc[0]).strip().lower()
        if first_cell == "year":
            header_idx = idx
            break
    if header_idx is None:
        raise ValueError(f"Could not locate 'Year' header row in sheet '{sheet_name}'.")

    df = pd.read_excel(xlsx_path, sheet_name=sheet_name, header=header_idx)
    df.columns = [str(c).strip().lower() for c in df.columns]

    def find_col(keywords: list[str]) -> str:
        for col in df.columns:
            if all(k in col for k in keywords):
                return col
        raise KeyError(f"Missing column matching {keywords}. Found: {list(df.columns)}")

    col_year = find_col(["year"])
    col_fossil = find_col(["fossil"])
    col_luc = find_col(["land-use"])
    col_atm = find_col(["atmospheric"])
    col_ocean = find_col(["ocean"])
    col_land = find_col(["land", "sink"])
    col_cement = find_col(["cement"])
    col_imb = find_col(["imbalance"])

    df = df[pd.to_numeric(df[col_year], errors="coerce").notna()].copy()
    df[col_year] = df[col_year].astype(int)
    df = df[(df[col_year] >= 1959) & (df[col_year] <= 2025)].sort_values(col_year)

    records = []
    for _, r in df.iterrows():
        fossil = float(r[col_fossil]) * GTC_TO_GTCO2
        luc = float(r[col_luc]) * GTC_TO_GTCO2
        atm = float(r[col_atm]) * GTC_TO_GTCO2
        ocean = float(r[col_ocean]) * GTC_TO_GTCO2
        land = float(r[col_land]) * GTC_TO_GTCO2
        cement = 0.0 if pd.isna(r[col_cement]) else float(r[col_cement]) * GTC_TO_GTCO2
        imbalance = 0.0 if pd.isna(r[col_imb]) else float(r[col_imb]) * GTC_TO_GTCO2

        total_sources = fossil + luc
        total_sinks = ocean + land + cement
        sar = total_sinks / total_sources if total_sources > 0 else None

        records.append({
            "year": int(r[col_year]),
            "fossil": round(fossil, 3),
            "luc": round(luc, 3),
            "atm": round(atm, 3),
            "ocean": round(ocean, 3),
            "land": round(land, 3),
            "cement": round(cement, 3),
            "imbalance": round(imbalance, 3),
            "total_sources": round(total_sources, 3),
            "total_sinks": round(total_sinks, 3),
            "sink_absorption_ratio": round(sar, 4) if sar is not None else None,
        })
    return records


def load_owid_national(raw_dir: str) -> tuple[list[dict], list[dict]]:
    local_csv = os.path.join(raw_dir, "owid_co2.csv")
    df = None
    if os.path.exists(local_csv):
        df = pd.read_csv(local_csv)
    else:
        for url in OWID_URLS:
            try:
                df = pd.read_csv(
                    url, storage_options={"User-Agent": "CarbonLedgerPrep/1.0"}
                )
                df.to_csv(local_csv, index=False)
                break
            except Exception:
                continue
    if df is None:
        raise RuntimeError("Failed to download OWID CO2 CSV. Place it at data/raw/owid_co2.csv.")

    # Drop OWID aggregates (only 3-letter ISO country codes)
    df = df[df["iso_code"].notna()].copy()
    df["iso_code"] = df["iso_code"].astype(str)
    df = df[(df["iso_code"].str.len() == 3) & (~df["iso_code"].str.startswith("OWID"))]
    df = df[(df["year"] >= 1959) & (df["year"] <= 2025)]

    # Keep the top 24 emitters by latest-year CO2
    latest_year = int(df["year"].max())
    top_isos = (
        df[df["year"] == latest_year]
        .sort_values("co2", ascending=False)
        .head(24)["iso_code"]
        .tolist()
    )
    df = df[df["iso_code"].isin(top_isos)].copy()

    def num_or_none(val):
        if pd.isna(val) or np.isinf(val):
            return None
        return round(float(val), 3)

    countries = (
        df[["iso_code", "country"]]
        .drop_duplicates()
        .sort_values("country")
        .rename(columns={"iso_code": "iso", "country": "name"})
        .to_dict(orient="records")
    )

    panel = []
    for _, r in df.sort_values(["year", "iso_code"]).iterrows():
        co2 = r.get("co2")
        cons = r.get("consumption_co2")
        net_trade = None
        if pd.notna(cons) and pd.notna(co2):
            net_trade = float(cons) - float(co2)
        elif pd.notna(r.get("trade_co2")):
            net_trade = float(r.get("trade_co2"))

        share_ann = r.get("share_global_co2")
        share_cum = r.get("share_global_cumulative_co2")
        resp_ratio = None
        if pd.notna(share_ann) and pd.notna(share_cum) and float(share_ann) > 0:
            resp_ratio = float(share_cum) / float(share_ann)

        cement_other = 0.0
        for col in ("cement_co2", "flaring_co2", "other_industry_co2"):
            if pd.notna(r.get(col)):
                cement_other += float(r.get(col))

        panel.append({
            "year": int(r["year"]),
            "iso": r["iso_code"],
            "name": r["country"],
            "co2": num_or_none(co2),
            "co2_per_capita": num_or_none(r.get("co2_per_capita")),
            "coal": num_or_none(r.get("coal_co2")),
            "oil": num_or_none(r.get("oil_co2")),
            "gas": num_or_none(r.get("gas_co2")),
            "cement_other": round(cement_other, 3),
            "luc": num_or_none(r.get("land_use_change_co2")),
            "consumption_co2": num_or_none(cons),
            "net_trade_co2": round(net_trade, 3) if net_trade is not None else None,
            "cumulative_co2": num_or_none(r.get("cumulative_co2")),
            "responsibility_ratio": round(resp_ratio, 3) if resp_ratio is not None else None,
        })

    return countries, panel


def main():
    raw_dir = "data/raw"
    out_path = "public/data/carbon_ledger.json"
    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    planetary = load_gcb_planetary(raw_dir)
    countries, national = load_owid_national(raw_dir)

    payload = {
        "meta": {
            "source_planetary": "Global Carbon Budget 2026 (Friedlingstein et al., 2026)",
            "source_national": "Global Carbon Budget 2026 via Our World in Data",
            "units_planetary": "GtCO2/yr",
            "units_national": "MtCO2/yr",
            "year_min": planetary[0]["year"],
            "year_max": planetary[-1]["year"],
        },
        "planetary": planetary,
        "countries": countries,
        "national": national,
    }

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))
    print(f"Wrote {out_path} ({os.path.getsize(out_path) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
