export interface PlanetaryYear {
  year: number;
  fossil: number;
  luc: number;
  atm: number;
  ocean: number;
  land: number;
  cement: number;
  imbalance: number;
  total_sources: number;
  total_sinks: number;
  sink_absorption_ratio: number | null;
}

export interface NationalRecord {
  year: number;
  iso: string;
  name: string;
  co2: number | null;
  co2_per_capita: number | null;
  coal: number | null;
  oil: number | null;
  gas: number | null;
  cement_other: number;
  luc: number | null;
  consumption_co2: number | null;
  net_trade_co2: number | null;
  cumulative_co2: number | null;
  responsibility_ratio: number | null;
}

export interface CarbonLedgerData {
  meta: {
    source_planetary: string;
    source_national: string;
    units_planetary: string;
    units_national: string;
    year_min: number;
    year_max: number;
  };
  planetary: PlanetaryYear[];
  countries: { iso: string; name: string }[];
  national: NationalRecord[];
}

export type SortKey = "co2" | "co2_per_capita" | "coal_share" | "net_trade_co2" | "responsibility_ratio";
