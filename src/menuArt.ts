// Pictures and colors for the menu. The dining hall data has no photos, so each dish gets a
// food emoji picked from the words in its name, and each station gets its own color.

export type DishPicture = { emoji: string; label: string }

// Checked in order and the first match wins, so the more specific words come first:
// "Chicken Gumbo" is a soup before it is chicken, and "Caesar Dressing" is a dressing,
// not a salad.
const NAME_RULES: [RegExp, string, string][] = [
  [/dressing|syrup|sauce|ketchup|mustard|mayo|chutney|relish|jelly|honey|salsa/, '🫙', 'Sauce'],
  [/peanut butter|nutella/, '🥜', 'Spread'],
  [/soup|gumbo|chili|broth|stew|chowder/, '🍲', 'Soup'],
  [/pizza/, '🍕', 'Pizza'],
  [/burger/, '🍔', 'Burger'],
  [/sandwich|sub\b|wrap\b|panini/, '🥪', 'Sandwich'],
  [/taco|burrito|quesadilla|enchilada|nacho/, '🌮', 'Taco'],
  [/egg roll|dumpling|potsticker|spring roll/, '🥟', 'Dumpling'],
  [/stir fry|stir-fry/, '🥘', 'Stir fry'],
  [/noodle|chow mein|lo mein|\bchae\b|ramen|pho\b|pad thai|udon/, '🍜', 'Noodles'],
  [
    /pasta|penne|spaghetti|macaroni|lasagna|linguine|rigatoni|fettuccine|ravioli|meatball/,
    '🍝',
    'Pasta',
  ],
  [/sushi/, '🍣', 'Sushi'],
  [/shrimp/, '🍤', 'Shrimp'],
  [/tuna|salmon|fish|cod\b|tilapia|catfish/, '🐟', 'Fish'],
  [/\beggs?\b|omelet|frittata/, '🍳', 'Eggs'],
  [/chicken|turkey/, '🍗', 'Chicken'],
  [/bacon/, '🥓', 'Bacon'],
  [/beef|steak|pork|lamb|\bham\b|salami|sausage|brisket|gyro/, '🥩', 'Meat'],
  [/tofu|tempeh|seitan|falafel/, '🌱', 'Tofu'],
  [/hummus|chickpea|garbanzo|beans?\b|lentil/, '🫘', 'Beans'],
  [/salad|greens|lettuce|spinach|spring mix|kale|fattoush/, '🥗', 'Salad'],
  [/fries/, '🍟', 'Fries'],
  [/potato|hashbrown/, '🥔', 'Potato'],
  [/rice|quinoa|farro|spelt|couscous|grain/, '🍚', 'Grains'],
  [/bagel/, '🥯', 'Bagel'],
  [/pancake|waffle/, '🥞', 'Pancakes'],
  [/bread|bun\b|buns\b|naan|pita|toast|cornbread|muffin|croissant|biscuit/, '🍞', 'Bread'],
  [/cookie/, '🍪', 'Cookie'],
  [/donut|doughnut/, '🍩', 'Donut'],
  [/\bpie\b/, '🥧', 'Pie'],
  [/cake|brownie|danish|treats?\b/, '🍰', 'Cake'],
  [/ice cream|soft serve|frozen yogurt/, '🍦', 'Ice cream'],
  [/yogurt|oatmeal|cereal|granola/, '🥣', 'Bowl'],
  [/milk/, '🥛', 'Milk'],
  [/coffee|tea\b|cappuccino|hot chocolate/, '☕', 'Hot drink'],
  [/juice|soda|coke|sprite|lemonade|powerade|root beer|fanta|pibb|mello/, '🥤', 'Drink'],
  [/broccoli/, '🥦', 'Broccoli'],
  [/carrot/, '🥕', 'Carrots'],
  [/corn\b/, '🌽', 'Corn'],
  [/tomato/, '🍅', 'Tomato'],
  [/mushroom/, '🍄', 'Mushrooms'],
  [/pepper\b|peppers\b|jalape/, '🫑', 'Peppers'],
  [/cucumber|pickle/, '🥒', 'Cucumber'],
  [/avocado/, '🥑', 'Avocado'],
  [/onion/, '🧅', 'Onion'],
  [/banana/, '🍌', 'Banana'],
  [/pineapple/, '🍍', 'Pineapple'],
  [/\bapples?\b|applesauce/, '🍎', 'Apple'],
  [/orange|clementine/, '🍊', 'Orange'],
  [/\bpears?\b/, '🍐', 'Pear'],
  [/strawberr/, '🍓', 'Strawberries'],
  [/kiwi/, '🥝', 'Kiwi'],
  [/melon|cantaloupe|honeydew/, '🍈', 'Melon'],
  [/grape/, '🍇', 'Grapes'],
  [/cheese|feta|parmesan|mozzarella|cheddar|provolone/, '🧀', 'Cheese'],
]

const CATEGORY_PICTURES: Record<string, DishPicture> = {
  Vegetables: { emoji: '🥕', label: 'Vegetables' },
  Fruits: { emoji: '🍎', label: 'Fruit' },
  Desserts: { emoji: '🍰', label: 'Dessert' },
  Soups: { emoji: '🍲', label: 'Soup' },
  Breads: { emoji: '🍞', label: 'Bread' },
  Starches: { emoji: '🍚', label: 'Grains' },
  Beverages: { emoji: '🥤', label: 'Drink' },
  Cereals: { emoji: '🥣', label: 'Cereal' },
  'Salads & Salad Bar': { emoji: '🥗', label: 'Salad' },
  Cheeses: { emoji: '🧀', label: 'Cheese' },
  Sauces: { emoji: '🫙', label: 'Sauce' },
  'Dressings & Condiments': { emoji: '🫙', label: 'Sauce' },
}

const ANY_DISH: DishPicture = { emoji: '🍽️', label: 'Dish' }

/** A food picture for a dish, from words in its name, else its menu category. */
export function dishPicture(name: string, category: string): DishPicture {
  const lowerName = name.toLowerCase()
  const rule = NAME_RULES.find(([pattern]) => pattern.test(lowerName))
  if (rule) return { emoji: rule[1], label: rule[2] }
  return CATEGORY_PICTURES[category] ?? ANY_DISH
}

// Colors for the stations Daniyal sees most, chosen to suit each one's food. All are
// dark enough to read white text on, and light tints of them sit behind the pictures.
const KNOWN_STATION_COLORS: Record<string, string> = {
  Grillworks: '#e8890c',
  'Fusion 48': '#e0413a',
  'Saporito Pizza': '#2f9e44',
  'Saporito Pasta': '#2b8a3e',
  'Grains & Greens': '#66a80f',
  Latitude: '#1c7ed6',
  'Cafe a la Crumb': '#d6336c',
}

const OTHER_STATION_COLORS = ['#7048e8', '#0c8599', '#e8590c', '#c2255c', '#5f3dc4', '#1971c2']

/** A color for a station, the same one every time the station appears. */
export function stationColor(stationName: string): string {
  const known = KNOWN_STATION_COLORS[stationName]
  if (known) return known
  let hash = 0
  for (const character of stationName) hash = (hash * 31 + character.charCodeAt(0)) >>> 0
  return OTHER_STATION_COLORS[hash % OTHER_STATION_COLORS.length]
}
