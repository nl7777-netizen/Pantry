// Curated food & grocery icon library.
// Each icon is a 24x24 SVG built from simple shapes so it stays crisp at any size.
// Shape types:
//   { d, f }            filled path
//   { d, s, w }         stroked path (round caps)
//   { c: [x, y, r], f } circle
//   { e: [x, y, rx, ry], f } ellipse
//   { r: [x, y, w, h, rx], f } rounded rect
//   { p: [[x,y],...], f } polygon

const P = {
  red: '#e05252',
  redD: '#b93838',
  green: '#6fae4e',
  greenD: '#4c8a33',
  leaf: '#8bc34a',
  yellow: '#f4c542',
  yellowD: '#e0a93e',
  orange: '#f0913f',
  orangeD: '#d9731f',
  brown: '#9c7a5b',
  brownD: '#7a5c43',
  cream: '#fff4e0',
  white: '#ffffff',
  blue: '#5f9fd6',
  blueD: '#3f7cb8',
  pink: '#f291b5',
  purple: '#9b7fd4',
  beige: '#e7d3ae',
  sand: '#d9b98c',
  gray: '#a7b0b8',
  grayD: '#78838c',
  dark: '#3c4650',
  teal: '#4fb8a8',
  milk: '#eef4f8',
  cheese: '#f5c956',
  meat: '#c0564f',
  meatD: '#a03e38',
  pork: '#e89a94',
}

export const CATEGORIES = [
  { id: 'produce', label: 'Produce', color: '#4c8a33' },
  { id: 'dairy', label: 'Dairy', color: '#5f9fd6' },
  { id: 'eggs', label: 'Eggs', color: '#e0a93e' },
  { id: 'meat', label: 'Meat', color: '#c0564f' },
  { id: 'seafood', label: 'Seafood', color: '#3f7cb8' },
  { id: 'staples', label: 'Pantry Staples', color: '#9c7a5b' },
  { id: 'sauces', label: 'Sauces & Condiments', color: '#d9731f' },
  { id: 'spices', label: 'Spices & Herbs', color: '#9b7fd4' },
  { id: 'noodles', label: 'Rice, Pasta & Noodles', color: '#e0a93e' },
  { id: 'snacks', label: 'Snacks & Sweets', color: '#f291b5' },
  { id: 'baking', label: 'Baking', color: '#8d6e63' },
  { id: 'beverages', label: 'Beverages', color: '#4fb8a8' },
  { id: 'frozen', label: 'Frozen', color: '#7fb3d5' },
  { id: 'household', label: 'Household', color: '#78838c' },
]

export const categoryById = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]))

// Supermarket aisle grouping for the shopping list.
export const AISLE_BY_CATEGORY = {
  produce: 'Produce',
  dairy: 'Dairy & Eggs',
  eggs: 'Dairy & Eggs',
  meat: 'Meat & Seafood',
  seafood: 'Meat & Seafood',
  frozen: 'Frozen',
  baking: 'Bakery',
  staples: 'Pantry Aisles',
  sauces: 'Pantry Aisles',
  spices: 'Pantry Aisles',
  noodles: 'Pantry Aisles',
  snacks: 'Snacks & Sweets',
  beverages: 'Beverages',
  household: 'Household',
}

export const ICONS = [
  // ─────────────────────────── PRODUCE ───────────────────────────
  {
    id: 'apple', label: 'Apple', kw: ['apple'], cat: 'produce',
    s: [
      { d: 'M12 7.5c-1.5-1.5-4-1.6-5.5 0-1.8 2-1.5 5.5 0 8 1.2 2 2.8 3.5 4.5 3 .6-.2 1-.2 1.5 0 1.7.5 3.3-1 4.5-3 1.5-2.5 1.8-6 0-8-1.5-1.6-4-1.5-5.5 0z', f: P.red },
      { d: 'M12 7c0-2 .8-3.2 2.5-4', s: P.brownD, w: 1.6 },
      { d: 'M13.5 5c1.5-1.8 3.5-2.3 5-1.8-.4 1.6-2 3-5 1.8z', f: P.leaf },
    ],
  },
  {
    id: 'banana', label: 'Banana', kw: ['banana'], cat: 'produce',
    s: [
      { d: 'M5 5c0 7 5 12 13 13', s: P.yellow, w: 3.6 },
      { c: [5, 5, 1.4], f: P.brownD },
      { c: [18.2, 18.1, 1.4], f: P.brownD },
    ],
  },
  {
    id: 'orange', label: 'Orange', kw: ['orange', 'citrus'], cat: 'produce',
    s: [
      { c: [12, 13, 7], f: P.orange },
      { c: [9.5, 10.5, 2.2], f: '#f8b46b' },
      { d: 'M12 5.5c.5-1.8 2-3 4-3-.2 1.8-1.5 3-4 3z', f: P.leaf },
      { d: 'M12 6V4.5', s: P.brownD, w: 1.4 },
    ],
  },
  {
    id: 'lemon', label: 'Lemon', kw: ['lemon'], cat: 'produce',
    s: [
      { e: [12, 13, 7, 5.5], f: P.yellow },
      { c: [4.8, 13, 1.5], f: P.yellow },
      { c: [19.2, 13, 1.5], f: P.yellow },
      { d: 'M12 6.5c.4-1.6 1.8-2.7 3.6-2.8-.2 1.6-1.5 2.8-3.6 2.8z', f: P.leaf },
    ],
  },
  {
    id: 'lime', label: 'Lime', kw: ['lime'], cat: 'produce',
    s: [
      { c: [12, 13, 7], f: P.leaf },
      { c: [9.5, 10.5, 2.2], f: '#a5d66f' },
      { d: 'M12 5.5c.5-1.8 2-3 4-3-.2 1.8-1.5 3-4 3z', f: P.greenD },
    ],
  },
  {
    id: 'grape', label: 'Grapes', kw: ['grape', 'currant'], cat: 'produce',
    s: [
      { d: 'M12 6V3.5', s: P.brownD, w: 1.4 },
      { c: [9, 8.5, 2.4], f: P.purple },
      { c: [15, 8.5, 2.4], f: P.purple },
      { c: [12, 11, 2.4], f: P.purple },
      { c: [9, 13.5, 2.4], f: P.purple },
      { c: [15, 13.5, 2.4], f: P.purple },
      { c: [12, 16, 2.4], f: P.purple },
    ],
  },
  {
    id: 'strawberry', label: 'Strawberry', kw: ['strawberry'], cat: 'produce',
    s: [
      { d: 'M12 8c3.5 0 6 1.8 6 4.5 0 3.5-3.5 7-6 8.5-2.5-1.5-6-5-6-8.5C6 9.8 8.5 8 12 8z', f: P.red },
      { c: [9.5, 12, 0.5], f: P.yellow },
      { c: [14.5, 12, 0.5], f: P.yellow },
      { c: [12, 14.5, 0.5], f: P.yellow },
      { c: [10, 16.5, 0.5], f: P.yellow },
      { c: [14, 16.5, 0.5], f: P.yellow },
      { d: 'M8.5 6.5C9.5 5 11 4.5 12 5c1-.5 2.5 0 3.5 1.5-1.5.5-3.5.5-7 0z', f: P.greenD },
      { d: 'M12 5V3', s: P.brownD, w: 1.3 },
    ],
  },
  {
    id: 'blueberry', label: 'Blueberry', kw: ['blueberry', 'berry'], cat: 'produce',
    s: [
      { c: [12, 13.5, 6.5], f: P.blueD },
      { d: 'M9.5 8.5l2.5 1.5 2.5-1.5', s: '#2f5f96', w: 1.6 },
      { c: [9.5, 12, 1.8], f: '#6f9fd0' },
    ],
  },
  {
    id: 'watermelon', label: 'Watermelon', kw: ['watermelon'], cat: 'produce',
    s: [
      { d: 'M4 14a8 8 0 0 1 16 0z', f: P.greenD },
      { d: 'M5.5 14a6.5 6.5 0 0 1 13 0z', f: P.red },
      { c: [9, 11.5, 0.5], f: P.dark },
      { c: [12, 10.5, 0.5], f: P.dark },
      { c: [15, 11.5, 0.5], f: P.dark },
      { d: 'M4 14h16', s: P.greenD, w: 1.4 },
    ],
  },
  {
    id: 'pineapple', label: 'Pineapple', kw: ['pineapple'], cat: 'produce',
    s: [
      { d: 'M12 7.5V3.5', s: P.greenD, w: 2 },
      { d: 'M10 8L7.5 4.5', s: P.greenD, w: 2 },
      { d: 'M14 8l2.5-3.5', s: P.greenD, w: 2 },
      { e: [12, 14.5, 5.5, 6.5], f: P.yellow },
      { d: 'M8.5 11l7 7 M15.5 11l-7 7 M8.5 18l7-7 M15.5 18l-7-7', s: P.yellowD, w: 0.9 },
    ],
  },
  {
    id: 'mango', label: 'Mango', kw: ['mango'], cat: 'produce',
    s: [
      { d: 'M12 5c4.5 0 8 2.5 8 6.5S16.5 20 12 20c-3 0-5-1.5-6-4-1-2.5-.5-6 1-8 1-1.3 3-3 5-3z', f: P.orange },
      { c: [10, 10, 1.8], f: '#f8b46b' },
      { d: 'M12 5c-.5-1.5 0-2.5 1.5-3.5', s: P.greenD, w: 1.4 },
    ],
  },
  {
    id: 'avocado', label: 'Avocado', kw: ['avocado', 'alligator pear'], cat: 'produce',
    s: [
      { d: 'M12 3.5c1 2.5 1.5 3.5 3 5 2.5 2.5 3 5 3 7 0 3.5-3 8-6 8s-6-4.5-6-8c0-2 .5-4.5 3-7 1.5-1.5 2-2.5 3-5z', f: P.greenD },
      { e: [12, 14.5, 4.5, 5.5], f: P.cream },
      { c: [12, 15, 2.8], f: P.brown },
    ],
  },
  {
    id: 'tomato', label: 'Tomato', kw: ['tomato'], cat: 'produce',
    s: [
      { c: [12, 13.5, 7], f: P.red },
      { d: 'M7.5 8.5C9 7 10.5 6.5 12 7c1.5-.5 3 0 4.5 1.5-1.5.5-3 .5-4.5 0-1.5.5-3 .5-4.5 0z', f: P.greenD },
      { d: 'M12 7V4.5', s: P.greenD, w: 1.6 },
      { c: [9.5, 12, 1.8], f: '#ef8080' },
    ],
  },
  {
    id: 'potato', label: 'Potato', kw: ['potato', 'spud'], cat: 'produce',
    s: [
      { e: [12, 13.5, 7, 5.5], f: P.sand },
      { c: [9, 12.5, 0.7], f: P.brownD },
      { c: [14, 14.5, 0.7], f: P.brownD },
      { c: [11.5, 15.5, 0.6], f: P.brownD },
      { c: [8, 11.5, 1.6], f: '#e8cfa8' },
    ],
  },
  {
    id: 'sweet-potato', label: 'Sweet Potato', kw: ['sweet potato', 'yam'], cat: 'produce',
    s: [
      { d: 'M5 15c-1-3 1-6 4.5-7.5S17 5.5 19 8c1.5 2 .5 4.5-1.5 6-2.5 2-6 3-8.5 2.5C7 16 5.5 16 5 15z', f: P.purple },
      { c: [10, 11, 0.7], f: '#7c5cad' },
      { c: [14.5, 12.5, 0.7], f: '#7c5cad' },
    ],
  },
  {
    id: 'carrot', label: 'Carrot', kw: ['carrot'], cat: 'produce',
    s: [
      { d: 'M15.5 5.5c1.8.3 3.2 1.7 3.5 3.5.2 1.2-.3 2.3-1.2 3.2L9 20c-2 2-5.5 1-6-1.5C2.5 16.5 4 15 6 14l9.5-7.5c.2-1 .3-1 .5-1z', f: P.orange },
      { d: 'M17 5l1.5-2', s: P.greenD, w: 1.6 },
      { d: 'M18 6.5l3-.5', s: P.greenD, w: 1.6 },
      { d: 'M16.5 4l.5-2.5', s: P.greenD, w: 1.6 },
      { d: 'M8 14.5l2 2 M11 11.5l2 2', s: P.orangeD, w: 1.2 },
    ],
  },
  {
    id: 'broccoli', label: 'Broccoli', kw: ['broccoli', 'cauli'], cat: 'produce',
    s: [
      { c: [9, 10, 3.5], f: P.greenD },
      { c: [15, 10, 3.5], f: P.greenD },
      { c: [12, 8, 4], f: P.greenD },
      { c: [10, 8, 0.7], f: P.green },
      { c: [14, 9.5, 0.7], f: P.green },
      { c: [12, 6.5, 0.7], f: P.green },
      { d: 'M10.5 12l-.5 5.5c0 1.5 3.5 1.5 3.5 0L13 12', f: P.leaf },
    ],
  },
  {
    id: 'cauliflower', label: 'Cauliflower', kw: ['cauliflower'], cat: 'produce',
    s: [
      { c: [9, 10, 3.5], f: '#f3e9d2' },
      { c: [15, 10, 3.5], f: '#f3e9d2' },
      { c: [12, 8, 4], f: '#f3e9d2' },
      { c: [10, 8, 0.7], f: P.sand },
      { c: [14, 9.5, 0.7], f: P.sand },
      { c: [12, 6.5, 0.7], f: P.sand },
      { d: 'M10.5 12l-.5 5.5c0 1.5 3.5 1.5 3.5 0L13 12', f: P.beige },
    ],
  },
  {
    id: 'cucumber', label: 'Cucumber', kw: ['cucumber', 'gherkin', 'pickle'], cat: 'produce',
    s: [
      { d: 'M5 18.5c-1.5-1.5-1-4.5 1.5-8C9 7 12.5 4.5 15 5c2 .4 3 2 2.5 4.5-.5 2.5-3 6-6 8-2.5 1.5-5 1.5-6.5 1z', f: P.greenD },
      { d: 'M8 16l1 1 M11 12.5l1 1 M14 9l1 1', s: P.leaf, w: 1.4 },
    ],
  },
  {
    id: 'lettuce', label: 'Lettuce', kw: ['lettuce', 'leaf', 'green'], cat: 'produce',
    s: [
      { d: 'M12 5c3 0 4 1.5 6 1.5 1.5 0 2.5 1 2.5 2.5 0 1-.5 1.5-1 2 .5.5 1 1.5 1 2.5 0 1.5-1 2.5-2.5 2.5-2 0-3 1.5-6 1.5s-4-1.5-6-1.5C4.5 16 3.5 15 3.5 13.5c0-1 .5-2 1-2.5-.5-.5-1-1-1-2C3.5 7.5 4.5 6.5 6 6.5c2 0 3-1.5 6-1.5z', f: P.leaf },
      { d: 'M12 8c2 0 2.8 1 4.5 1 1 0 1.5.6 1.5 1.5 0 .7-.4 1-.8 1.3.4.4.8 1 .8 1.7 0 1-.8 1.7-1.8 1.7-1.7 0-2.5 1-4.2 1s-2.5-1-4.2-1c-1 0-1.8-.7-1.8-1.7 0-.7.4-1.3.8-1.7-.4-.3-.8-.6-.8-1.3 0-.9.5-1.5 1.5-1.5 1.7 0 2.5-1 4.5-1z', f: '#c5e1a5' },
    ],
  },
  {
    id: 'spinach', label: 'Spinach', kw: ['spinach'], cat: 'produce',
    s: [
      { d: 'M11 20C7 19 4.5 15.5 5 11c.3-2.8 2.3-5.3 5-6.5.8 3 2.7 5.3 5.5 6.5-2 2.5-3 6.5-4.5 9z', f: P.greenD },
      { d: 'M13.5 14c2.5-.5 4.5-2.5 5-5.5-2.5.3-4.5 1.5-5.5 3.5z', f: P.green },
      { d: 'M8.5 18c1-3 2.5-5.5 4.5-7.5', s: P.leaf, w: 1 },
    ],
  },
  {
    id: 'bell-pepper', label: 'Bell Pepper', kw: ['pepper', 'capsicum', 'paprika'], cat: 'produce',
    s: [
      { d: 'M12 8c1-1 2.5-1.5 4-1 2.5.8 3.5 3.5 3 6.5-.5 3.5-2 6.5-4 6.5-1.2 0-2-.7-3-.7s-1.8.7-3 .7c-2 0-3.5-3-4-6.5-.5-3 .5-5.7 3-6.5 1.5-.5 3 0 4 1z', f: P.red },
      { d: 'M9 8.5c-1 3-1 7 .5 10.5 M15 8.5c1 3 1 7-.5 10.5', s: P.redD, w: 1 },
      { d: 'M12 8V5.5c0-1 .5-1.5 1.5-2', s: P.greenD, w: 1.8 },
    ],
  },
  {
    id: 'onion', label: 'Onion', kw: ['onion'], cat: 'produce',
    s: [
      { d: 'M12 6c3.5 1.5 6 4.5 6 8 0 3.5-2.7 6-6 6s-6-2.5-6-6c0-3.5 2.5-6.5 6-8z', f: P.purple },
      { d: 'M12 7v12 M9 8.5c-1.5 2-2 4-2 6 0 2 .8 3.8 2 4.8 M15 8.5c1.5 2 2 4 2 6 0 2-.8 3.8-2 4.8', s: '#7c5cad', w: 1 },
      { d: 'M12 6c-.5-1.5 0-3 1-4', s: P.greenD, w: 1.4 },
    ],
  },
  {
    id: 'garlic', label: 'Garlic', kw: ['garlic'], cat: 'produce',
    s: [
      { d: 'M12 7c3.5 1 6 3.8 6 7 0 3-2.5 5-6 5s-6-2-6-5c0-3.2 2.5-6 6-7z', f: '#f5efe2' },
      { d: 'M12 8v10 M9.5 8.8C8.5 10.5 8 12 8 14c0 1.5.5 2.8 1.3 3.7 M14.5 8.8c1 1.7 1.5 3.2 1.5 5.2 0 1.5-.5 2.8-1.3 3.7', s: '#cbbfa4', w: 1 },
      { d: 'M12 7c0-1.5.5-2.5 1.5-3.5', s: '#cbbfa4', w: 1.4 },
    ],
  },
  {
    id: 'ginger', label: 'Ginger', kw: ['ginger'], cat: 'produce',
    s: [
      { c: [9, 14, 3.5], f: P.sand },
      { c: [14.5, 13, 3], f: P.sand },
      { c: [12, 16.5, 3.2], f: P.sand },
      { c: [8.5, 13.5, 0.6], f: P.brownD },
      { c: [14, 14.5, 0.6], f: P.brownD },
      { c: [11.5, 16, 0.6], f: P.brownD },
    ],
  },
  {
    id: 'mushroom', label: 'Mushroom', kw: ['mushroom', 'shroom', 'shiitake', 'oyster'], cat: 'produce',
    s: [
      { d: 'M4 12c0-5 3.5-8 8-8s8 3 8 8c0 1-1 1.5-2 1.5H6c-1 0-2-.5-2-1.5z', f: P.brown },
      { c: [9, 9, 1.2], f: P.cream },
      { c: [14, 8, 1.2], f: P.cream },
      { c: [12, 10.5, 1], f: P.cream },
      { d: 'M9.5 13.5 9 18c0 1.5 6 1.5 6 0l-.5-4.5', f: P.cream },
    ],
  },
  {
    id: 'corn', label: 'Corn', kw: ['corn', 'maize'], cat: 'produce',
    s: [
      { e: [12, 13, 4.5, 7], f: P.yellow },
      { d: 'M10 8.5v9 M14 8.5v9 M12 7.5v11', s: P.yellowD, w: 0.9 },
      { d: 'M8.5 7.5C6 9 5 12.5 5.5 16c1.5-.8 3-.8 4.5 0', f: P.leaf },
      { d: 'M15.5 7.5C18 9 19 12.5 18.5 16c-1.5-.8-3-.8-4.5 0', f: P.leaf },
    ],
  },
  {
    id: 'pea', label: 'Peas', kw: ['pea', 'peas'], cat: 'produce',
    s: [
      { d: 'M5 16c-1-4 1-8 5-10 3.5-1.7 7.5-1 9.5 1.5C19 11 16 14 12 15.5 9 16.7 6.5 17 5 16z', f: P.leaf },
      { c: [9, 11, 1.6], f: P.greenD },
      { c: [12.5, 12, 1.6], f: P.greenD },
      { c: [16, 11.5, 1.6], f: P.greenD },
    ],
  },
  {
    id: 'zucchini', label: 'Zucchini', kw: ['zucchini', 'courgette'], cat: 'produce',
    s: [
      { d: 'M5.5 18c-1.5-1.5-1-4 1.5-7S13 5.5 15.5 6c2 .4 3 2.5 2 4.5-1 2.5-4.5 6-7.5 7.5-2.5 1.2-4.5 1-4.5 0z', f: P.greenD },
      { d: 'M9 14.5l1 1 M12 11l1 1 M15 8l1 1', s: P.leaf, w: 1.2 },
      { d: 'M16.5 5.5c.8-.8 1.8-1 2.5-.5', s: P.brownD, w: 1.4 },
    ],
  },
  {
    id: 'cherry', label: 'Cherries', kw: ['cherry'], cat: 'produce',
    s: [
      { d: 'M9 11.5C10 8 12 5.5 15 4', s: P.brownD, w: 1.4 },
      { d: 'M15.5 11.5C15.5 8 16 6 18 4.5', s: P.brownD, w: 1.4 },
      { c: [9, 15, 3.5], f: P.red },
      { c: [15.5, 14, 3], f: P.red },
      { c: [8, 14, 1], f: '#ef8080' },
    ],
  },
  {
    id: 'peach', label: 'Peach', kw: ['peach', 'nectarine'], cat: 'produce',
    s: [
      { c: [12, 13.5, 7], f: P.orange },
      { d: 'M12 7c-1 2-1.5 4-1.5 6.5', s: P.orangeD, w: 1.2 },
      { d: 'M12 6.5c.5-1.8 2-3 4-3-.2 1.8-1.5 3-4 3z', f: P.leaf },
      { c: [9.5, 11, 1.8], f: '#f8b46b' },
    ],
  },
  {
    id: 'pear', label: 'Pear', kw: ['pear'], cat: 'produce',
    s: [
      { d: 'M12 5.5c1 2.5.2 4-1.2 5.7C8.8 13.4 7.5 15 7.5 17c0 2.3 2 4 4.5 4s4.5-1.7 4.5-4c0-2-1.3-3.6-3.3-5.8C11.8 9.5 11 8 12 5.5z', f: P.yellow },
      { d: 'M12 5.5V3.5', s: P.brownD, w: 1.4 },
      { d: 'M12 4.5c1.2-1.2 2.8-1.5 4-1-.3 1.3-1.6 2.2-4 1z', f: P.leaf },
    ],
  },
  {
    id: 'kiwi', label: 'Kiwi', kw: ['kiwi', 'kiwifruit'], cat: 'produce',
    s: [
      { c: [12, 12, 7.5], f: P.leaf },
      { c: [12, 12, 6], f: '#c5e1a5' },
      { c: [12, 12, 2.5], f: P.cream },
      { c: [12, 7.8, 0.5], f: P.dark },
      { c: [15.5, 10, 0.5], f: P.dark },
      { c: [15.5, 14, 0.5], f: P.dark },
      { c: [12, 16.2, 0.5], f: P.dark },
      { c: [8.5, 14, 0.5], f: P.dark },
      { c: [8.5, 10, 0.5], f: P.dark },
    ],
  },
  {
    id: 'pomegranate', label: 'Pomegranate', kw: ['pomegranate'], cat: 'produce',
    s: [
      { c: [12, 13.5, 6.5], f: P.redD },
      { d: 'M9.5 7.8 8.5 5.5l2 .6 1.5-2 1.5 2 2-.6-1 2.3', f: P.red },
      { c: [10, 12, 0.6], f: P.cream },
      { c: [14, 12, 0.6], f: P.cream },
      { c: [12, 15, 0.6], f: P.cream },
    ],
  },
  {
    id: 'radish', label: 'Radish', kw: ['radish'], cat: 'produce',
    s: [
      { c: [12, 14.5, 5.5], f: P.pink },
      { d: 'M6.8 12.5c1.8-1.2 8.6-1.2 10.4 0l-.5 2c-2-1-7-1-9 0z', f: P.cream },
      { d: 'M12 9V5.5', s: P.greenD, w: 1.8 },
      { d: 'M10.5 6.5 9 4.5', s: P.greenD, w: 1.8 },
      { d: 'M13.5 6.5 15 4.5', s: P.greenD, w: 1.8 },
      { d: 'M12 20v1.8', s: P.pink, w: 1.4 },
    ],
  },
  {
    id: 'herb', label: 'Fresh Herbs', kw: ['herb', 'basil', 'coriander', 'cilantro', 'parsley', 'mint', 'rosemary', 'thyme'], cat: 'produce',
    s: [
      { d: 'M12 20V8', s: P.greenD, w: 1.6 },
      { d: 'M12 8C10 5 7 4 4.5 4.5 5 7 7 9.5 10 10c1.2.2 2-.3 2-2z', f: P.leaf },
      { d: 'M12 12c2-3 5-4 7.5-3.5-.5 2.5-2.5 5-5.5 5.5-1.2.2-2-.3-2-2z', f: P.leaf },
    ],
  },

  // ─────────────────────────── DAIRY ───────────────────────────
  {
    id: 'milk', label: 'Milk', kw: ['milk'], cat: 'dairy',
    s: [
      { d: 'M9 4h6l2 3H7l2-3z', f: '#dce8f2' },
      { r: [7, 7, 10, 13, 1], f: P.milk },
      { r: [7, 11, 10, 4, 0], f: P.blue },
      { d: 'M9 13h6', s: P.white, w: 1.2 },
    ],
  },
  {
    id: 'cheese', label: 'Cheese', kw: ['cheese', 'cheddar', 'gouda', 'mozzarella', 'parmesan'], cat: 'dairy',
    s: [
      { d: 'M3.5 16.5 17 8.5c1.8.7 3 2 3 3.8v3.2c0 1.2-1 2.2-2.2 2.2H3.5v-1.2z', f: P.cheese },
      { c: [12, 14, 1.4], f: P.yellowD },
      { c: [8.5, 15.5, 1], f: P.yellowD },
      { c: [15.5, 15.8, 1.1], f: P.yellowD },
    ],
  },
  {
    id: 'yogurt', label: 'Yogurt', kw: ['yogurt', 'yoghurt'], cat: 'dairy',
    s: [
      { d: 'M6 8h12l-1.5 11c-.1 1-1 1.8-2 1.8h-5c-1 0-1.9-.8-2-1.8L6 8z', f: P.white },
      { r: [5, 6, 14, 2.5, 1], f: P.blue },
      { r: [7.5, 12, 9, 4, 1], f: P.pink },
    ],
  },
  {
    id: 'butter', label: 'Butter', kw: ['butter'], cat: 'dairy',
    s: [
      { r: [4, 10, 16, 8, 1.5], f: P.yellow },
      { d: 'M8 10V8.5c0-.8.7-1.5 1.5-1.5h5c.8 0 1.5.7 1.5 1.5V10', f: '#f9d97a' },
      { d: 'M4 14h16', s: P.yellowD, w: 1 },
    ],
  },
  {
    id: 'cream', label: 'Cream', kw: ['cream', 'whip'], cat: 'dairy',
    s: [
      { d: 'M7 9h10l-1 10c-.1.8-.8 1.4-1.6 1.4H9.6C8.8 20.4 8.1 19.8 8 19L7 9z', f: P.milk },
      { d: 'M7.5 9c0-2 1-3.5 2.5-4.5.5 2 1 2.5 2 2.5s1.5-.5 2-2.5c1.5 1 2.5 2.5 2.5 4.5', f: P.white },
      { d: 'M7.5 9c0-2 1-3.5 2.5-4.5.5 2 1 2.5 2 2.5s1.5-.5 2-2.5c1.5 1 2.5 2.5 2.5 4.5', s: P.gray, w: 0.8 },
    ],
  },
  {
    id: 'feta', label: 'Feta', kw: ['feta', 'ricotta', 'cottage'], cat: 'dairy',
    s: [
      { r: [5, 9, 14, 9, 1], f: P.white },
      { r: [5, 11, 14, 3, 0], f: P.blue },
      { c: [8, 16, 0.7], f: P.gray },
      { c: [12, 16.5, 0.7], f: P.gray },
      { c: [16, 16, 0.7], f: P.gray },
    ],
  },

  // ─────────────────────────── EGGS ───────────────────────────
  {
    id: 'egg', label: 'Egg', kw: ['egg', 'eggs'], cat: 'eggs',
    s: [
      { d: 'M12 4c3.5 0 6.5 4.5 6.5 9a6.5 6.5 0 0 1-13 0C5.5 8.5 8.5 4 12 4z', f: '#fff7e8' },
      { d: 'M12 4c3.5 0 6.5 4.5 6.5 9a6.5 6.5 0 0 1-13 0C5.5 8.5 8.5 4 12 4z', s: P.sand, w: 1 },
      { c: [9.8, 10.5, 1.4], f: P.white },
    ],
  },
  {
    id: 'egg-carton', label: 'Egg Carton', kw: ['egg carton', 'dozen eggs'], cat: 'eggs',
    s: [
      { c: [8, 9.5, 2.2], f: '#fff7e8' },
      { c: [12, 9.5, 2.2], f: '#fff7e8' },
      { c: [16, 9.5, 2.2], f: '#fff7e8' },
      { r: [4, 10, 16, 8, 1.5], f: P.gray },
      { d: 'M4 10c0-1 .8-2 2-2h12c1.2 0 2 1 2 2', f: '#c3ccd4' },
      { d: 'M4 14h16', s: P.grayD, w: 1 },
    ],
  },

  // ─────────────────────────── MEAT ───────────────────────────
  {
    id: 'chicken', label: 'Chicken', kw: ['chicken', 'poultry', 'drumstick', 'thigh'], cat: 'meat',
    s: [
      { d: 'M15 4.5c2.8 0 5 2.3 5 5.2 0 2.3-1.4 4.3-3.5 5.1L12 17.2c-1.8 1.2-4.3 1-5.5-.7-1.4-1.9-.9-4.5 1-5.9l3.4-2.4C12 6.4 13.4 4.5 15 4.5z', f: '#f0b27a' },
      { d: 'M12.5 15.5 8.5 17.5', s: P.white, w: 2.4 },
      { c: [6.5, 18.5, 1.8], f: P.white },
      { c: [9, 16, 1.8], f: P.white },
    ],
  },
  {
    id: 'beef', label: 'Beef', kw: ['beef', 'steak', 'mince', 'ground beef', 'roast'], cat: 'meat',
    s: [
      { d: 'M5 12c0-4 3-7 7.5-7 3 0 5.5 1.5 6.5 4 .8 2 .5 4.5-1 6.5S13 19.5 10 19.5C6.5 19.5 5 15.5 5 12z', f: P.meat },
      { d: 'M9 9c1.5-1 3.5-1 5 .5', s: '#e8a69f', w: 1.4 },
      { c: [15.5, 15.5, 1.8], f: P.cream },
    ],
  },
  {
    id: 'pork', label: 'Pork', kw: ['pork', 'chop'], cat: 'meat',
    s: [
      { d: 'M5 12c0-4 3-7 7.5-7 3 0 5.5 1.5 6.5 4 .8 2 .5 4.5-1 6.5S13 19.5 10 19.5C6.5 19.5 5 15.5 5 12z', f: P.pork },
      { d: 'M9 9.5c1.5-1 3.5-1 5 .5', s: '#f7c4bf', w: 1.4 },
      { c: [15.5, 15.5, 2], f: P.cream },
    ],
  },
  {
    id: 'lamb', label: 'Lamb Ribs', kw: ['lamb', 'ribs', 'rib'], cat: 'meat',
    s: [
      { d: 'M9 9V6.5 M13 9V6.5 M17 9V6.5', s: P.cream, w: 2.4 },
      { c: [9, 6, 1.3], f: P.cream },
      { c: [13, 6, 1.3], f: P.cream },
      { c: [17, 6, 1.3], f: P.cream },
      { r: [5, 9, 14, 7, 2], f: P.meat },
      { d: 'M8 12.5c1.5 1.5 3 1.5 4.5 0s3-1.5 4.5 0', s: P.meatD, w: 1 },
    ],
  },
  {
    id: 'sausage', label: 'Sausage', kw: ['sausage', 'sausages', 'hot dog', 'wiener'], cat: 'meat',
    s: [
      { r: [3, 9.5, 18, 5.5, 2.75], f: P.meat },
      { d: 'M12 9.5v5.5', s: P.meatD, w: 1.4 },
      { d: 'M6 11.5h4', s: '#e8a69f', w: 1 },
    ],
  },
  {
    id: 'bacon', label: 'Bacon', kw: ['bacon'], cat: 'meat',
    s: [
      { d: 'M4 7c2-1.5 4-1.5 6 0s4 1.5 6 0 3-1 4 0v3c-1-1-2-1-4 0s-4 1.5-6 0-4-1.5-6 0V7z', f: '#e0715f' },
      { d: 'M4 14c2-1.5 4-1.5 6 0s4 1.5 6 0 3-1 4 0v3c-1-1-2-1-4 0s-4 1.5-6 0-4-1.5-6 0v-3z', f: '#e0715f' },
      { d: 'M5 8.5c1.8-1 3.7-1 5.5 0s3.7 1 5.5 0 M5 15.5c1.8-1 3.7-1 5.5 0s3.7 1 5.5 0', s: P.white, w: 0.9 },
    ],
  },
  {
    id: 'ham', label: 'Ham', kw: ['ham', 'prosciutto', 'jamon'], cat: 'meat',
    s: [
      { d: 'M12 4.5c4 0 7 3 7 7 0 4.5-3.5 8-7.5 8S4 16 4 11.5C4 8 8 4.5 12 4.5z', f: '#ef9a9a' },
      { c: [12, 12, 2.2], f: P.cream },
      { c: [10.3, 13.8, 1.5], f: P.cream },
      { d: 'M8 9c1-1.5 2.5-2.5 4-2.8', s: '#f7c4bf', w: 1.2 },
    ],
  },
  {
    id: 'deli', label: 'Deli Meat', kw: ['deli', 'cold cut', 'turkey breast', 'ham slice', 'salami'], cat: 'meat',
    s: [
      { e: [12, 15.5, 8, 3], f: P.gray },
      { e: [12, 13, 6.5, 2.8], f: P.pork },
      { e: [12, 10.5, 5.5, 2.5], f: '#f2b8b2' },
      { e: [12, 8.5, 4.5, 2.2], f: P.pork },
    ],
  },

  // ─────────────────────────── SEAFOOD ───────────────────────────
  {
    id: 'fish', label: 'Fish', kw: ['fish', 'cod', 'tilapia', 'snapper', 'whitefish'], cat: 'seafood',
    s: [
      { d: 'M4 12c2.5-3.5 6-5.5 9.5-5.5 2.5 0 4.5 1 6 2.5l2.5-2v10L19.5 15c-1.5 1.5-3.5 2.5-6 2.5C10 17.5 6.5 15.5 4 12z', f: P.blue },
      { c: [8, 11, 1], f: P.white },
      { c: [8.2, 11, 0.45], f: P.dark },
      { d: 'M11 9c1 1.5 1 4.5 0 6', s: P.blueD, w: 1 },
    ],
  },
  {
    id: 'salmon', label: 'Salmon', kw: ['salmon'], cat: 'seafood',
    s: [
      { d: 'M4.5 9.5C8 7 13 7 17 9.5l3 2.5-3 2.5c-4 2.5-9 2.5-12.5 0-1.5-1.5-1.5-4 0-5z', f: '#f2957f' },
      { d: 'M8 9l2 3-2 3 M12 8.5l2 3.5-2 3.5 M16 9.5l1.5 2.5-1.5 2.5', s: P.white, w: 1.2 },
    ],
  },
  {
    id: 'shrimp', label: 'Shrimp', kw: ['shrimp', 'prawn', 'prawns'], cat: 'seafood',
    s: [
      { d: 'M15 5c3.5 0 6 2.5 6 5.5 0 4-3.5 6.5-7 6.5h-3c-1.5 0-2.5 1-2.5 2.5 0 1 .8 2 2 2.5', s: P.orange, w: 3 },
      { d: 'M8.5 21.5 6 23l.5-3z', f: P.orange },
      { d: 'M14 8.5l2.5 1.5 M13 12l3 1', s: P.orangeD, w: 1.2 },
      { c: [15.5, 6.5, 0.6], f: P.dark },
    ],
  },
  {
    id: 'tuna-can', label: 'Canned Tuna', kw: ['tuna', 'canned fish'], cat: 'seafood',
    s: [
      { r: [6, 8, 12, 12, 1.5], f: P.blueD },
      { e: [12, 8, 6, 1.8], f: P.grayD },
      { r: [6, 12, 12, 5, 0], f: P.cream },
      { d: 'M9 14.5c1-1 2-1.5 3-1.5s2 .5 3 1.5', s: P.blueD, w: 1.2 },
    ],
  },
  {
    id: 'crab', label: 'Crab', kw: ['crab'], cat: 'seafood',
    s: [
      { d: 'M8.5 12 6.5 10 M15.5 12l2-2 M9 16.5 6.5 18 M15 16.5l2.5 1.5', s: P.red, w: 1.8 },
      { e: [12, 14, 5, 3.8], f: P.red },
      { c: [6, 9, 2.2], f: P.red },
      { c: [18, 9, 2.2], f: P.red },
      { c: [10, 11, 0.8], f: P.dark },
      { c: [14, 11, 0.8], f: P.dark },
    ],
  },
  {
    id: 'octopus', label: 'Squid / Octopus', kw: ['squid', 'octopus', 'calamari'], cat: 'seafood',
    s: [
      { d: 'M12 4c3.5 0 6 2.5 6 5.5 0 2-1 3.5-2.5 4.5', f: P.pink },
      { d: 'M12 4c-3.5 0-6 2.5-6 5.5 0 2 1 3.5 2.5 4.5', f: P.pink },
      { c: [12, 8.5, 4.8], f: P.pink },
      { d: 'M8 13.5c-.5 2.5 0 4.5 1 6 M12 14v6 M16 13.5c.5 2.5 0 4.5-1 6', s: P.pink, w: 2 },
      { c: [10.5, 8, 0.8], f: P.white },
      { c: [13.5, 8, 0.8], f: P.white },
    ],
  },

  // ─────────────────────────── PANTRY STAPLES ───────────────────────────
  {
    id: 'rice', label: 'Rice', kw: ['rice', 'jasmine', 'basmati', 'arborio'], cat: 'staples',
    s: [
      { r: [6, 7, 12, 14, 2], f: P.cream },
      { r: [6, 7, 12, 3, 1.5], f: P.beige },
      { e: [12, 15.5, 3.5, 4], f: '#f7f1e3' },
      { c: [11, 14.5, 0.45], f: P.sand },
      { c: [13, 15.5, 0.45], f: P.sand },
      { c: [11.5, 16.8, 0.45], f: P.sand },
      { d: 'M9 11h6', s: P.brown, w: 1 },
    ],
  },
  {
    id: 'flour', label: 'Flour', kw: ['flour'], cat: 'staples',
    s: [
      { r: [6, 7, 12, 14, 2], f: '#f3ede2' },
      { r: [6, 7, 12, 3, 1.5], f: P.sand },
      { d: 'M12 12v6 M12 14c-1.5-.5-2.5-1.5-3-3 1.5.3 2.5 1 3 3z M12 14c1.5-.5 2.5-1.5 3-3-1.5.3-2.5 1-3 3z', s: P.brownD, w: 1.2 },
    ],
  },
  {
    id: 'sugar', label: 'Sugar', kw: ['sugar'], cat: 'staples',
    s: [
      { r: [6, 8, 12, 12, 1.5], f: P.white },
      { r: [6, 8, 12, 3, 1], f: P.pink },
      { c: [9.5, 14.5, 0.5], f: P.gray },
      { c: [13, 13.5, 0.5], f: P.gray },
      { c: [15, 15.5, 0.5], f: P.gray },
      { c: [11, 16.5, 0.5], f: P.gray },
    ],
  },
  {
    id: 'salt', label: 'Salt', kw: ['salt'], cat: 'staples',
    s: [
      { r: [7, 7, 10, 13, 1.5], f: P.white },
      { r: [7, 7, 10, 3, 1], f: P.blueD },
      { c: [10, 13, 0.4], f: P.gray },
      { c: [13.5, 12.5, 0.4], f: P.gray },
      { c: [11.5, 15, 0.4], f: P.gray },
      { c: [14.5, 15.5, 0.4], f: P.gray },
      { d: 'M10 17.5h4', s: P.gray, w: 1 },
    ],
  },
  {
    id: 'oil', label: 'Cooking Oil', kw: ['oil', 'cooking oil', 'vegetable oil', 'sunflower'], cat: 'staples',
    s: [
      { d: 'M10 4h4v3l1.5 2.5V19c0 1.1-.9 2-2 2h-3c-1.1 0-2-.9-2-2V9.5L10 7V4z', f: P.yellow },
      { r: [9.5, 2.5, 5, 2, 0.8], f: P.orangeD },
      { r: [8.5, 12, 7, 4, 0.8], f: P.cream },
    ],
  },
  {
    id: 'vinegar', label: 'Vinegar', kw: ['vinegar'], cat: 'staples',
    s: [
      { d: 'M10 4h4v3l1.5 2.5V19c0 1.1-.9 2-2 2h-3c-1.1 0-2-.9-2-2V9.5L10 7V4z', f: P.dark },
      { r: [9.5, 2.5, 5, 2, 0.8], f: P.brownD },
      { r: [8.5, 12, 7, 4, 0.8], f: P.cream },
    ],
  },
  {
    id: 'honey', label: 'Honey', kw: ['honey'], cat: 'staples',
    s: [
      { r: [6, 8, 12, 12, 3], f: P.yellow },
      { r: [7, 5, 10, 3, 1], f: P.brown },
      { r: [8, 12, 8, 4, 1], f: P.cream },
      { d: 'M12 12.8l.9 1.6 1.6.3-1.2 1.1.3 1.7-1.6-.9-1.6.9.3-1.7-1.2-1.1 1.6-.3z', f: P.orangeD },
    ],
  },
  {
    id: 'maple', label: 'Maple Syrup', kw: ['maple', 'syrup'], cat: 'staples',
    s: [
      { d: 'M10 4h4v2.5l2 3V19c0 1.1-.9 2-2 2H10c-1.1 0-2-.9-2-2V9.5l2-3V4z', f: P.orange },
      { r: [9.5, 2.5, 5, 2, 0.8], f: P.brownD },
      { d: 'M12 11.5c1.5-1 3-.5 3.5.8-.8.8-2 1.2-3.5.8-1.5.4-2.7 0-3.5-.8.5-1.3 2-1.8 3.5-.8z', f: P.greenD },
    ],
  },
  {
    id: 'peanut-butter', label: 'Peanut Butter', kw: ['peanut butter', 'pb', 'nut butter'], cat: 'staples',
    s: [
      { r: [6, 8, 12, 12, 2.5], f: P.orange },
      { r: [6.5, 5, 11, 3, 1], f: P.brownD },
      { r: [8, 12, 8, 4, 1], f: P.cream },
      { c: [12, 14, 1.4], f: P.brown },
    ],
  },
  {
    id: 'jam', label: 'Jam / Jelly', kw: ['jam', 'jelly', 'marmalade', 'preserve'], cat: 'staples',
    s: [
      { r: [6, 8, 12, 12, 3], f: P.pink },
      { r: [7, 5, 10, 3, 1], f: P.red },
      { r: [8, 12, 8, 4, 1], f: P.cream },
      { c: [12, 14, 1.2], f: P.red },
    ],
  },
  {
    id: 'cereal', label: 'Cereal', kw: ['cereal', 'cornflakes', 'flakes'], cat: 'staples',
    s: [
      { r: [6, 5, 12, 15, 1.5], f: P.blue },
      { r: [8, 9, 8, 6, 1], f: P.cream },
      { c: [10.5, 12, 1], f: P.yellow },
      { c: [13.5, 12, 1], f: P.yellow },
      { c: [12, 14, 1], f: P.yellow },
      { d: 'M8 7.5h8', s: P.blueD, w: 1.2 },
    ],
  },
  {
    id: 'oats', label: 'Oats', kw: ['oat', 'oats', 'oatmeal', 'porridge'], cat: 'staples',
    s: [
      { r: [6, 6, 12, 14, 1.5], f: P.beige },
      { d: 'M12 10v8 M12 13c-1.8-.5-3-1.7-3.5-3.5 1.8.3 3 1.2 3.5 3.5z M12 13c1.8-.5 3-1.7 3.5-3.5-1.8.3-3 1.2-3.5 3.5z M12 16c-1.8-.5-3-1.7-3.5-3.5 1.8.3 3 1.2 3.5 3.5z M12 16c1.8-.5 3-1.7 3.5-3.5-1.8.3-3 1.2-3.5 3.5z', s: P.brownD, w: 1.1 },
    ],
  },
  {
    id: 'breadcrumbs', label: 'Breadcrumbs', kw: ['breadcrumb', 'panko'], cat: 'staples',
    s: [
      { r: [6, 7, 12, 14, 2], f: P.sand },
      { r: [6, 7, 12, 3, 1.5], f: P.brown },
      { r: [8.5, 12, 7, 5, 1], f: P.cream },
      { c: [10.5, 14, 0.5], f: P.sand },
      { c: [13, 15, 0.5], f: P.sand },
      { c: [11.5, 16, 0.5], f: P.sand },
    ],
  },
  {
    id: 'quinoa', label: 'Quinoa', kw: ['quinoa'], cat: 'staples',
    s: [
      { r: [6, 7, 12, 14, 2], f: P.purple },
      { r: [8.5, 12, 7, 5, 1], f: P.cream },
      { c: [10.5, 14, 0.5], f: P.purple },
      { c: [13, 15, 0.5], f: P.purple },
      { c: [11.5, 16, 0.5], f: P.purple },
      { d: 'M9 10h6', s: P.white, w: 1 },
    ],
  },
  {
    id: 'lentils', label: 'Lentils', kw: ['lentil', 'lentils'], cat: 'staples',
    s: [
      { r: [6, 8, 12, 12, 2.5], f: P.orange },
      { r: [6.5, 5, 11, 3, 1], f: P.brownD },
      { r: [8, 12, 8, 4, 1], f: P.cream },
      { c: [10.5, 14, 0.9], f: P.orangeD },
      { c: [13.5, 14, 0.9], f: P.orangeD },
    ],
  },
  {
    id: 'beans', label: 'Canned Beans', kw: ['bean', 'beans', 'kidney', 'canned'], cat: 'staples',
    s: [
      { r: [6, 8, 12, 12, 1.5], f: P.red },
      { e: [12, 8, 6, 1.8], f: P.grayD },
      { r: [6, 12, 12, 5, 0], f: P.cream },
      { e: [10, 14.5, 1.6, 1], f: P.meatD },
      { e: [14, 14.5, 1.6, 1], f: P.meatD },
    ],
  },

  // ─────────────────────────── NOODLES / RICE / PASTA ───────────────────────────
  {
    id: 'pasta', label: 'Pasta', kw: ['pasta', 'penne', 'fusilli', 'elbow'], cat: 'noodles',
    s: [
      { r: [5, 6, 14, 15, 1.5], f: P.red },
      { r: [7.5, 10, 9, 7, 1], f: P.cream },
      { d: 'M9 11v5 M12 11v5 M15 11v5', s: P.sand, w: 1.4 },
      { d: 'M7 8h10', s: P.redD, w: 1.2 },
    ],
  },
  {
    id: 'spaghetti', label: 'Spaghetti', kw: ['spaghetti', 'linguine'], cat: 'noodles',
    s: [
      { d: 'M7 5c0 8 0 12 1 14 M10 4.5c.5 8 .5 12 0 15 M14 4.5c-.5 8-.5 12 0 15 M17 5c0 8 0 12-1 14', s: P.yellow, w: 1.8 },
      { r: [6, 10, 12, 3, 0], f: P.orange },
      { d: 'M8 11.5h8', s: P.white, w: 1 },
    ],
  },
  {
    id: 'noodles', label: 'Noodles', kw: ['noodle', 'noodles', 'udon', 'soba', 'wonton'], cat: 'noodles',
    s: [
      { r: [5, 5, 14, 15, 2], f: P.orange },
      { d: 'M7 9c1.5-1 3-1 4.5 0s3 1 4.5 0 M7 12c1.5-1 3-1 4.5 0s3 1 4.5 0', s: P.cream, w: 1.6 },
      { c: [12, 16.5, 2], f: P.cream },
    ],
  },
  {
    id: 'ramen', label: 'Ramen Bowl', kw: ['ramen', 'instant noodles', 'cup noodle'], cat: 'noodles',
    s: [
      { d: 'M9 8c0-1.5 1-1.5 1-3 M13 8c0-1.5 1-1.5 1-3', s: P.gray, w: 1.4 },
      { d: 'M4 12h16c0 4.5-3.5 8-8 8s-8-3.5-8-8z', f: P.blue },
      { d: 'M6.5 12c1-2 2.5-3.5 4-3.5 M10.5 12c1-2 2.5-3.5 4-3.5 M14.5 12c.8-1.5 1.8-2.8 3-3.5', s: P.yellow, w: 1.4 },
      { c: [13.5, 14.5, 1.2], f: P.cream },
    ],
  },
  {
    id: 'bread', label: 'Bread', kw: ['bread', 'loaf', 'sandwich bread', 'sourdough', 'baguette', 'toast'], cat: 'baking',
    s: [
      { d: 'M4.5 12.5C4.5 9.5 7.5 7 12 7s7.5 2.5 7.5 5.5c0 1-.7 1.8-1.5 2.2V17c0 1.1-.9 2-2 2H8c-1.1 0-2-.9-2-2v-2.8c-.8-.4-1.5-1.2-1.5-2.2z', f: P.sand },
      { d: 'M9 10.5c.5 1 .5 2.5 0 4 M12.5 10.5c.5 1 .5 2.5 0 4 M16 10.5c.5 1 .5 2.5 0 4', s: P.brownD, w: 1 },
    ],
  },
  {
    id: 'tortilla', label: 'Tortillas', kw: ['tortilla', 'wrap', 'flatbread', 'pita', 'lavash'], cat: 'noodles',
    s: [
      { e: [12, 16, 8, 3.2], f: P.sand },
      { e: [12, 13, 7, 3], f: P.beige },
      { e: [12, 10.5, 6, 2.8], f: P.sand },
      { c: [10, 10.5, 0.5], f: P.brownD },
      { c: [14, 10.5, 0.5], f: P.brownD },
    ],
  },

  // ─────────────────────────── SAUCES & CONDIMENTS ───────────────────────────
  {
    id: 'ketchup', label: 'Ketchup', kw: ['ketchup', 'tomato sauce'], cat: 'sauces',
    s: [
      { d: 'M10 3h4l.5 3 2 3v9c0 1.7-1.3 3-3 3h-3c-1.7 0-3-1.3-3-3v-9l2-3L10 3z', f: P.red },
      { r: [10, 1.8, 4, 1.8, 0.6], f: P.dark },
      { r: [8.5, 11, 7, 4, 0.8], f: P.white },
    ],
  },
  {
    id: 'mustard', label: 'Mustard', kw: ['mustard'], cat: 'sauces',
    s: [
      { d: 'M10 3h4l.5 3 2 3v9c0 1.7-1.3 3-3 3h-3c-1.7 0-3-1.3-3-3v-9l2-3L10 3z', f: P.yellow },
      { r: [10, 1.8, 4, 1.8, 0.6], f: P.yellowD },
      { r: [8.5, 11, 7, 4, 0.8], f: P.cream },
    ],
  },
  {
    id: 'soy-sauce', label: 'Soy Sauce', kw: ['soy sauce', 'soy'], cat: 'sauces',
    s: [
      { d: 'M10.5 2.5h3v3l1.5 2.5V19c0 1.1-.9 2-2 2h-2c-1.1 0-2-.9-2-2V8l1.5-2.5v-3z', f: P.dark },
      { r: [9, 11, 6, 5, 0.8], f: P.cream },
      { c: [12, 13.5, 1], f: P.red },
    ],
  },
  {
    id: 'bbq', label: 'BBQ Sauce', kw: ['bbq', 'barbecue'], cat: 'sauces',
    s: [
      { r: [6, 8, 12, 12, 2.5], f: P.dark },
      { r: [6.5, 5, 11, 3, 1], f: P.brownD },
      { r: [8, 12, 8, 4, 1], f: P.cream },
      { d: 'M9.5 14h5', s: P.brownD, w: 1 },
    ],
  },
  {
    id: 'mayo', label: 'Mayonnaise', kw: ['mayo', 'mayonnaise', 'aioli'], cat: 'sauces',
    s: [
      { d: 'M10 3.5h4l.5 2.5 2 3v9c0 1.7-1.3 3-3 3h-3c-1.7 0-3-1.3-3-3v-9l2-3 .5-2.5z', f: P.white },
      { r: [10, 2, 4, 1.8, 0.6], f: P.gray },
      { r: [8.5, 11.5, 7, 4, 0.8], f: P.yellow },
    ],
  },
  {
    id: 'hot-sauce', label: 'Hot Sauce', kw: ['hot sauce', 'chili sauce', 'sriracha', 'tabasco', 'chilli'], cat: 'sauces',
    s: [
      { d: 'M11 3h2.5l.5 2.5 1.5 2.5V18c0 1.1-.9 2-2 2h-2c-1.1 0-2-.9-2-2V8l1.5-2.5V3z', f: P.red },
      { r: [10.5, 1.5, 3.5, 2, 0.6], f: P.yellow },
      { r: [9.5, 11, 5, 4, 0.8], f: P.cream },
    ],
  },
  {
    id: 'oyster-sauce', label: 'Oyster Sauce', kw: ['oyster sauce'], cat: 'sauces',
    s: [
      { d: 'M10.5 2.5h3v3l1.5 2.5V19c0 1.1-.9 2-2 2h-2c-1.1 0-2-.9-2-2V8l1.5-2.5v-3z', f: P.brownD },
      { r: [9, 11, 6, 5, 0.8], f: P.cream },
      { e: [12, 13.5, 1.6, 1], f: P.brown },
    ],
  },
  {
    id: 'fish-sauce', label: 'Fish Sauce', kw: ['fish sauce'], cat: 'sauces',
    s: [
      { d: 'M10.5 2.5h3v3l1.5 2.5V19c0 1.1-.9 2-2 2h-2c-1.1 0-2-.9-2-2V8l1.5-2.5v-3z', f: P.blueD },
      { r: [9, 11, 6, 5, 0.8], f: P.cream },
      { d: 'M10 13.5c.7-.8 1.3-1 2-1s1.3.2 2 1', s: P.blueD, w: 1.2 },
    ],
  },
  {
    id: 'olive-oil', label: 'Olive Oil', kw: ['olive oil', 'olive'], cat: 'sauces',
    s: [
      { d: 'M10.5 2.5h3v4.5l2 3V19c0 1.1-.9 2-2 2h-3c-1.1 0-2-.9-2-2V10l2-3V2.5z', f: P.greenD },
      { r: [10, 1, 4, 2, 0.6], f: P.yellowD },
      { r: [9, 13, 6, 4.5, 0.8], f: P.cream },
      { c: [12, 15.2, 1.2], f: P.green },
    ],
  },
  {
    id: 'balsamic', label: 'Balsamic Vinegar', kw: ['balsamic'], cat: 'sauces',
    s: [
      { d: 'M10.5 3h3v4l2 3V19c0 1.1-.9 2-2 2h-3c-1.1 0-2-.9-2-2V10l2-3V3z', f: P.dark },
      { r: [10.5, 1.5, 3, 2, 0.6], f: P.brown },
      { r: [9, 13, 6, 4.5, 0.8], f: P.cream },
    ],
  },
  {
    id: 'salsa', label: 'Salsa', kw: ['salsa'], cat: 'sauces',
    s: [
      { r: [6, 8, 12, 12, 2.5], f: P.red },
      { r: [6.5, 5, 11, 3, 1], f: P.greenD },
      { r: [8, 12, 8, 4, 1], f: P.cream },
      { c: [10.5, 14, 0.8], f: P.red },
      { c: [13.5, 14, 0.8], f: P.green },
    ],
  },
  {
    id: 'pesto', label: 'Pesto', kw: ['pesto'], cat: 'sauces',
    s: [
      { r: [6, 8, 12, 12, 2.5], f: P.greenD },
      { r: [6.5, 5, 11, 3, 1], f: P.brown },
      { r: [8, 12, 8, 4, 1], f: P.cream },
      { c: [12, 14, 1.2], f: P.green },
    ],
  },
  {
    id: 'hummus', label: 'Hummus', kw: ['hummus'], cat: 'sauces',
    s: [
      { d: 'M6 9h12l-1.2 9c-.1 1-1 1.8-2 1.8H9.2c-1 0-1.9-.8-2-1.8L6 9z', f: P.cream },
      { r: [5, 7, 14, 2.5, 1.2], f: P.beige },
      { d: 'M9 14c1-1.5 3-1.5 4 0s3 1.5 4 0', s: P.sand, w: 1.4 },
    ],
  },
  {
    id: 'miso', label: 'Miso Paste', kw: ['miso'], cat: 'sauces',
    s: [
      { r: [6, 8, 12, 12, 2.5], f: P.beige },
      { r: [6.5, 5, 11, 3, 1], f: P.brownD },
      { r: [8, 12, 8, 4, 1], f: P.cream },
      { c: [12, 14, 1.2], f: P.sand },
    ],
  },
  {
    id: 'tomato-paste', label: 'Tomato Paste', kw: ['tomato paste', 'tomato puree', 'concentrate'], cat: 'sauces',
    s: [
      { d: 'M9 4h6v2l1 1.5V18c0 .8-.7 1.5-1.5 1.5h-5C8.7 19.5 8 18.8 8 18V7.5L9 6V4z', f: P.red },
      { r: [10, 2, 4, 2, 0.6], f: P.dark },
      { r: [9.5, 11, 5, 4, 0.8], f: P.cream },
    ],
  },

  // ─────────────────────────── SPICES & HERBS ───────────────────────────
  {
    id: 'pepper', label: 'Black Pepper', kw: ['pepper', 'black pepper'], cat: 'spices',
    s: [
      { r: [6, 8, 12, 12, 2.5], f: P.dark },
      { r: [6.5, 5, 11, 3, 1], f: P.brownD },
      { r: [8, 12, 8, 4, 1], f: P.cream },
      { c: [10.5, 14, 0.5], f: P.dark },
      { c: [13.5, 14, 0.5], f: P.dark },
    ],
  },
  {
    id: 'chili', label: 'Chili / Chilli', kw: ['chili', 'chilli', 'jalapeno', 'chile', 'chili flakes'], cat: 'spices',
    s: [
      { d: 'M6 5c2-.8 4 0 4.5 2 .3 1.3-.4 2.4-1.5 3 2 1.5 3.2 3.8 3.2 6.2 0 2.3-1.2 4.2-3 5-1.2-1.2-1.8-3-1.5-5C8 14.5 9 12.5 10 11 8 10.5 5.5 8 6 5z', f: P.red },
      { d: 'M10 7c.5-1.5 1.5-2.5 3-3', s: P.greenD, w: 1.6 },
      { d: 'M15.5 9c1.2-.4 2.4.2 2.7 1.3.2.8-.2 1.6-.9 2 1.3.9 2 2.3 2 3.8 0 1.4-.7 2.5-1.8 3-.7-.7-1.1-1.8-.9-3 .1-1.2.7-2.3 1.4-3.3-1.2-.3-2.8-1.6-2.5-3.8z', f: P.redD },
    ],
  },
  {
    id: 'cinnamon', label: 'Cinnamon', kw: ['cinnamon', 'clove', 'nutmeg'], cat: 'spices',
    s: [
      { r: [4, 8, 7, 3, 1.5], f: P.brown },
      { r: [4, 12.5, 7, 3, 1.5], f: P.brownD },
      { r: [8, 10.2, 7, 3, 1.5], f: P.sand },
      { c: [14.5, 11.7, 1.5], f: P.brown },
      { c: [10.5, 14, 1.5], f: P.brownD },
      { c: [10.5, 9.5, 1.5], f: P.brown },
    ],
  },
  {
    id: 'turmeric', label: 'Turmeric', kw: ['turmeric', 'curcumin'], cat: 'spices',
    s: [
      { r: [6, 8, 12, 12, 2.5], f: P.orange },
      { r: [6.5, 5, 11, 3, 1], f: P.brownD },
      { r: [8, 12, 8, 4, 1], f: P.cream },
      { c: [12, 14, 1.2], f: P.orangeD },
    ],
  },
  {
    id: 'spice-jar', label: 'Spice Jar', kw: ['spice', 'spices', 'seasoning', 'paprika', 'cumin', 'coriander', 'curry', 'garam masala'], cat: 'spices',
    s: [
      { r: [6, 8, 12, 12, 2.5], f: P.yellow },
      { r: [6.5, 5, 11, 3, 1], f: P.brownD },
      { r: [8, 12, 8, 4, 1], f: P.cream },
      { c: [10.5, 14, 0.5], f: P.orangeD },
      { c: [13.5, 14, 0.5], f: P.orangeD },
    ],
  },
  {
    id: 'herb-bundle', label: 'Dried Herb Bundle', kw: ['dried herb', 'herb bundle', 'dill', 'oregano', 'marjoram'], cat: 'spices',
    s: [
      { d: 'M8 20c1-5 3-9 6-12 M11 20c.5-4 2-8 5-11 M13.5 20c.5-3.5 2-7 4.5-9', s: P.greenD, w: 1.6 },
      { d: 'M9 16c1.5.8 3.5.8 5 0', s: P.orangeD, w: 2 },
      { d: 'M14 8l2-1.5 M12 11l-2-1.5', s: P.greenD, w: 1.4 },
    ],
  },
  {
    id: 'vanilla', label: 'Vanilla', kw: ['vanilla'], cat: 'spices',
    s: [
      { d: 'M7 4c-1 5-1 10 1 15 M12 4c-1 5-1 10 1 15 M17 4c-1 5-1 10 1 15', s: P.brownD, w: 2 },
      { d: 'M6 12c3 1.2 9 1.2 12 0', s: P.orangeD, w: 1.8 },
    ],
  },
  {
    id: 'sesame', label: 'Sesame Seeds', kw: ['sesame'], cat: 'spices',
    s: [
      { r: [6, 8, 12, 12, 2.5], f: P.cream },
      { r: [6.5, 5, 11, 3, 1], f: P.brownD },
      { r: [8, 12, 8, 4, 1], f: P.yellow },
      { c: [10.5, 14, 0.5], f: P.brown },
      { c: [13.5, 14, 0.5], f: P.brown },
    ],
  },

  // ─────────────────────────── SNACKS & SWEETS ───────────────────────────
  {
    id: 'crackers', label: 'Crackers', kw: ['cracker', 'crackers', 'crispbread'], cat: 'snacks',
    s: [
      { r: [5, 7, 14, 12, 1.5], f: P.orange },
      { r: [7.5, 9.5, 9, 7, 1], f: P.cream },
      { r: [10, 12, 4, 2, 0.5], f: P.sand },
      { d: 'M7 8.5h10', s: P.orangeD, w: 1.2 },
    ],
  },
  {
    id: 'chips', label: 'Chips / Potato Crisps', kw: ['chip', 'chips', 'crisp', 'fries', 'potato chips'], cat: 'snacks',
    s: [
      { d: 'M7.5 3.5h9L18 6.5v12l-1.5 2h-9L6 18.5v-12l1.5-3z', f: P.yellow },
      { d: 'M6 6.5 7.5 4.5 9 6.5 10.5 4.5 12 6.5 13.5 4.5 15 6.5 16.5 4.5 18 6.5', s: P.orangeD, w: 1.2 },
      { d: 'M12 10.5c2 0 3.5 1.2 3.5 3s-1.5 3-3.5 3-3.5-1.2-3.5-3 1.5-3 3.5-3z', f: P.orange },
    ],
  },
  {
    id: 'cookie', label: 'Cookie', kw: ['cookie', 'cookies', 'biscuit', 'biscuits'], cat: 'snacks',
    s: [
      { c: [12, 12, 7.5], f: P.sand },
      { c: [9.5, 10, 0.9], f: P.brownD },
      { c: [14, 9.5, 0.9], f: P.brownD },
      { c: [12.5, 13.5, 0.9], f: P.brownD },
      { c: [9, 14.5, 0.9], f: P.brownD },
      { c: [15, 14, 0.9], f: P.brownD },
    ],
  },
  {
    id: 'chocolate', label: 'Chocolate', kw: ['chocolate', 'choc'], cat: 'snacks',
    s: [
      { r: [5, 6, 14, 13, 1.5], f: P.brownD },
      { d: 'M9.5 6v13 M14.5 6v13 M5 10.5h14 M5 15h14', s: '#6d4c41', w: 1.2 },
      { d: 'M5 6c1-1.5 3-2.5 5-2.5', s: '#6d4c41', w: 1.4 },
    ],
  },
  {
    id: 'candy', label: 'Candy', kw: ['candy', 'sweet', 'lolly', 'toffee'], cat: 'snacks',
    s: [
      { d: 'M8.5 12 5 9l.5 3L5 15l3.5-3z', f: P.pink },
      { d: 'M15.5 12 19 9l-.5 3 .5 3-3.5-3z', f: P.pink },
      { c: [12, 12, 3.5], f: P.pink },
      { c: [11, 11, 1], f: '#f9c3d9' },
    ],
  },
  {
    id: 'popcorn', label: 'Popcorn', kw: ['popcorn'], cat: 'snacks',
    s: [
      { d: 'M6 9h12l-1.5 11h-9L6 9z', f: P.red },
      { d: 'M9 9l1 11 M15 9l-1 11', s: P.white, w: 2 },
      { c: [9, 7.5, 1.8], f: P.cream },
      { c: [12, 6.5, 2], f: P.cream },
      { c: [15, 7.5, 1.8], f: P.cream },
    ],
  },
  {
    id: 'almond', label: 'Nuts / Almonds', kw: ['almond', 'nuts', 'nut', 'cashew', 'walnut', 'pecan', 'hazelnut'], cat: 'snacks',
    s: [
      { d: 'M9 5c2.8 0 5 2.5 5 5.5S11.8 16 9 16 4 13.5 4 10.5 6.2 5 9 5z', f: P.sand },
      { d: 'M16 9.5c1.8 0 3.2 1.6 3.2 3.6S17.8 16.5 16 16.5s-3.2-1.4-3.2-3.4 1.4-3.6 3.2-3.6z', f: P.beige },
      { d: 'M7 8c1.2-.8 2.8-.8 4 0', s: P.brownD, w: 1 },
      { d: 'M14.5 11.5c.8-.5 1.7-.5 2.5 0', s: P.brownD, w: 1 },
    ],
  },
  {
    id: 'peanut', label: 'Peanuts', kw: ['peanut', 'peanuts'], cat: 'snacks',
    s: [
      { d: 'M8.5 4.5c2.5 0 4 1.8 4 3.7 0 .9-.4 1.7-1 2.4.6.7 1 1.6 1 2.6 0 2-1.5 3.8-4 3.8s-4-1.8-4-3.8c0-1 .4-1.9 1-2.6-.6-.7-1-1.5-1-2.4 0-1.9 1.5-3.7 4-3.7z', f: P.sand },
      { d: 'M8.5 11.5c1.5.5 2.5.5 4 0', s: P.brownD, w: 1 },
      { c: [7.5, 8.5, 0.6], f: P.brownD },
      { c: [9.5, 14.5, 0.6], f: P.brownD },
    ],
  },
  {
    id: 'dried-fruit', label: 'Dried Fruit', kw: ['dried fruit', 'raisin', 'dried cranberry', 'apricot', 'dates'], cat: 'snacks',
    s: [
      { d: 'M7.5 4h9L18 7v12l-1.5 2h-9L6 19V7l1.5-3z', f: P.orange },
      { r: [8.5, 10, 7, 6, 1], f: P.cream },
      { c: [10.5, 12.5, 0.9], f: P.red },
      { c: [13.5, 13.5, 0.9], f: P.purple },
      { d: 'M6 7 7.5 5 9 7 10.5 5 12 7 13.5 5 15 7 16.5 5 18 7', s: P.orangeD, w: 1.1 },
    ],
  },
  {
    id: 'granola', label: 'Granola / Muesli', kw: ['granola', 'muesli', 'trail mix'], cat: 'snacks',
    s: [
      { r: [5, 6, 14, 14, 2], f: P.beige },
      { r: [7.5, 10, 9, 7, 1], f: P.cream },
      { c: [10, 12.5, 0.9], f: P.brown },
      { c: [14, 13.5, 0.9], f: P.sand },
      { c: [11.5, 15.5, 0.9], f: P.purple },
      { d: 'M7 8h10', s: P.brown, w: 1.2 },
    ],
  },

  // ─────────────────────────── BAKING ───────────────────────────
  {
    id: 'cake', label: 'Cake', kw: ['cake', 'layer cake'], cat: 'baking',
    s: [
      { r: [5, 12, 14, 7, 1.5], f: P.pink },
      { r: [5, 9, 14, 4, 1.5], f: P.cream },
      { c: [12, 7.5, 1.5], f: P.red },
      { d: 'M8 15.5h8', s: P.white, w: 1.2 },
    ],
  },
  {
    id: 'cupcake', label: 'Cupcake', kw: ['cupcake', 'muffin'], cat: 'baking',
    s: [
      { d: 'M8 12h8l-1 7c-.1.8-.8 1.4-1.6 1.4h-2.8c-.8 0-1.5-.6-1.6-1.4L8 12z', f: P.sand },
      { d: 'M8 12c-1.5 0-2.5-1.2-2.5-2.5C5.5 8 7 6.5 9 6.5c.5-1.5 1.8-2.5 3-2.5s2.5 1 3 2.5c2 0 3.5 1.5 3.5 3 0 1.3-1 2.5-2.5 2.5', f: P.cream },
      { c: [12, 4, 1.2], f: P.red },
    ],
  },
  {
    id: 'baking-powder', label: 'Baking Powder', kw: ['baking powder', 'baking soda', 'leavening'], cat: 'baking',
    s: [
      { r: [6, 6, 12, 14, 2], f: P.gray },
      { r: [8, 10, 8, 5, 1], f: P.white },
      { c: [10, 12.5, 0.5], f: P.gray },
      { c: [13, 13.5, 0.5], f: P.gray },
      { d: 'M12 15.5l.7 1.3 1.3.2-1 .9.3 1.3-1.3-.7-1.3.7.3-1.3-1-.9 1.3-.2z', f: P.blue },
    ],
  },
  {
    id: 'choc-chips', label: 'Chocolate Chips', kw: ['chocolate chip', 'choc chip'], cat: 'baking',
    s: [
      { r: [6, 6, 12, 15, 2], f: P.brownD },
      { r: [8.5, 10, 7, 7, 1], f: P.cream },
      { c: [10.5, 12.5, 0.9], f: P.brownD },
      { c: [13.5, 14, 0.9], f: P.brownD },
      { c: [11.5, 15.5, 0.9], f: P.brownD },
      { d: 'M7 8h10', s: '#6d4c41', w: 1.2 },
    ],
  },
  {
    id: 'icing', label: 'Icing / Frosting', kw: ['icing', 'frosting', 'whipped topping'], cat: 'baking',
    s: [
      { r: [6, 8, 12, 12, 2.5], f: P.cream },
      { r: [6.5, 5, 11, 3, 1], f: P.pink },
      { r: [8, 12, 8, 4, 1], f: P.pink },
      { d: 'M10 14h4', s: P.white, w: 1.2 },
    ],
  },

  // ─────────────────────────── BEVERAGES ───────────────────────────
  {
    id: 'coffee', label: 'Coffee', kw: ['coffee', 'espresso', 'latte', 'beans'], cat: 'beverages',
    s: [
      { d: 'M9 6c0-1.5 1-1.5 1-3 M13 6c0-1.5 1-1.5 1-3', s: P.gray, w: 1.4 },
      { d: 'M5 9h11v6c0 2.8-2.2 5-5 5H10c-2.8 0-5-2.2-5-5V9z', f: P.cream },
      { d: 'M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16', s: P.cream, w: 1.8 },
      { d: 'M4 20.5h13', s: P.gray, w: 1.4 },
    ],
  },
  {
    id: 'tea', label: 'Tea', kw: ['tea', 'teabag', 'green tea', 'herbal'], cat: 'beverages',
    s: [
      { d: 'M12 8V5', s: P.gray, w: 1.2 },
      { r: [10.5, 3, 3, 2.5, 0.5], f: P.leaf },
      { d: 'M8 8h8l-1 8c-.2 1.5-1.3 2.5-3 2.5s-2.8-1-3-2.5L8 8z', f: P.beige },
      { d: 'M9.5 11c1 .8 4 .8 5 0', s: P.sand, w: 1 },
    ],
  },
  {
    id: 'juice', label: 'Juice', kw: ['juice', 'orange juice', 'apple juice'], cat: 'beverages',
    s: [
      { d: 'M7 6l2-3h4l2 3', f: P.orangeD },
      { r: [7, 6, 10, 14, 1], f: P.orange },
      { c: [12, 13, 2.8], f: P.cream },
      { c: [12, 13, 1.8], f: P.yellow },
      { d: 'M12 10.5c.3-1 .9-1.6 1.8-1.8-.2 1-.8 1.6-1.8 1.8z', f: P.greenD },
    ],
  },
  {
    id: 'soda', label: 'Soda / Soft Drink', kw: ['soda', 'cola', 'soft drink', 'fizzy', 'sparkling'], cat: 'beverages',
    s: [
      { r: [7, 5, 10, 15, 2], f: P.blue },
      { e: [12, 5.5, 5, 1.5], f: P.grayD },
      { r: [7, 10, 10, 5, 0], f: P.cream },
      { d: 'M9.5 12.5h5', s: P.blueD, w: 1.2 },
    ],
  },
  {
    id: 'water', label: 'Water', kw: ['water', 'sparkling water', 'mineral water'], cat: 'beverages',
    s: [
      { d: 'M10 3h4v3l1.5 2.5V19c0 1.1-.9 2-2 2h-3c-1.1 0-2-.9-2-2V8.5L10 6V3z', f: P.blue },
      { r: [9.5, 1.5, 5, 2, 0.7], f: P.blueD },
      { r: [8.5, 11, 7, 4, 0.8], f: P.white },
    ],
  },
  {
    id: 'wine', label: 'Wine', kw: ['wine', 'red wine', 'white wine'], cat: 'beverages',
    s: [
      { d: 'M10.5 2.5h3v5l2 3V19c0 1.1-.9 2-2 2h-3c-1.1 0-2-.9-2-2V10.5l2-3v-5z', f: P.purple },
      { r: [9, 13, 6, 4, 0.8], f: P.cream },
    ],
  },
  {
    id: 'beer', label: 'Beer', kw: ['beer', 'ale', 'lager'], cat: 'beverages',
    s: [
      { d: 'M10.5 2.5h3v5l2 3V19c0 1.1-.9 2-2 2h-3c-1.1 0-2-.9-2-2V10.5l2-3v-5z', f: '#c8873a' },
      { r: [9, 13, 6, 4, 0.8], f: P.cream },
      { d: 'M10.5 15h3', s: '#c8873a', w: 1.2 },
    ],
  },
  {
    id: 'smoothie', label: 'Smoothie', kw: ['smoothie', 'shake', 'milkshake'], cat: 'beverages',
    s: [
      { d: 'M13 6l2-4', s: P.greenD, w: 1.6 },
      { d: 'M7 6h10l-1.2 13c-.1 1-.9 1.8-2 1.8H10.2c-1.1 0-1.9-.8-2-1.8L7 6z', f: P.pink },
      { c: [10, 12, 1], f: P.purple },
      { c: [13.5, 14, 1], f: P.orange },
    ],
  },
  {
    id: 'coconut-water', label: 'Coconut Water', kw: ['coconut', 'coconut water'], cat: 'beverages',
    s: [
      { d: 'M10 3h4v3l1.5 2.5V19c0 1.1-.9 2-2 2h-3c-1.1 0-2-.9-2-2V8.5L10 6V3z', f: P.teal },
      { r: [9.5, 1.5, 5, 2, 0.7], f: P.greenD },
      { c: [12, 13, 2.5], f: P.cream },
      { c: [12, 13, 1.5], f: P.sand },
    ],
  },

  // ─────────────────────────── FROZEN ───────────────────────────
  {
    id: 'ice-cream', label: 'Ice Cream', kw: ['ice cream', 'gelato', 'sundae'], cat: 'frozen',
    s: [
      { d: 'M8 11h8l-4 9z', f: P.sand },
      { d: 'M9.5 13l3 6.5 M14.5 13l-3 6.5 M12 13v7', s: P.brownD, w: 0.7 },
      { c: [12, 8, 4.5], f: P.pink },
      { d: 'M8.5 10.5c.5 1.2 1.5 1.8 2.5 1.5', s: P.pink, w: 1.4 },
    ],
  },
  {
    id: 'frozen-pizza', label: 'Frozen Pizza', kw: ['pizza', 'pizza box'], cat: 'frozen',
    s: [
      { r: [4, 7, 16, 11, 1.5], f: P.blueD },
      { r: [6.5, 9.5, 11, 6, 1], f: P.cream },
      { d: 'M12 9.5v6 M8.5 11l7 3 M15.5 11l-7 3', s: P.yellow, w: 1.4 },
      { c: [10.5, 12.5, 0.6], f: P.red },
      { c: [13.5, 13.5, 0.6], f: P.red },
    ],
  },
  {
    id: 'frozen-veg', label: 'Frozen Vegetables', kw: ['frozen veg', 'frozen vegetable', 'frozen peas', 'frozen corn', 'vegetable mix'], cat: 'frozen',
    s: [
      { r: [6, 6, 12, 15, 2], f: P.greenD },
      { r: [8.5, 10, 7, 7, 1], f: P.cream },
      { c: [10.5, 12.5, 0.9], f: P.green },
      { c: [13.5, 14, 0.9], f: P.yellow },
      { d: 'M9 8h6', s: P.leaf, w: 1.2 },
    ],
  },
  {
    id: 'dumpling', label: 'Dumplings / Gyoza', kw: ['dumpling', 'dim sum', 'gyoza', 'ravioli', 'dumplings', 'potsticker'], cat: 'frozen',
    s: [
      { d: 'M12 8c3 0 5 2 5 4.5S15 17 12 17s-5-2-5-4.5S9 8 12 8z', f: P.cream },
      { d: 'M9.5 9.5c.5 1.5.5 4 0 5.5 M12 9v6.5 M14.5 9.5c-.5 1.5-.5 4 0 5.5', s: P.sand, w: 1 },
      { d: 'M4.5 18.5c1.5 0 2.5 1 2.5 2.5H2c0-1.5 1-2.5 2.5-2.5z', f: P.cream },
      { d: 'M17 18.5c1.5 0 2.5 1 2.5 2.5h-5c0-1.5 1-2.5 2.5-2.5z', f: P.cream },
    ],
  },
  {
    id: 'mochi', label: 'Mochi / Ice Mochi', kw: ['mochi', 'dango'], cat: 'frozen',
    s: [
      { e: [12, 13, 6, 4.5], f: P.pink },
      { d: 'M6.5 11.5c1.5-1 9.5-1 11 0l-.5 1.5c-1.5-.8-8.5-.8-10 0z', f: '#f9c3d9' },
      { c: [12, 14.5, 1], f: P.purple },
    ],
  },
  {
    id: 'popsicle', label: 'Popsicle', kw: ['popsicle', 'ice lolly', 'pops'], cat: 'frozen',
    s: [
      { r: [8.5, 3.5, 7, 13, 3], f: P.orange },
      { r: [8.5, 3.5, 7, 4, 3], f: P.yellow },
      { r: [11, 16.5, 2, 5, 1], f: P.sand },
    ],
  },
  {
    id: 'frozen-fish', label: 'Frozen Fish', kw: ['frozen fish', 'frozen salmon', 'frozen shrimp', 'frozen prawn'], cat: 'frozen',
    s: [
      { d: 'M4 12c2.5-3.5 6-5.5 9.5-5.5 2.5 0 4.5 1 6 2.5l2.5-2v10L19.5 15c-1.5 1.5-3.5 2.5-6 2.5C10 17.5 6.5 15.5 4 12z', f: P.blue },
      { d: 'M8 10l1.5 2-1.5 2 M12 9.5l1.5 2.5-1.5 2.5', s: P.white, w: 1.2 },
      { c: [8, 11, 0.9], f: P.white },
    ],
  },
  {
    id: 'frozen-fruit', label: 'Frozen Fruit / Berries', kw: ['frozen fruit', 'frozen berries', 'frozen banana', 'frozen mango'], cat: 'frozen',
    s: [
      { r: [6, 6, 12, 15, 2], f: P.purple },
      { r: [8.5, 10, 7, 7, 1], f: P.cream },
      { c: [10.5, 12.5, 0.9], f: P.red },
      { c: [13.5, 13.5, 0.9], f: P.purple },
      { c: [12, 15.5, 0.9], f: P.orange },
      { d: 'M9 8h6', s: P.pink, w: 1.2 },
    ],
  },

  // ─────────────────────────── HOUSEHOLD ───────────────────────────
  {
    id: 'dish-soap', label: 'Dish Soap', kw: ['dish soap', 'dishwashing', 'dish liquid'], cat: 'household',
    s: [
      { d: 'M9 8c0-1.5.5-2.5 1.5-3.5L10 3h4l-.5 1.5C15.5 5.5 16 6.5 16 8v10c0 1.1-.9 2-2 2h-6c-1.1 0-2-.9-2-2V8z', f: P.teal },
      { r: [9.5, 1, 5, 2.5, 0.8], f: P.blueD },
      { r: [8.5, 11, 7, 5, 1], f: P.white },
      { c: [15, 6, 1], f: P.white },
      { c: [17, 8, 0.7], f: P.white },
    ],
  },
  {
    id: 'detergent', label: 'Laundry Detergent', kw: ['detergent', 'laundry', 'fabric softener'], cat: 'household',
    s: [
      { d: 'M9 8c0-1.5.5-2.5 1.5-3.5L10 3h4l-.5 1.5C15.5 5.5 16 6.5 16 8v10c0 1.1-.9 2-2 2h-6c-1.1 0-2-.9-2-2V8z', f: P.blue },
      { r: [9.5, 1, 5, 2.5, 0.8], f: P.blueD },
      { r: [8.5, 11, 7, 5, 1], f: P.white },
      { d: 'M10.5 13.5l1 1.8 1.8-.3-1.3 1.2.4 1.8-1.9-1-1.9 1 .4-1.8-1.3-1.2 1.8.3z', f: P.blueD },
    ],
  },
  {
    id: 'paper-towel', label: 'Paper Towels', kw: ['paper towel', 'tissue', 'paper towel roll'], cat: 'household',
    s: [
      { e: [12, 12, 7, 8], f: P.white },
      { e: [12, 12, 2.5, 3.5], f: P.gray },
      { d: 'M5 12c0 1.5.8 2.5 2 3', s: P.gray, w: 1 },
      { d: 'M19 12c0 1.5-.8 2.5-2 3', s: P.gray, w: 1 },
    ],
  },
  {
    id: 'trash-bag', label: 'Trash Bags', kw: ['trash bag', 'garbage bag', 'bin liner'], cat: 'household',
    s: [
      { d: 'M10 8l2-3 2 3', f: P.grayD },
      { d: 'M7 8c-1.5 3-2 6-1 9 .8 2.5 3 4 6 4s5.2-1.5 6-4c1-3 .5-6-1-9', f: P.gray },
      { d: 'M7 8c2.5 1.2 7.5 1.2 10 0', s: P.grayD, w: 1.2 },
    ],
  },
  {
    id: 'foil', label: 'Aluminum Foil', kw: ['foil', 'aluminum', 'aluminium'], cat: 'household',
    s: [
      { r: [5, 7, 14, 10, 1.5], f: P.gray },
      { d: 'M5 10.5h14', s: P.grayD, w: 1.2 },
      { r: [7, 12.5, 10, 3, 0.8], f: P.white },
    ],
  },
  {
    id: 'cling-wrap', label: 'Cling Wrap', kw: ['cling', 'wrap', 'plastic wrap', 'food wrap'], cat: 'household',
    s: [
      { e: [12, 12, 7, 8], f: '#cfe3f5' },
      { e: [12, 12, 2.5, 3.5], f: P.blue },
      { d: 'M5.5 9.5c2-1.5 11-1.5 13 0', s: P.blue, w: 1 },
    ],
  },
  {
    id: 'sponge', label: 'Sponge / Scrubbers', kw: ['sponge', 'scrubber', 'cleaning brush'], cat: 'household',
    s: [
      { r: [5, 8, 14, 9, 2], f: P.yellow },
      { d: 'M5 12.5h14', s: P.teal, w: 2.4 },
      { c: [9, 15.5, 0.6], f: P.yellowD },
      { c: [13, 15.8, 0.6], f: P.yellowD },
      { c: [11, 10, 0.6], f: P.yellowD },
    ],
  },
]

export const iconById = Object.fromEntries(ICONS.map((i) => [i.id, i]))

export const FALLBACK_ICON = {
  id: 'box',
  label: 'Product',
  kw: [],
  cat: 'staples',
  s: [
    { r: [4, 7, 16, 13, 2], f: P.beige },
    { d: 'M4 10h16', s: P.sand, w: 1.2 },
    { d: 'M9 4.5h6l1.5 2.5h-9L9 4.5z', f: P.sand },
    { c: [12, 14.5, 2], f: P.sand },
  ],
}

export function renderShape(sh, i) {
  if (sh.d !== undefined && sh.f) return <path key={i} d={sh.d} fill={sh.f} />
  if (sh.d !== undefined && sh.s)
    return (
      <path key={i} d={sh.d} fill="none" stroke={sh.s} strokeWidth={sh.w || 1.5} strokeLinecap="round" strokeLinejoin="round" />
    )
  if (sh.c) return <circle key={i} cx={sh.c[0]} cy={sh.c[1]} r={sh.c[2]} fill={sh.f} />
  if (sh.e) return <ellipse key={i} cx={sh.e[0]} cy={sh.e[1]} rx={sh.e[2]} ry={sh.e[3]} fill={sh.f} />
  if (sh.r)
    return <rect key={i} x={sh.r[0]} y={sh.r[1]} width={sh.r[2]} height={sh.r[3]} rx={sh.r[4] || 0} fill={sh.f} />
  if (sh.p) return <polygon key={i} points={sh.p.map((p) => p.join(',')).join(' ')} fill={sh.f} />
  return null
}

export function FoodIcon({ iconId, size = 44, tint, className = '', title }) {
  const ic = iconById[iconId] || FALLBACK_ICON
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label={title || ic.label}
    >
      {tint && <rect x="0.5" y="0.5" width="23" height="23" rx="5.5" fill={tint} opacity="0.18" />}
      {ic.s.map(renderShape)}
    </svg>
  )
}

export const TINTS = [
  '',
  '#f4c542',
  '#f0913f',
  '#e05252',
  '#f291b5',
  '#9b7fd4',
  '#5f9fd6',
  '#4fb8a8',
  '#6fae4e',
  '#9c7a5b',
  '#78838c',
]
