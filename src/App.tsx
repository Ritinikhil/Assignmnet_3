import { useEffect, useState } from "react";
import { CarbonLedgerData, SortKey } from "./types";
import { PlanetaryLedger } from "./components/PlanetaryLedger";
import { NationalMatrix } from "./components/NationalMatrix";

export default function App() {
  const [data, setData] = useState<CarbonLedgerData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [yearRange, setYearRange] = useState<[number, number]>([2015, 2024]);
  const [sortKey, setSortKey] = useState<SortKey>("co2");
  const [showImbalance, setShowImbalance] = useState(true);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/carbon_ledger.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: CarbonLedgerData) => {
        setData(json);
        setYearRange([Math.max(json.meta.year_min, 2015), json.meta.year_max]);
      })
      .catch((err) => setError(err.message));
  }, []);

  if (error) {
    return (
      <main className="status-screen">
        <p>Could not load dataset ({error}). Run <code>python scripts/prepare_data.py</code> first.</p>
      </main>
    );
  }

  if (!data) {
    return <main className="status-screen">Loading Global Carbon Ledger…</main>;
  }

  const { year_min: yearMin, year_max: yearMax } = data.meta;
  const isAll = yearRange[0] === yearMin && yearRange[1] === yearMax;
  const isMidWindow = yearRange[0] === 1990 && yearRange[1] === 2005;
  const isPostParis = yearRange[0] === Math.max(yearMin, 2015) && yearRange[1] === yearMax;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="title-block">
          <h1>The Global Carbon Ledger ({yearMin}–{yearMax})</h1>
          <p>Planetary Sources vs. Natural Sinks, National Fuel Mix &amp; Carbon Trade Leakage</p>
        </div>

        <div className="controls">
          <div className="preset-group">
            <button
              className={isAll ? "active" : ""}
              onClick={() => setYearRange([yearMin, yearMax])}
            >
              All ({yearMin}–{yearMax})
            </button>
            <button
              className={isMidWindow ? "active" : ""}
              onClick={() => setYearRange([1990, 2005])}
            >
              1990–2005
            </button>
            <button
              className={isPostParis ? "active" : ""}
              onClick={() => setYearRange([Math.max(yearMin, 2015), yearMax])}
            >
              Post-Paris (2015–{yearMax})
            </button>
          </div>
          <label className="toggle-control">
            <input
              type="checkbox"
              checked={showImbalance}
              onChange={(e) => setShowImbalance(e.target.checked)}
            />
            Uncertainty band
          </label>
        </div>
      </header>

      <main className="grid-main">
        <PlanetaryLedger
          data={data.planetary}
          yearRange={yearRange}
          onYearRangeChange={setYearRange}
          showImbalance={showImbalance}
        />
        <NationalMatrix
          records={data.national}
          yearRange={yearRange}
          sortKey={sortKey}
          onSortChange={setSortKey}
        />
      </main>

      <footer className="app-footer">
        <span>Data: Global Carbon Budget &amp; Our World in Data</span>
        <span>
          Planetary units: {data.meta.units_planetary} • National units: {data.meta.units_national}
        </span>
      </footer>
    </div>
  );
}
