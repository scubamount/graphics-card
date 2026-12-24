// The words for each part: name, what it does, the measures to list (keys of DIMS), and its live line.
// `many` marks a part with several pieces: the size is that of one piece.
// `sides` names the measures behind length, height and depth, where they have a source. All other sizes are assumed.
import { ASSUMED } from './solver.js'

const n = (v, digits = 0) => v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const fan = (name, text) => ({ name, text, dims: ['fanTip', 'fanPitch', 'fanHole'], live: (s) => `${n(s.rpm)} rpm, ${n((s.flow / 3) * 1000, 1)} l/s of air` })
const amps = (s) => s.core / s.volt

export const PARTS = {
  shroud: { name: 'Shroud', text: 'The cover. It holds the fans and leads their air into the fins.', dims: ['cardLength', 'cardHeight', 'shroudThick'], live: () => '' },
  'fan-1': fan('First fan', 'Nine blades in a ring. Like its neighbours it stands still until the GPU is warm.'),
  'fan-2': fan('Middle fan', 'It turns the other way than its neighbours.'),
  'fan-3': fan('Last fan', 'The board ends behind it. The air goes straight through.'),
  heatsink: { name: 'Heatsink', text: 'A vapour chamber, six heat pipes and 144 fins, soldered into one piece. It carries the heat of the GPU into the air.', dims: ['chamber', 'chamberThick', 'pipe', 'finPitch', 'finThick'], live: (s) => `${n(s.out)} W go into the air` },
  baseplate: { name: 'Baseplate', text: 'It presses on the memory and the power stages and takes their heat.', dims: ['baseThick'], live: (s) => `${n(s.ram + s.loss)} W from memory and power` },
  pads: { name: 'Thermal pads', many: true, text: 'Soft pads that close the gap between the chips and the baseplate.', dims: ['memoryLength', 'memoryWidth'], live: () => '' },
  gpu: { name: 'GPU', text: 'The processor: one die of silicon on a carrier. 8,960 cores work side by side.', dims: ['dieWidth', 'dieHeight', 'dieThick', 'carrier', 'carrierThick'], live: (s) => `${n(s.core)} W at ${n(s.volt, 2)} V, ${n(s.gpu)} °C` },
  memory: { name: 'Memory', many: true, text: 'Eight chips with 2 GB each. They move up to 896 GB a second.', dims: ['memoryLength', 'memoryWidth', 'memoryThick'], sides: ['memoryWidth', 'memoryLength', 'memoryThick'], live: (s) => `${n(s.bandwidth)} GB/s, ${n(s.ram)} W` },
  stages: { name: 'Power stages 1–7', many: true, text: 'They turn 12 volts into about 1 volt for the GPU. Seven more sit on the back.', dims: ['stageWidth', 'stageHeight', 'stageThick'], live: (s) => `${n(amps(s) / 14, 1)} A through each` },
  chokes: { name: 'Chokes', many: true, text: 'A coil for each power stage. It smooths the current.', dims: ['choke', 'chokeThick'], live: (s) => `${n(amps(s))} A through all` },
  'memory-power': { name: 'Memory power', many: true, text: 'Two coils and two power stages that feed only the memory.', dims: ['stageThick'], live: (s) => `${n(s.ram)} W` },
  capacitors: { name: 'Capacitors', many: true, text: 'Small stores that hold the 12 volts steady when the load jumps.', dims: ['capDiameter', 'capLength'], live: () => '' },
  control: { name: 'Control chips', many: true, text: 'One sets the voltage of the GPU. The other one keeps the firmware.', dims: [], live: (s) => `${n(s.volt, 3)} V set` },
  socket: { name: 'Power socket', text: 'Twelve contacts for power, and four small ones that tell the card what the cable can carry.', dims: ['socketPitch'], live: (s) => `${n(Math.max(0, s.board - ASSUMED.slot[0]) / 12, 1)} A at 12 V` },
  outputs: { name: 'Display outputs', many: true, text: 'One HDMI and three DisplayPort sockets.', dims: [], live: () => '' },
  board: { name: 'Board', text: 'All chips are soldered to it. It is shorter than the cooler, so the last fan blows straight through.', dims: ['boardLength', 'boardHeight', 'boardThick', 'edgeLength', 'keyAt', 'keyWidth', 'keyDepth'], sides: [null, 'boardHeight', 'boardThick'], live: (s) => `${n(s.board)} W in all` },
  contacts: { name: 'Edge contacts', many: true, text: '82 on each side. They carry the data and a part of the power.', dims: ['contactPitch', 'contactWidth', 'contactLength', 'keyGap'], live: () => '' },
  'stages-back': { name: 'Power stages 8–14', many: true, text: 'The other seven, on the back of the board.', dims: ['stageWidth', 'stageHeight', 'stageThick'], live: (s) => `${n(amps(s) / 14, 1)} A through each` },
  'capacitors-back': { name: 'Back capacitors', many: true, text: 'Tiny stores right behind the GPU, where the current changes fastest.', dims: [], live: () => '' },
  'pad-back': { name: 'Back pad', text: 'It carries some heat from the back of the GPU to the backplate.', dims: ['padThick'], live: () => '' },
  backplate: { name: 'Backplate', text: 'It keeps the board straight. Air leaves through the slots at the end.', dims: ['backplateThick', 'cardThick'], live: () => '' },
  bracket: { name: 'Bracket', text: 'It holds the card in the case. Air leaves through the holes.', dims: ['bracketLength', 'bracketWidth', 'bracketThick', 'slotPitch'], sides: [null, 'bracketLength', null], live: () => '' },
}
