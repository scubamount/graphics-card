// The measures of the model, in millimetres: [value, source, what it is]. The place of each part and small details are in card.js, all assumed.
// The source is a key of SOURCES. null means that the value is assumed, and the page says so.
export const SOURCES = {
  nvidia: ['NVIDIA, Blackwell white paper, table 5', 'https://images.nvidia.com/aem-dam/Solutions/geforce/blackwell/nvidia-rtx-blackwell-gpu-architecture.pdf'],
  list: ['NVIDIA, SFF-Ready cards', 'https://www.nvidia.com/en-us/geforce/news/gfecnt/20246/small-form-factor-sff-ready/'],
  product: ['NVIDIA, product page', 'https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/'],
  wikipedia: ['Wikipedia, PCI Express', 'https://en.wikipedia.org/wiki/PCI_Express'],
  samtec: ['Samtec, PCIE-G4 specification', 'https://suddendocs.samtec.com/productspecs/pcie-g4.pdf'],
  krenn: ['Thomas-Krenn, form factors of cards', 'https://www.thomas-krenn.com/en/wiki/Size_specification_/_form_factor_of_additional_cards'],
  micron: ['Micron, GDDR7 product brief', 'https://my.micron.com/content/dam/micron/global/public/products/product-flyer/gddr7-product-brief.pdf'],
  molex: ['Molex, 12V-2x6 data sheet', 'https://www.molex.com/content/dam/molex/molex-dot-com/en_us/pdf/datasheets/987651-9552.pdf'],
}

export const DIMS = {
  // the whole card
  cardLength: [304, 'list', 'Card, length'],
  cardHeight: [126, 'list', 'Card, height'],
  cardThick: [50, 'list', 'Card, thickness'],
  slotPitch: [20.32, 'wikipedia', 'One slot'],
  // circuit board and its edge
  boardLength: [235, null, 'Board, length'],
  boardHeight: [111.15, 'wikipedia', 'Board, height'],
  boardThick: [1.57, 'samtec', 'Board, thickness'],
  edgeLength: [84.3, 'wikipedia', 'Edge connector, length'],
  edgeDepth: [8.5, null, 'Edge connector, depth'],
  keyAt: [57.15, 'wikipedia', 'End of the board to the key notch'],
  keyWidth: [1.9, null, 'Key notch, width'],
  keyDepth: [7.2, null, 'Key notch, depth'],
  keyGap: [3, null, 'Contacts beside the notch, distance'],
  contactPitch: [1, 'samtec', 'Edge contacts, pitch'],
  contactWidth: [0.7, null, 'Edge contact, width'],
  contactLength: [3.91, null, 'Edge contact, length'],
  // bracket
  bracketLength: [120.02, 'krenn', 'Bracket, length: 4.725 in'],
  bracketWidth: [38.74, null, 'Bracket, width'],
  bracketThick: [0.86, null, 'Bracket, steel'],
  // chips
  dieWidth: [19.5, null, 'GPU die, width: the sides are assumed, the area of 378 mm² is public'],
  dieHeight: [19.4, null, 'GPU die, height'],
  dieThick: [0.85, null, 'GPU die, thickness'],
  carrier: [40, null, 'GPU carrier, side'],
  carrierThick: [1.6, null, 'GPU carrier, thickness'],
  memoryLength: [14, 'micron', 'Memory chip, length'],
  memoryWidth: [12, 'micron', 'Memory chip, width'],
  memoryThick: [1.1, 'micron', 'Memory chip, thickness'],
  // power
  stageWidth: [5, null, 'Power stage, width'],
  stageHeight: [6, null, 'Power stage, height'],
  stageThick: [0.9, null, 'Power stage, thickness'],
  choke: [10.2, null, 'Choke, side'],
  chokeThick: [6, null, 'Choke, height'],
  capDiameter: [6.2, null, 'Capacitor, diameter'],
  capLength: [5.8, null, 'Capacitor, height'],
  socketPitch: [3, 'molex', 'Power socket, pitch of the contacts'],
  // cooler
  padThick: [2.5, null, 'Pad behind the GPU, thickness'],
  baseThick: [3, null, 'Baseplate, thickness'],
  chamber: [52, null, 'Vapour chamber, side'],
  chamberThick: [3.5, null, 'Vapour chamber, thickness'],
  pipe: [6, null, 'Heat pipe, diameter'],
  finPitch: [2, null, 'Fins, pitch'],
  finThick: [0.4, null, 'Fin, thickness'],
  fanTip: [88, null, 'Fan blades, diameter'],
  fanPitch: [97, null, 'Fans, distance'],
  fanHole: [91.4, null, 'Fan opening, diameter'],
  shroudThick: [2.28, null, 'Shroud, front'],
  backplateThick: [1.5, null, 'Backplate, thickness'],
}

/** the bare numbers: D.boardThick is 1.57 */
export const D = Object.fromEntries(Object.entries(DIMS).map(([key, [value]]) => [key, value]))

/** How many of each there are: [number, source, what it is]. */
export const PIECES = {
  contacts: [82, 'wikipedia', 'Edge contacts on each side'],
  memory: [8, 'nvidia', 'Memory chips: 16 GB on a bus of 256 bits'],
  stages: [14, null, 'Power stages, each with a choke'],
  capacitors: [16, null, 'Capacitors'],
  pipes: [6, null, 'Heat pipes'],
  fins: [144, null, 'Fins'],
  blades: [9, null, 'Blades of a fan'],
}
export const COUNT = Object.fromEntries(Object.entries(PIECES).map(([key, [value]]) => [key, value]))
