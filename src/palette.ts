export const PALETTE = {
  // Warm = sources/importers, cool = sinks/exporters
  fossil: "#c84b26",
  lucSource: "#e89848",
  oceanSink: "#2b6f9e",
  landSink: "#3d9480",
  cementSink: "#88bcc7",
  atmLine: "#161b22",
  imbalanceStroke: "#5b6573",

  // Fuel mix
  fuel: {
    coal: "#3b3e46",
    oil: "#c84b26",
    gas: "#e89848",
    cement_other: "#94849b",
    luc: "#5f9e6e",
  },

  // Trade balance
  importer: "#c84b26",
  exporter: "#2b6f9e",
  missing: "#cbd5e1",

  // UI
  grid: "#e5e9f0",
  axis: "#475569",
  text: "#111827",
  muted: "#64748b",
  zeroLine: "#1e293b",
} as const;
