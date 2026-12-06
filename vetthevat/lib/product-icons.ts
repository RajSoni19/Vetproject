// A picture for each product in ORS, chosen from its name (no external images, works offline).
// The first matching rule wins, so specific foods come before broad groups ("onion" before "veg").
const RULES: [RegExp, string][] = [
  // Specific items first, so "Mango Chutney" is a jar, "Ginger Syrup" a drink, "Powder free Gloves" gloves.
  [/ice ?cream|kulfi|gelato|sorbet|\b\d+(?:\.\d+)?\s*(?:litre|liter|ltr|l)\s+tub\b/i, "🍨"], [/mojito|cocktail|margarita|pina colada|daiquiri/i, "🍹"],
  [/glove/i, "🧤"], [/chutney|sauce|ketchup|mayo|pickle|vinegar|puree|purée/i, "🫙"], [/juice|cordial|syrup|syrop|monin/i, "🧃"], [/samosa|pakora|spring roll/i, "🥟"], [/gas cylinder|co2|beverage gas/i, "🧯"],
  [/ginger ale|ginger beer|cola|coke|pepsi|fanta|sprite|lemonade|tonic|soda|postmix|7up/i, "🥤"], [/cider|beer|lager|keg|cobra|kingfisher|moretti|corona|heineken|fosters|madri|tusker/i, "🍺"],
  [/cabbage|lettuce|kale|cavolo/i, "🥬"], [/spinach|palak|methi|coriander|dhaniya|mint|basil|herb|parsley|curry leaf/i, "🌿"],
  [/garlic/i, "🧄"], [/onion|shallot|leek/i, "🧅"], [/chill?i|chilly|jalape/i, "🌶️"], [/capsicum|pepper(?!mint)/i, "🫑"],
  [/potato|aloo/i, "🥔"], [/tomato/i, "🍅"], [/carrot/i, "🥕"], [/aubergine|brinjal|eggplant/i, "🍆"], [/cucumber|courgette|zucchini/i, "🥒"],
  [/broccoli|cauliflower/i, "🥦"], [/mushroom/i, "🍄"], [/okra|bhindi|bean|peas?\b|chickpea|lentil|dal\b|daal/i, "🫘"], [/corn|sweetcorn/i, "🌽"],
  [/ginger/i, "🫚"], [/lemon|lime/i, "🍋"], [/apple|appletiser/i, "🍎"], [/banana/i, "🍌"], [/mango/i, "🥭"], [/orange/i, "🍊"], [/pineapple/i, "🍍"],
  [/grape|wine|merlot|malbec|sauvignon|prosecco|zinfandel|spumante|champagne/i, "🍷"], [/beer|lager|keg|cobra|kingfisher|moretti|corona|heineken|fosters|madri|tusker|cider/i, "🍺"],
  [/whisky|whiskey|vodka|gin\b|rum\b|tequila|liqueur|brandy|cointreau|bacardi|laphroaig|chivas|grouse/i, "🥃"],
  [/cola|coke|pepsi|fanta|sprite|lemonade|tonic|soda|ginger ale|ginger beer|postmix|7up/i, "🥤"], [/juice|rubicon|cordial|syrup|syrop|monin/i, "🧃"],
  [/water|harrogate|still|sparkling/i, "💧"], [/milk|cream|yoghurt|yogurt/i, "🥛"], [/paneer|cheese|mozzarella|cheddar/i, "🧀"], [/butter|ghee/i, "🧈"],
  [/egg/i, "🥚"], [/chicken|poultry/i, "🍗"], [/lamb|mutton|beef|meat|keema|mince/i, "🥩"], [/fish|prawn|shrimp|salmon/i, "🐟"],
  [/rice|basmati/i, "🍚"], [/flour|atta|maida|besan|semolina/i, "🌾"], [/bread|naan|roti|bun|chapati|paratha/i, "🍞"], [/noodle|pasta|spaghetti/i, "🍜"],
  [/samosa|pakora|spring roll/i, "🥟"], [/oil\b|olive/i, "🫒"], [/salt|sugar|spice|masala|powder|turmeric|cumin|jeera/i, "🧂"],
  [/coconut/i, "🥥"], [/nut|cashew|almond|peanut|pistachio/i, "🥜"], [/chutney|sauce|ketchup|mayo|pickle|puree/i, "🫙"], [/ice cream|ices|dessert/i, "🍨"],
  [/coffee/i, "☕"], [/tea\b|chai/i, "🍵"], [/gas cylinder|co2|beverage gas/i, "🧯"],
  [/cleaner|bleach|descaler|detergent|washing up|soap|sanitiser|dettol|spray/i, "🧴"], [/glove/i, "🧤"],
  [/napkin|tissue|toilet roll|paper|roll\b|centrefeed/i, "🧻"], [/container|foil|box|bag|sack|lid|cup|straw|carton|tray/i, "📦"],
  [/deposit|delivery|charge/i, "🚚"], [/fruit|veg|vegetable/i, "🥗"]
];

export function productIcon(name: string): string | null {
  for (const [pattern, icon] of RULES) if (pattern.test(name)) return icon;
  return null;
}

// Soft background colour for the letter tile when no picture matches (stable per product name).
const TONES = ["bg-emerald-100 text-emerald-800", "bg-amber-100 text-amber-800", "bg-sky-100 text-sky-800", "bg-rose-100 text-rose-800", "bg-violet-100 text-violet-800", "bg-lime-100 text-lime-800"];
export function productTone(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length];
}
