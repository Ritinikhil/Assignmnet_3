import React, { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import { PlanetaryYear } from "../types";
import { PALETTE } from "../palette";
import { useDimensions } from "../hooks/useDimensions";

interface Props {
  data: PlanetaryYear[];
  yearRange: [number, number];
  onYearRangeChange: (range: [number, number]) => void;
  showImbalance: boolean;
}

const MILESTONES = [
  { year: 1973, label: "1973 Oil Shock" },
  { year: 1997, label: "1997 Kyoto" },
  { year: 2008, label: "2008 GFC" },
  { year: 2020, label: "2020 COVID" },
];

export const PlanetaryLedger: React.FC<Props> = ({
  data,
  yearRange,
  onYearRangeChange,
  showImbalance,
}) => {
  const { ref, width, height } = useDimensions();
  const brushRef = useRef<SVGGElement | null>(null);
  const [hoverYear, setHoverYear] = useState<number | null>(null);

  const margin = { top: 30, right: 114, bottom: 26, left: 52 };
  const innerW = Math.max(0, width - margin.left - margin.right);
  const innerH = Math.max(0, height - margin.top - margin.bottom);

  const xScale = useMemo(() => {
    const minY = data[0]?.year ?? 1959;
    const maxY = data[data.length - 1]?.year ?? 2024;
    return d3.scaleLinear().domain([minY, maxY]).range([0, innerW]);
  }, [data, innerW]);

  const yScale = useMemo(() => {
    const maxPos = d3.max(data, (d) => d.total_sources) ?? 45;
    const maxNeg = d3.max(data, (d) => d.total_sinks) ?? 25;
    return d3
      .scaleLinear()
      .domain([-(Math.ceil(maxNeg / 10) * 10), Math.ceil(maxPos / 10) * 10])
      .range([innerH, 0]);
  }, [data, innerH]);

  const paths = useMemo(() => {
    if (!data.length || innerW <= 0 || innerH <= 0) return null;

    const area = (y0: (d: PlanetaryYear) => number, y1: (d: PlanetaryYear) => number) =>
      d3
        .area<PlanetaryYear>()
        .x((d) => xScale(d.year))
        .y0((d) => yScale(y0(d)))
        .y1((d) => yScale(y1(d)))
        .curve(d3.curveMonotoneX)(data) ?? "";

    const atmLine =
      d3
        .line<PlanetaryYear>()
        .x((d) => xScale(d.year))
        .y((d) => yScale(d.atm))
        .curve(d3.curveMonotoneX)(data) ?? "";

    return {
      fossil: area(() => 0, (d) => d.fossil),
      luc: area((d) => d.fossil, (d) => d.fossil + d.luc),
      ocean: area(() => 0, (d) => -d.ocean),
      land: area((d) => -d.ocean, (d) => -(d.ocean + d.land)),
      cement: area((d) => -(d.ocean + d.land), (d) => -(d.ocean + d.land + d.cement)),
      imbalanceRibbon: area(
        (d) => Math.min(d.atm, d.atm + d.imbalance),
        (d) => Math.max(d.atm, d.atm + d.imbalance)
      ),
      atmLine,
    };
  }, [data, xScale, yScale, innerW, innerH]);

  useEffect(() => {
    if (!brushRef.current || innerW <= 0 || innerH <= 0 || !data.length) return;

    const minY = data[0].year;
    const maxY = data[data.length - 1].year;

    const brush = d3
      .brushX()
      .extent([
        [0, 0],
        [innerW, innerH],
      ])
      .on("end", (event) => {
        if (!event.sourceEvent) return;
        if (!event.selection) {
          onYearRangeChange([minY, maxY]);
          return;
        }
        const [x0, x1] = event.selection as [number, number];
        const start = Math.max(minY, Math.round(xScale.invert(x0)));
        const end = Math.min(maxY, Math.round(xScale.invert(x1)));
        onYearRangeChange(start <= end ? [start, end] : [end, start]);
      });

    const g = d3.select(brushRef.current);
    g.call(brush);
    g.call(brush.move, [xScale(yearRange[0]), xScale(yearRange[1])]);

    return () => {
      g.on(".brush", null);
    };
  }, [innerW, innerH, xScale, yearRange, data, onYearRangeChange]);

  const hovered = useMemo(
    () => (hoverYear !== null ? data.find((d) => d.year === hoverYear) ?? null : null),
    [hoverYear, data]
  );

  const periodStats = useMemo(() => {
    const slice = data.filter((d) => d.year >= yearRange[0] && d.year <= yearRange[1]);
    if (!slice.length) return null;
    const avgSources = d3.mean(slice, (d) => d.total_sources) ?? 0;
    const avgSinks = d3.mean(slice, (d) => d.total_sinks) ?? 0;
    const avgSar = (avgSinks / avgSources) * 100;
    return { avgSources, avgSinks, avgSar };
  }, [data, yearRange]);

  const last = data[data.length - 1];
  const yTicks = yScale.ticks(6);
  const xTicks = xScale.ticks(10);

  const rightLabels = useMemo(() => {
    if (!last || innerH <= 0) return [];
    const minGap = 13;
    const raw = [
      { id: "luc", text: "Land-Use Change", targetY: yScale(last.fossil + last.luc * 0.5), fill: PALETTE.lucSource, weight: 550 },
      { id: "fossil", text: "Fossil CO₂", targetY: yScale(last.fossil * 0.62), fill: PALETTE.fossil, weight: 550 },
      { id: "atm", text: "Atm. Retention", targetY: yScale(last.atm), fill: PALETTE.atmLine, weight: 650 },
      { id: "ocean", text: "Ocean Sink", targetY: yScale(-last.ocean * 0.5), fill: PALETTE.oceanSink, weight: 550 },
      { id: "land", text: "Land Sink", targetY: yScale(-(last.ocean + last.land * 0.5)), fill: PALETTE.landSink, weight: 550 },
      { id: "cement", text: "Cement Sink", targetY: yScale(-(last.ocean + last.land + last.cement)), fill: "#476d78", weight: 550 },
    ].sort((a, b) => a.targetY - b.targetY);

    const positioned = raw.map((item) => ({ ...item, y: item.targetY }));
    for (let i = 1; i < positioned.length; i++) {
      if (positioned[i].y - positioned[i - 1].y < minGap) {
        positioned[i].y = positioned[i - 1].y + minGap;
      }
    }
    const maxBottom = innerH - 4;
    if (positioned.length && positioned[positioned.length - 1].y > maxBottom) {
      positioned[positioned.length - 1].y = maxBottom;
      for (let i = positioned.length - 2; i >= 0; i--) {
        if (positioned[i + 1].y - positioned[i].y < minGap) {
          positioned[i].y = positioned[i + 1].y - minGap;
        }
      }
    }
    return positioned;
  }, [last, yScale, innerH]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const [mx] = d3.pointer(e);
    const yr = Math.round(xScale.invert(mx - margin.left));
    if (yr >= (data[0]?.year ?? 1959) && yr <= (data[data.length - 1]?.year ?? 2024)) {
      setHoverYear(yr);
    }
  };

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>1. Planetary Carbon Sources vs. Natural Sinks ({data[0]?.year}–{last?.year})</h2>
          <span className="panel-sub">
            Drag horizontally across timeline to filter View 2 • Double-click chart to reset window
          </span>
        </div>
        {periodStats && (
          <div className="kpi-strip">
            <span>
              Window: <strong>{yearRange[0]}–{yearRange[1]}</strong>
            </span>
            <span>
              Mean Sources: <strong>{periodStats.avgSources.toFixed(1)} GtCO₂/yr</strong>
            </span>
            <span>
              Sink Absorption Ratio: <strong>{periodStats.avgSar.toFixed(0)}%</strong>
            </span>
          </div>
        )}
      </div>

      <div className="chart-body" ref={ref}>
        {width > 0 && height > 0 && paths && last && (
          <svg
            width={width}
            height={height}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoverYear(null)}
          >
            <defs>
              <pattern
                id="imbalance-hatch"
                width="6"
                height="6"
                patternTransform="rotate(45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <rect width="6" height="6" fill="#ffffff" fillOpacity="0.48" />
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="6"
                  stroke="#1e293b"
                  strokeWidth="1.6"
                  strokeOpacity="0.82"
                />
              </pattern>
            </defs>

            <g transform={`translate(${margin.left},${margin.top})`}>
              {yTicks.map((t) => (
                <g key={t} transform={`translate(0,${yScale(t)})`}>
                  <line
                    x1={0}
                    x2={innerW}
                    stroke={t === 0 ? PALETTE.zeroLine : PALETTE.grid}
                    strokeWidth={t === 0 ? 1.4 : 1}
                  />
                  <text
                    x={-8}
                    dy="0.32em"
                    textAnchor="end"
                    className="axis-label"
                  >
                    {t > 0 ? `+${t}` : t}
                  </text>
                </g>
              ))}

              <text x={-46} y={-16} className="axis-title">
                GtCO₂/yr
              </text>

              <path d={paths.luc} fill={PALETTE.lucSource} fillOpacity={0.82} />
              <path d={paths.fossil} fill={PALETTE.fossil} fillOpacity={0.88} />
              <path d={paths.cement} fill={PALETTE.cementSink} fillOpacity={0.85} />
              <path d={paths.land} fill={PALETTE.landSink} fillOpacity={0.85} />
              <path d={paths.ocean} fill={PALETTE.oceanSink} fillOpacity={0.9} />

              {showImbalance && (
                <path
                  d={paths.imbalanceRibbon}
                  fill="url(#imbalance-hatch)"
                  stroke="#1e293b"
                  strokeWidth={0.85}
                  strokeOpacity={0.78}
                />
              )}

              <path
                d={paths.atmLine}
                fill="none"
                stroke={PALETTE.atmLine}
                strokeWidth={2}
              />

              {MILESTONES.map((m) => {
                const mx = xScale(m.year);
                return (
                  <g key={m.year} transform={`translate(${mx},0)`}>
                    <line
                      y1={0}
                      y2={innerH}
                      stroke="#94a3b8"
                      strokeDasharray="2,3"
                      strokeWidth={0.9}
                    />
                    <text y={-10} textAnchor="middle" className="milestone-label">
                      {m.label}
                    </text>
                  </g>
                );
              })}

              {/* Nudge overlapping labels apart by at least 13px */}
              <g transform={`translate(${innerW + 8},0)`} className="direct-labels">
                {rightLabels.map((lbl) => (
                  <text
                    key={lbl.id}
                    y={lbl.y}
                    fill={lbl.fill}
                    fontWeight={lbl.weight}
                  >
                    {lbl.text}
                  </text>
                ))}
              </g>

              {xTicks.map((yr) => (
                <g key={yr} transform={`translate(${xScale(yr)},${innerH})`}>
                  <line y2={5} stroke={PALETTE.axis} />
                  <text y={17} textAnchor="middle" className="axis-label">
                    {yr}
                  </text>
                </g>
              ))}

              {hovered && (
                <line
                  x1={xScale(hovered.year)}
                  x2={xScale(hovered.year)}
                  y1={0}
                  y2={innerH}
                  stroke="#0f172a"
                  strokeWidth={1}
                  strokeDasharray="3,2"
                  pointerEvents="none"
                />
              )}

              <g ref={brushRef} className="x-brush" />
            </g>
          </svg>
        )}

      </div>

      <div
        className="hover-readout"
        onMouseLeave={() => setHoverYear(null)}
      >
        {hovered ? (
          <>
            <strong>{hovered.year}</strong> • Fossil {hovered.fossil.toFixed(1)} | LUC{" "}
            {hovered.luc.toFixed(1)} | Atm {hovered.atm.toFixed(1)} | Sinks -
            {hovered.total_sinks.toFixed(1)} | Imbalance{" "}
            {hovered.imbalance >= 0 ? "+" : ""}
            {hovered.imbalance.toFixed(2)} GtCO₂
          </>
        ) : (
          <span>
            Sources (+) above zero • Natural sinks (−) below zero • Hatched band = model budget
            imbalance
          </span>
        )}
      </div>
    </section>
  );
};
