export const GLOBAL_SYMBOLS = ["DJI", "IXIC", "VIX", "CRUDE", "DXY"] as const;
export type GlobalSymbol = (typeof GLOBAL_SYMBOLS)[number];

/** Indicators whose feed failed are absent. */
export type GlobalValues = Partial<Record<GlobalSymbol, number>>;

export type GlobalSource = { name: string; provider: string };

export type OptionQuote = { ltp: number; oi: number; volume: number; delta: number; gamma: number; iv: number };

export type ChainRow = { strike: number; ce: OptionQuote; pe: OptionQuote };

/** One 5-minute market snapshot. `volume` fields are cumulative for the day. */
export type Snapshot = {
  time: string;
  spot: number;
  futures: { price: number; oi: number; volume: number };
  chain: ChainRow[];
  global: GlobalValues;
};

export type Session = {
  source: "live" | "demo";
  date: string;
  expiry: string;
  strikeStep: number;
  /** Previous trading day's closing values. */
  prev: {
    spot: number;
    futuresPrice: number;
    futuresOi: number;
    oi: Record<number, { ce: number; pe: number }>;
    global: GlobalValues;
  };
  /** Oldest first, every 5 minutes from 09:15 IST. */
  snapshots: Snapshot[];
  /** True when the last snapshot is the still-forming 5-minute interval. */
  partial?: boolean;
  futuresExpiry?: string;
  globalSources?: Partial<Record<GlobalSymbol, GlobalSource>>;
};

export type Window = "open" | "90m";

export type OptionSide = "ce" | "pe";
