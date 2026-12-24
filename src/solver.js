// Power, heat and fans of the card for a given load. Everything here is calculated. No card was measured.
import { approach, clamp, table } from '../kit/kit.js'

/** Limits and rates that NVIDIA publishes. [value, unit, source, what it is] */
export const PUBLIC = {
  limit: [300, 'W', 'nvidia', 'Power limit of the card'],
  hottest: [88, '°C', 'product', 'Highest GPU temperature'],
  cores: [8960, '', 'nvidia', 'Cores'],
  rated: [2.452, 'GHz', 'nvidia', 'Rated boost clock'],
  bus: [256, 'bit', 'nvidia', 'Memory bus'],
  rate: [28, 'Gbit/s', 'nvidia', 'Memory data rate for each line'],
}

/** Values without a source. They are typical for a card of this size and decide how the numbers move. */
export const ASSUMED = {
  air: [25, '°C', 'Air in the room'],
  idleClock: [0.21, 'GHz', 'Clock without load'],
  topClock: [2.85, 'GHz', 'Highest clock'],
  switching: [79, 'W per V² GHz', 'Switching power of the GPU'],
  leakage: [18, 'W', 'Leakage at 1.02 V and 60 °C, twice as much for every 24 K'],
  converter: [0.91, '', 'Efficiency of the voltage converter'],
  rest: [6, 'W', 'Rest of the board'],
  slot: [25, 'W', 'Power through the edge contacts'],
  memoryIdle: [6, 'W', 'Memory without load'],
  memoryFull: [24, 'W', 'Memory with full load'],
  dieToChamber: [0.05, 'K/W', 'From the GPU to the vapour chamber'],
  chamberToFins: [0.04, 'K/W', 'From the vapour chamber to the fins'],
  still: [1.07, 'W/K', 'Cooling without fans'],
  fanTop: [3000, 'rpm', 'Fan, top speed'],
  fanPressure: [32, 'Pa', 'Fan, highest pressure'],
  fanFlow: [0.03, 'm³/s', 'Fan, free air flow'],
  fanPower: [2.2, 'W', 'Fan, power at top speed'],
  fanStart: [50, '°C', 'Fans start'],
  fanStop: [40, '°C', 'Fans stop'],
}
/** The voltage in V that each clock in GHz needs, and the fan speed in rpm for each temperature in °C. Both are assumed. */
export const CURVES = {
  volt: [[0.21, 0.6, 1.2, 1.8, 2.2, 2.5, 2.7, 2.85], [0.68, 0.7, 0.75, 0.82, 0.89, 0.96, 1.02, 1.07]],
  fan: [[40, 50, 60, 70, 80, 88], [500, 800, 1200, 1700, 2400, 3000]],
}

const P = Object.fromEntries([...Object.entries(PUBLIC), ...Object.entries(ASSUMED)].map(([key, [value]]) => [key, value]))
const FANS = 3
// air at 25 °C: density, heat capacity, conductivity, kinematic and dynamic viscosity, Prandtl number
const AIR = { density: 1.18, heat: 1005, conductivity: 0.0263, kinematic: 1.6e-5, dynamic: 1.85e-5, prandtl: 0.71 }

/** air through one fan in m³/s: where the pressure of the fan meets the resistance of the fins */
function flowOf(rpm, heat) {
  const s = rpm / P.fanTop
  if (s < 0.01) return 0
  const dh = 2 * heat.channel, friction = (96 * AIR.dynamic * heat.channelDepth) / (dh * dh * heat.channelArea)
  const square = P.fanPressure / P.fanFlow ** 2 + (2.5 * AIR.density) / (2 * heat.channelArea ** 2) // 2.5: entry, turn and exit, assumed
  return (-friction + Math.sqrt(friction ** 2 + 4 * square * P.fanPressure * s * s)) / (2 * square)
}
/** watts that leave the fins for each kelvin above the air: flow between parallel plates */
function coolingOf(rpm, heat) {
  const q = flowOf(rpm, heat)
  if (!q) return { flow: 0, perKelvin: P.still }
  const dh = 2 * heat.channel, reynolds = ((q / heat.channelArea) * dh) / AIR.kinematic
  const graetz = (reynolds * AIR.prandtl * dh) / heat.channelDepth
  const film = ((7.54 + (0.03 * graetz) / (1 + 0.016 * graetz ** (2 / 3))) * AIR.conductivity) / dh
  const m = Math.sqrt((2 * film) / (205 * 0.0004)) * 0.009, efficiency = Math.tanh(m) / m // aluminium 205 W/mK, 0.4 mm fins, 9 mm from the pipe
  const flow = FANS * q
  return { flow, perKelvin: P.still + 1 / (1 / (film * heat.finArea * efficiency) + 1 / (2 * AIR.density * AIR.heat * flow)) }
}

/** `heat` comes from buildCard(): fin area, air channels and heat capacities of the model. */
export function createSolver(heat) {
  const s = { load: 0, fault: false, chamber: 40, fins: 38, gpu: 40, rpm: 0, fanOn: false, cap: P.topClock }

  function electric(clock, use, memory) {
    const volt = table(...CURVES.volt, clock)
    const core = P.switching * volt ** 2 * clock * use + P.leakage * (volt / 1.02) ** 2 * 2 ** ((s.gpu - 60) / 24)
    const ram = P.memoryIdle + (P.memoryFull - P.memoryIdle) * memory
    const loss = (core + ram) * (1 / P.converter - 1), fans = FANS * P.fanPower * (s.rpm / P.fanTop) ** 3
    return { clock, volt, core, ram, loss, fans, board: core + ram + loss + fans + P.rest }
  }
  /** the highest clock that keeps the power limit, as the firmware of a card does it */
  function choose() {
    const use = 0.03 + 0.97 * s.load, memory = Math.min(1, s.load * 1.15)
    const top = Math.min(s.load < 0.02 ? P.idleClock : P.topClock, s.cap)
    let e = electric(top, use, memory), limit = s.cap < P.topClock - 0.01 ? 'heat' : 'clock'
    if (e.board > P.limit) {
      let lo = P.idleClock, hi = top
      for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (electric(mid, use, memory).board > P.limit) hi = mid; else lo = mid }
      e = electric(lo, use, memory); limit = 'power'
    }
    return { ...e, limit: s.load < 0.02 ? 'idle' : limit, bandwidth: (P.bus / 8) * P.rate * memory }
  }
  function step(h) {
    const e = choose(), air = coolingOf(s.rpm, heat)
    const through = (s.chamber - s.fins) / P.chamberToFins, out = (s.fins - P.air) * air.perKelvin
    s.chamber += (h * (e.core - through)) / heat.chamberCapacity
    s.fins += (h * (through + e.ram + e.loss + P.rest / 2 - out)) / heat.finCapacity // half of the rest reaches the fins, assumed
    s.gpu = s.chamber + e.core * P.dieToChamber
    // too hot: lower the clock. Three degrees cooler: let it rise again.
    if (s.gpu > P.hottest) s.cap = Math.max(P.idleClock, s.cap - h * 0.3 * (s.gpu - P.hottest + 0.3))
    else if (s.gpu < P.hottest - 3) s.cap = Math.min(P.topClock, s.cap + h * 0.05)
    if (s.gpu > P.fanStart) s.fanOn = true
    if (s.gpu < P.fanStop) s.fanOn = false
    const wanted = s.fault || !s.fanOn ? 0 : table(...CURVES.fan, s.gpu)
    s.rpm = approach(s.rpm, wanted, 4, h)
    if (!wanted && s.rpm < 20) s.rpm = 0
    Object.assign(s, e, { flow: air.flow, out, through, exhaust: air.flow ? P.air + (out / (AIR.density * AIR.heat * air.flow)) : s.fins, wanted })
  }
  /** moves time on by `seconds` */
  s.run = (seconds) => { for (let rest = seconds; rest > 1e-9; rest -= 0.1) step(Math.min(0.1, rest)); return s }
  s.set = (load) => { s.load = clamp(load) }
  s.run(600)
  return s
}
