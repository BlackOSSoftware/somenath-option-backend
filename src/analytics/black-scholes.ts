import type { OptionSide } from "../market/session.js";

export type ModelGreeks = { delta: number; gamma: number; /** Annualised, as a fraction. */ iv: number };

const normPdf = (x: number) => Math.exp(-(x * x) / 2) / Math.sqrt(2 * Math.PI);

function normCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const p = normPdf(x) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}

type Inputs = { side: OptionSide; spot: number; strike: number; /** Years to expiry. */ t: number; rate: number };

const d1Of = ({ spot, strike, t, rate }: Inputs, iv: number) =>
  (Math.log(spot / strike) + (rate + (iv * iv) / 2) * t) / (iv * Math.sqrt(t));

export function optionPrice(input: Inputs, iv: number): number {
  const { side, spot, strike, t, rate } = input;
  const d1 = d1Of(input, iv);
  const d2 = d1 - iv * Math.sqrt(t);
  const pv = strike * Math.exp(-rate * t);
  return side === "ce" ? spot * normCdf(d1) - pv * normCdf(d2) : pv * normCdf(-d2) - spot * normCdf(-d1);
}

const MIN_IV = 0.01;
const MAX_IV = 3;

/** Implied volatility by bisection; null when the premium is outside what the model can explain. */
export function impliedVol(input: Inputs, premium: number): number | null {
  if (!(premium > 0) || premium <= optionPrice(input, MIN_IV) || premium >= optionPrice(input, MAX_IV)) return null;
  let lo = MIN_IV;
  let hi = MAX_IV;
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (optionPrice(input, mid) > premium) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

export function modelGreeks(input: Inputs, iv: number): ModelGreeks {
  const d1 = d1Of(input, iv);
  const callDelta = normCdf(d1);
  return {
    delta: input.side === "ce" ? callDelta : callDelta - 1,
    gamma: normPdf(d1) / (input.spot * iv * Math.sqrt(input.t)),
    iv,
  };
}
