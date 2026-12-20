import React, { useMemo, useState } from "react";
import * as d3 from "d3";
import { NationalRecord, SortKey } from "../types";
import { PALETTE } from "../palette";
import { useDimensions } from "../hooks/useDimensions";

interface Props {
  records: NationalRecord[];
  yearRange: [number, number];
  sortKey: SortKey;
  onSortChange: (key: SortKey) => void;
}

interface AggRow {
  iso: string;
  name: string;
  co2: number;
  co2_per_capita: number;
  coal_share: number;
  oil_share: number;
  gas_share: number;
  cement_share: number;
  luc_share: number;
  raw_luc: number;
  net_trade_co2: number | null;
  responsibility_ratio: number | null;
}

const FUEL_KEYS = [
  { key: "coal_share", label: "Coal", color: PALETTE.fuel.coal },
  { key: "oil_share", label: "Oil", color: PALETTE.fuel.oil },
  { key: "gas_share", label: "Gas", color: PALETTE.fuel.gas },
  { key: "cement_share", label: "Cement/Other", color: PALETTE.fuel.cement_other },
  { key: "luc_share", label: "Land-Use (+)", color: PALETTE.fuel.luc },
] as const;

export const NationalMatrix: React.FC<Props> = ({
  records,
  yearRange,
  sortKey,
  onSortChange,
}) => {
  const { ref, width, height } = useDimensions();
  const [pinnedIso, setPinnedIso] = useState<string | null>(null);
  const [hoveredRow, setHoveredRow] = useState<AggRow | null>(null);

  const rows: AggRow[] = useMemo(() => {
    const filtered = records.filter(
      (r) => r.year >= yearRange[0] && r.year <= yearRange[1]
    );
    const grouped = d3.group(filtered, (d) => d.iso);
    const agg: AggRow[] = [];

    for (const [iso, items] of grouped.entries()) {
      const meanOrZero = (fn: (d: NationalRecord) => number | null) => {
        const vals = items.map(fn).filter((v): v is number => v !== null);
        return vals.length ? d3.mean(vals) ?? 0 : 0;
      };
      const meanOrNull = (fn: (d: NationalRecord) => number | null) => {
        const vals = items.map(fn).filter((v): v is number => v !== null);
        return vals.length ? d3.mean(vals) ?? null : null;
      };

      const co2 = meanOrZero((d) => d.co2);
      const coal = meanOrZero((d) => d.coal);
      const oil = meanOrZero((d) => d.oil);
      const gas = meanOrZero((d) => d.gas);
      const cement = meanOrZero((d) => d.cement_other);
      const rawLuc = meanOrZero((d) => d.luc);
      const posLuc = Math.max(0, rawLuc);

      const denom = coal + oil + gas + cement + posLuc || 1;
      agg.push({
        iso,
        name: items[0].name,
        co2,
        co2_per_capita: meanOrZero((d) => d.co2_per_capita),
        coal_share: coal / denom,
        oil_share: oil / denom,
        gas_share: gas / denom,
        cement_share: cement / denom,
        luc_share: posLuc / denom,
        raw_luc: rawLuc,
        net_trade_co2: meanOrNull((d) => d.net_trade_co2),
        responsibility_ratio: meanOrNull((d) => d.responsibility_ratio),
      });
    }

    const top12 = agg.sort((a, b) => b.co2 - a.co2).slice(0, 12);

    return [...top12].sort((a, b) => {
      const av = a[sortKey] ?? -Infinity;
      const bv = b[sortKey] ?? -Infinity;
      return bv - av;
    });
  }, [records, yearRange, sortKey]);

  const layout = useMemo(() => {
    const padX = 12;
    const colName = 124;
    const colCo2 = 72;
    const colPerCap = 66;
    const colResp = 66;
    const gap = 20;
    const remaining = Math.max(
      240,
      width - padX * 2 - colName - colCo2 - colPerCap - colResp - gap * 2
    );
    const fuelW = Math.floor(remaining * 0.5);
    const tradeW = Math.floor(remaining * 0.5);

    return {
      xName: padX,
      xCo2: padX + colName,
      xPerCap: padX + colName + colCo2,
      xFuel: padX + colName + colCo2 + colPerCap + gap,
      fuelW,
      xTrade: padX + colName + colCo2 + colPerCap + gap + fuelW + gap,
      tradeW,
      xResp: padX + colName + colCo2 + colPerCap + gap + fuelW + gap + tradeW + 10,
    };
  }, [width]);

  const maxTradeAbs = useMemo(() => {
    const vals = rows
      .map((r) => r.net_trade_co2)
      .filter((v): v is number => v !== null)
      .map((v) => Math.abs(v));
    return Math.max(200, Math.ceil((d3.max(vals) ?? 1000) / 200) * 200);
  }, [rows]);

  const tradeScale = useMemo(
    () =>
      d3
        .scaleLinear()
        .domain([-maxTradeAbs, maxTradeAbs])
        .range([0, layout.tradeW]),
    [maxTradeAbs, layout.tradeW]
  );

  const headerH = 30;
  const footerH = 22;
  const availH = Math.max(120, height - headerH - footerH);
  const rowH = Math.min(28, availH / Math.max(1, rows.length));
  const barH = Math.max(10, rowH * 0.62);

  const formatMt = (v: number) =>
    Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)} Gt` : `${Math.round(v)} Mt`;

  const sortBtn = (key: SortKey, label: string) => (
    <button
      type="button"
      className={`sort-chip ${sortKey === key ? "active" : ""}`}
      onClick={() => onSortChange(key)}
    >
      {label} {sortKey === key ? "↓" : ""}
    </button>
  );

  return (
    <section className="panel">
      <div className="panel-header">
        <div className="header-left">
          <h2>
            2. Top 12 Emitters: Source Mix &amp; Carbon Trade Leakage ({yearRange[0]}–{yearRange[1]} Mean)
          </h2>
          <div className="fuel-legend">
            {FUEL_KEYS.map((f) => (
              <span key={f.key} className="legend-item">
                <i style={{ background: f.color }} />
                {f.label}
              </span>
            ))}
          </div>
        </div>
        <div className="sort-bar">
          <span className="sort-label">Sort:</span>
          {sortBtn("co2", "Total CO₂")}
          {sortBtn("co2_per_capita", "Per Capita")}
          {sortBtn("coal_share", "Coal %")}
          {sortBtn("net_trade_co2", "Trade Leakage")}
          {sortBtn("responsibility_ratio", "Hist. Ratio")}
        </div>
      </div>

      <div className="chart-body" ref={ref}>
        {width > 0 && height > 0 && (
          <svg width={width} height={height}>
            <g className="matrix-col-headers" transform="translate(0, 16)">
              <text x={layout.xName}>Country</text>
              <text x={layout.xCo2 + 58} textAnchor="end">
                Territorial
              </text>
              <text x={layout.xPerCap + 52} textAnchor="end">
                t / cap
              </text>
              <text x={layout.xFuel}>100% Emission Source Mix</text>
              <text
                x={layout.xTrade + layout.tradeW / 2}
                textAnchor="middle"
              >
                ← Exporter | Net Trade CO₂ (MtCO₂/yr) | Importer →
              </text>
              <text x={layout.xResp + 48} textAnchor="end">
                Cum/Ann
              </text>
            </g>

            <line
              x1={layout.xTrade + tradeScale(0)}
              x2={layout.xTrade + tradeScale(0)}
              y1={headerH - 4}
              y2={headerH + rows.length * rowH}
              stroke={PALETTE.zeroLine}
              strokeWidth={1.2}
            />

            {rows.map((r, i) => {
              const y = headerH + i * rowH;
              const isPinned = pinnedIso === r.iso;
              const isDimmed = pinnedIso !== null && !isPinned;

              let accX = 0;
              const segments = FUEL_KEYS.map((fk) => {
                const val = r[fk.key];
                const seg = { x: accX, w: val * layout.fuelW, color: fk.color };
                accX += seg.w;
                return seg;
              });

              const tradeVal = r.net_trade_co2;
              const zeroX = tradeScale(0);
              const tradeBarX =
                tradeVal !== null ? Math.min(zeroX, tradeScale(tradeVal)) : 0;
              const tradeBarW =
                tradeVal !== null ? Math.abs(tradeScale(tradeVal) - zeroX) : 0;

              return (
                <g
                  key={r.iso}
                  transform={`translate(0, ${y})`}
                  opacity={isDimmed ? 0.35 : 1}
                  style={{ cursor: "pointer", transition: "opacity 120ms ease" }}
                  onClick={() => setPinnedIso(isPinned ? null : r.iso)}
                  onMouseEnter={() => setHoveredRow(r)}
                  onMouseLeave={() => setHoveredRow(null)}
                >
                  <rect
                    x={4}
                    y={0}
                    width={width - 8}
                    height={rowH}
                    fill={
                      isPinned
                        ? "#eff6ff"
                        : hoveredRow?.iso === r.iso
                        ? "#f8fafc"
                        : "transparent"
                    }
                    rx={3}
                  />

                  <text
                    x={layout.xName}
                    y={rowH / 2}
                    dy="0.35em"
                    className="row-country"
                  >
                    {r.name}
                  </text>

                  <text
                    x={layout.xCo2 + 58}
                    y={rowH / 2}
                    dy="0.35em"
                    textAnchor="end"
                    className="row-num"
                  >
                    {formatMt(r.co2)}
                  </text>

                  <text
                    x={layout.xPerCap + 52}
                    y={rowH / 2}
                    dy="0.35em"
                    textAnchor="end"
                    className="row-num"
                  >
                    {r.co2_per_capita.toFixed(1)}
                  </text>

                  <g transform={`translate(${layout.xFuel}, ${(rowH - barH) / 2})`}>
                    {segments.map((s, idx) => (
                      <rect
                        key={idx}
                        x={s.x}
                        y={0}
                        width={Math.max(0, s.w - 0.6)}
                        height={barH}
                        fill={s.color}
                      />
                    ))}
                  </g>

                  <g transform={`translate(${layout.xTrade}, ${(rowH - barH) / 2})`}>
                    {tradeVal !== null ? (
                      <>
                        <rect
                          x={tradeBarX}
                          y={0}
                          width={Math.max(1.5, tradeBarW)}
                          height={barH}
                          fill={tradeVal >= 0 ? PALETTE.importer : PALETTE.exporter}
                          rx={1}
                        />
                        <text
                          x={
                            tradeVal >= 0
                              ? tradeBarX + tradeBarW + 4
                              : tradeBarX - 4
                          }
                          y={barH / 2}
                          dy="0.35em"
                          textAnchor={tradeVal >= 0 ? "start" : "end"}
                          className="bar-val"
                        >
                          {tradeVal >= 0 ? "+" : ""}
                          {Math.round(tradeVal)}
                        </text>
                      </>
                    ) : (
                      <text
                        x={layout.tradeW / 2}
                        y={barH / 2}
                        dy="0.35em"
                        textAnchor="middle"
                        className="missing-label"
                      >
                        No trade data (starts 1990)
                      </text>
                    )}
                  </g>

                  <text
                    x={layout.xResp + 48}
                    y={rowH / 2}
                    dy="0.35em"
                    textAnchor="end"
                    className="row-num"
                  >
                    {r.responsibility_ratio !== null
                      ? `${r.responsibility_ratio.toFixed(1)}×`
                      : "—"}
                  </text>
                </g>
              );
            })}

            <g transform={`translate(${layout.xTrade}, ${headerH + rows.length * rowH + 4})`}>
              {[-maxTradeAbs, -maxTradeAbs / 2, 0, maxTradeAbs / 2, maxTradeAbs].map((t) => (
                <text
                  key={t}
                  x={tradeScale(t)}
                  y={11}
                  textAnchor="middle"
                  className="axis-label"
                >
                  {t > 0 ? `+${t}` : t}
                </text>
              ))}
            </g>
          </svg>
        )}

      </div>

      <div className="hover-readout">
        {hoveredRow ? (
          <>
            <strong>{hoveredRow.name}</strong> • Coal {(hoveredRow.coal_share * 100).toFixed(0)}% |
            Oil {(hoveredRow.oil_share * 100).toFixed(0)}% | Gas{" "}
            {(hoveredRow.gas_share * 100).toFixed(0)}% | Net LUC{" "}
            {hoveredRow.raw_luc >= 0 ? "+" : ""}
            {Math.round(hoveredRow.raw_luc)} Mt •{" "}
            {hoveredRow.net_trade_co2 !== null
              ? `Net Trade: ${hoveredRow.net_trade_co2 >= 0 ? "+" : ""}${Math.round(
                  hoveredRow.net_trade_co2
                )} MtCO₂/yr`
              : "Consumption/trade accounting unavailable in brushed period"}
          </>
        ) : (
          <span>
            Click any country row to isolate/unpin • Cum/Ann = Share of global cumulative CO₂ ÷
            Share of current annual CO₂
            {yearRange[0] < 1990 && yearRange[1] >= 1990 && (
              <span className="trade-note">
                {" "}• Net Trade averages cover 1990–{yearRange[1]} only (trade data begins 1990)
              </span>
            )}
          </span>
        )}
      </div>
    </section>
  );
};
