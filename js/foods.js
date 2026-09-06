/**
 * Offline food database.
 *
 * `kcal` is energy per 100 g (or per 100 ml for drinks), which is how
 * nutrition data is actually published; `portions` are [label, grams] pairs so
 * people can log "1 medium apple" instead of weighing it. Values are rounded
 * USDA FoodData Central figures for the raw or cooked state named in the entry.
 *
 * This ships with the page, so a lookup costs no network request and works
 * offline. Anything not in here can still be logged by typing the calories in
 * by hand, or by searching Open Food Facts (see searchOpenFoodFacts).
 */
const FOOD_DB = [
  // --- Fruit ---
  { name: 'Apple', kcal: 52, portions: [['1 medium', 182], ['1 small', 149], ['100 g', 100]] },
  { name: 'Banana', kcal: 89, portions: [['1 medium', 118], ['1 large', 136], ['100 g', 100]] },
  { name: 'Orange', kcal: 47, portions: [['1 medium', 131], ['100 g', 100]] },
  { name: 'Strawberries', kcal: 32, portions: [['1 cup sliced', 166], ['100 g', 100]] },
  { name: 'Blueberries', kcal: 57, portions: [['1 cup', 148], ['100 g', 100]] },
  { name: 'Raspberries', kcal: 52, portions: [['1 cup', 123], ['100 g', 100]] },
  { name: 'Blackberries', kcal: 43, portions: [['1 cup', 144], ['100 g', 100]] },
  { name: 'Grapes', kcal: 69, portions: [['1 cup', 151], ['100 g', 100]] },
  { name: 'Watermelon', kcal: 30, portions: [['1 cup diced', 152], ['100 g', 100]] },
  { name: 'Cantaloupe', kcal: 34, portions: [['1 cup diced', 160], ['100 g', 100]] },
  { name: 'Mango', kcal: 60, portions: [['1 cup sliced', 165], ['1 medium', 336], ['100 g', 100]] },
  { name: 'Pineapple', kcal: 50, portions: [['1 cup chunks', 165], ['100 g', 100]] },
  { name: 'Peach', kcal: 39, portions: [['1 medium', 150], ['100 g', 100]] },
  { name: 'Pear', kcal: 57, portions: [['1 medium', 178], ['100 g', 100]] },
  { name: 'Plum', kcal: 46, portions: [['1 medium', 66], ['100 g', 100]] },
  { name: 'Apricot', kcal: 48, portions: [['1 apricot', 35], ['100 g', 100]] },
  { name: 'Kiwi', kcal: 61, portions: [['1 medium', 69], ['100 g', 100]] },
  { name: 'Cherries', kcal: 63, portions: [['1 cup', 154], ['100 g', 100]] },
  { name: 'Pomegranate seeds', kcal: 83, portions: [['1/2 cup', 87], ['100 g', 100]] },
  { name: 'Grapefruit', kcal: 42, portions: [['1/2 fruit', 123], ['100 g', 100]] },
  { name: 'Avocado', kcal: 160, portions: [['1/2 medium', 68], ['1 medium', 136], ['100 g', 100]] },
  { name: 'Dates, medjool', kcal: 277, portions: [['1 date', 24], ['100 g', 100]] },
  { name: 'Raisins', kcal: 299, portions: [['1/4 cup', 41], ['100 g', 100]] },
  { name: 'Lemon', kcal: 29, portions: [['1 medium', 84], ['100 g', 100]] },

  // --- Vegetables ---
  { name: 'Broccoli, raw', kcal: 34, portions: [['1 cup chopped', 91], ['100 g', 100]] },
  { name: 'Carrot', kcal: 41, portions: [['1 medium', 61], ['1 cup chopped', 128], ['100 g', 100]] },
  { name: 'Spinach, raw', kcal: 23, portions: [['1 cup', 30], ['100 g', 100]] },
  { name: 'Kale, raw', kcal: 35, portions: [['1 cup chopped', 21], ['100 g', 100]] },
  { name: 'Tomato', kcal: 18, portions: [['1 medium', 123], ['100 g', 100]] },
  { name: 'Cucumber', kcal: 15, portions: [['1 cup sliced', 119], ['100 g', 100]] },
  { name: 'Bell pepper', kcal: 31, portions: [['1 medium', 119], ['100 g', 100]] },
  { name: 'Onion', kcal: 40, portions: [['1 medium', 110], ['100 g', 100]] },
  { name: 'Lettuce, romaine', kcal: 17, portions: [['1 cup shredded', 47], ['100 g', 100]] },
  { name: 'Cauliflower', kcal: 25, portions: [['1 cup chopped', 107], ['100 g', 100]] },
  { name: 'Green beans', kcal: 31, portions: [['1 cup', 100], ['100 g', 100]] },
  { name: 'Peas, green', kcal: 81, portions: [['1 cup', 145], ['100 g', 100]] },
  { name: 'Corn, sweet, cooked', kcal: 96, portions: [['1 ear', 90], ['1 cup', 164], ['100 g', 100]] },
  { name: 'Zucchini', kcal: 17, portions: [['1 medium', 196], ['100 g', 100]] },
  { name: 'Mushrooms, white', kcal: 22, portions: [['1 cup sliced', 70], ['100 g', 100]] },
  { name: 'Asparagus', kcal: 20, portions: [['1 cup', 134], ['100 g', 100]] },
  { name: 'Celery', kcal: 16, portions: [['1 stalk', 40], ['100 g', 100]] },
  { name: 'Cabbage', kcal: 25, portions: [['1 cup shredded', 89], ['100 g', 100]] },
  { name: 'Brussels sprouts', kcal: 43, portions: [['1 cup', 88], ['100 g', 100]] },
  { name: 'Beets', kcal: 43, portions: [['1 cup', 136], ['100 g', 100]] },
  { name: 'Eggplant', kcal: 25, portions: [['1 cup cubed', 82], ['100 g', 100]] },
  { name: 'Butternut squash', kcal: 45, portions: [['1 cup cubed', 140], ['100 g', 100]] },
  { name: 'Potato, baked', kcal: 93, portions: [['1 medium', 173], ['100 g', 100]] },
  { name: 'Sweet potato, baked', kcal: 90, portions: [['1 medium', 151], ['100 g', 100]] },

  // --- Grains, bread and cereal ---
  { name: 'White rice, cooked', kcal: 130, portions: [['1 cup', 158], ['1/2 cup', 79], ['100 g', 100]] },
  { name: 'Brown rice, cooked', kcal: 112, portions: [['1 cup', 195], ['1/2 cup', 98], ['100 g', 100]] },
  { name: 'Pasta, cooked', kcal: 157, portions: [['1 cup', 140], ['100 g', 100]] },
  { name: 'Egg noodles, cooked', kcal: 138, portions: [['1 cup', 160], ['100 g', 100]] },
  { name: 'Quinoa, cooked', kcal: 120, portions: [['1 cup', 185], ['100 g', 100]] },
  { name: 'Couscous, cooked', kcal: 112, portions: [['1 cup', 157], ['100 g', 100]] },
  { name: 'Bread, white', kcal: 265, portions: [['1 slice', 29], ['100 g', 100]] },
  { name: 'Bread, whole wheat', kcal: 247, portions: [['1 slice', 32], ['100 g', 100]] },
  { name: 'Bagel, plain', kcal: 257, portions: [['1 medium', 98], ['100 g', 100]] },
  { name: 'English muffin', kcal: 227, portions: [['1 muffin', 57], ['100 g', 100]] },
  { name: 'Pita bread', kcal: 275, portions: [['1 large', 60], ['100 g', 100]] },
  { name: 'Tortilla, flour', kcal: 306, portions: [['1 medium', 45], ['100 g', 100]] },
  { name: 'Oatmeal, cooked', kcal: 71, portions: [['1 cup', 234], ['100 g', 100]] },
  { name: 'Oats, dry', kcal: 389, portions: [['1/2 cup', 40], ['100 g', 100]] },
  { name: 'Corn flakes', kcal: 357, portions: [['1 cup', 28], ['100 g', 100]] },
  { name: 'Granola', kcal: 471, portions: [['1/2 cup', 61], ['100 g', 100]] },
  { name: 'Granola bar', kcal: 471, portions: [['1 bar', 28], ['100 g', 100]] },
  { name: 'Pancake', kcal: 227, portions: [['1 medium', 77], ['100 g', 100]] },
  { name: 'Waffle', kcal: 291, portions: [['1 waffle', 75], ['100 g', 100]] },
  { name: 'Croissant', kcal: 406, portions: [['1 medium', 57], ['100 g', 100]] },
  { name: 'Saltine crackers', kcal: 421, portions: [['5 crackers', 15], ['100 g', 100]] },
  { name: 'Rice cake', kcal: 387, portions: [['1 cake', 9], ['100 g', 100]] },
  { name: 'Popcorn, air-popped', kcal: 387, portions: [['1 cup', 8], ['100 g', 100]] },

  // --- Meat, fish and eggs ---
  { name: 'Chicken breast, cooked', kcal: 165, portions: [['1 breast', 172], ['100 g', 100], ['3 oz', 85]] },
  { name: 'Chicken thigh, cooked', kcal: 209, portions: [['1 thigh', 111], ['100 g', 100]] },
  { name: 'Fried chicken', kcal: 260, portions: [['1 piece', 100], ['100 g', 100]] },
  { name: 'Ground beef, 85% lean, cooked', kcal: 250, portions: [['1 patty', 85], ['100 g', 100]] },
  { name: 'Steak, sirloin, cooked', kcal: 206, portions: [['1 steak', 200], ['100 g', 100], ['3 oz', 85]] },
  { name: 'Pork chop, cooked', kcal: 231, portions: [['1 chop', 130], ['100 g', 100]] },
  { name: 'Bacon, cooked', kcal: 541, portions: [['1 slice', 9], ['100 g', 100]] },
  { name: 'Ham, deli', kcal: 145, portions: [['1 slice', 28], ['100 g', 100]] },
  { name: 'Turkey breast, deli', kcal: 104, portions: [['1 slice', 28], ['100 g', 100]] },
  { name: 'Ground turkey, cooked', kcal: 203, portions: [['100 g', 100], ['3 oz', 85]] },
  { name: 'Pork sausage', kcal: 301, portions: [['1 link', 68], ['100 g', 100]] },
  { name: 'Hot dog, beef', kcal: 290, portions: [['1 hot dog', 52], ['100 g', 100]] },
  { name: 'Salmon, cooked', kcal: 206, portions: [['1 fillet', 154], ['100 g', 100], ['3 oz', 85]] },
  { name: 'Tuna, canned in water', kcal: 116, portions: [['1 can', 142], ['100 g', 100]] },
  { name: 'Shrimp, cooked', kcal: 99, portions: [['100 g', 100], ['3 oz', 85]] },
  { name: 'Cod, cooked', kcal: 105, portions: [['1 fillet', 180], ['100 g', 100]] },
  { name: 'Tilapia, cooked', kcal: 128, portions: [['1 fillet', 87], ['100 g', 100]] },
  { name: 'Egg, whole', kcal: 143, portions: [['1 large', 50], ['2 large', 100], ['100 g', 100]] },
  { name: 'Egg white', kcal: 52, portions: [['1 large', 33], ['100 g', 100]] },
  { name: 'Tofu, firm', kcal: 144, portions: [['1/2 cup', 126], ['100 g', 100]] },
  { name: 'Tempeh', kcal: 192, portions: [['100 g', 100], ['3 oz', 85]] },

  // --- Dairy ---
  { name: 'Milk, whole', kcal: 61, portions: [['1 cup', 244], ['100 ml', 100]] },
  { name: 'Milk, 2%', kcal: 50, portions: [['1 cup', 244], ['100 ml', 100]] },
  { name: 'Milk, skim', kcal: 34, portions: [['1 cup', 245], ['100 ml', 100]] },
  { name: 'Greek yogurt, plain nonfat', kcal: 59, portions: [['1 container', 170], ['1 cup', 245], ['100 g', 100]] },
  { name: 'Yogurt, plain whole milk', kcal: 61, portions: [['1 cup', 245], ['100 g', 100]] },
  { name: 'Cottage cheese, 2%', kcal: 84, portions: [['1/2 cup', 113], ['100 g', 100]] },
  { name: 'Cheddar cheese', kcal: 403, portions: [['1 slice', 28], ['100 g', 100]] },
  { name: 'Mozzarella cheese', kcal: 300, portions: [['1 slice', 28], ['100 g', 100]] },
  { name: 'Parmesan cheese', kcal: 431, portions: [['1 tbsp grated', 5], ['100 g', 100]] },
  { name: 'Swiss cheese', kcal: 380, portions: [['1 slice', 28], ['100 g', 100]] },
  { name: 'American cheese', kcal: 371, portions: [['1 slice', 21], ['100 g', 100]] },
  { name: 'Feta cheese', kcal: 264, portions: [['1/4 cup crumbled', 38], ['100 g', 100]] },
  { name: 'Cream cheese', kcal: 342, portions: [['1 tbsp', 14], ['100 g', 100]] },
  { name: 'Butter', kcal: 717, portions: [['1 tbsp', 14], ['1 tsp', 5], ['100 g', 100]] },
  { name: 'Heavy cream', kcal: 340, portions: [['1 tbsp', 15], ['100 ml', 100]] },
  { name: 'Sour cream', kcal: 198, portions: [['1 tbsp', 12], ['100 g', 100]] },
  { name: 'Ice cream, vanilla', kcal: 207, portions: [['1/2 cup', 66], ['100 g', 100]] },

  // --- Nuts, seeds and legumes ---
  { name: 'Almonds', kcal: 579, portions: [['1 oz (23 nuts)', 28], ['1/4 cup', 36], ['100 g', 100]] },
  { name: 'Peanuts', kcal: 567, portions: [['1 oz', 28], ['100 g', 100]] },
  { name: 'Peanut butter', kcal: 588, portions: [['1 tbsp', 16], ['2 tbsp', 32], ['100 g', 100]] },
  { name: 'Almond butter', kcal: 614, portions: [['1 tbsp', 16], ['100 g', 100]] },
  { name: 'Walnuts', kcal: 654, portions: [['1 oz', 28], ['100 g', 100]] },
  { name: 'Cashews', kcal: 553, portions: [['1 oz', 28], ['100 g', 100]] },
  { name: 'Pistachios', kcal: 560, portions: [['1 oz', 28], ['100 g', 100]] },
  { name: 'Pecans', kcal: 691, portions: [['1 oz', 28], ['100 g', 100]] },
  { name: 'Sunflower seeds', kcal: 584, portions: [['1 oz', 28], ['100 g', 100]] },
  { name: 'Chia seeds', kcal: 486, portions: [['1 tbsp', 12], ['100 g', 100]] },
  { name: 'Flaxseed', kcal: 534, portions: [['1 tbsp', 10], ['100 g', 100]] },
  { name: 'Black beans, cooked', kcal: 132, portions: [['1 cup', 172], ['100 g', 100]] },
  { name: 'Chickpeas, cooked', kcal: 164, portions: [['1 cup', 164], ['100 g', 100]] },
  { name: 'Lentils, cooked', kcal: 116, portions: [['1 cup', 198], ['100 g', 100]] },
  { name: 'Kidney beans, cooked', kcal: 127, portions: [['1 cup', 177], ['100 g', 100]] },
  { name: 'Pinto beans, cooked', kcal: 143, portions: [['1 cup', 171], ['100 g', 100]] },
  { name: 'Refried beans', kcal: 90, portions: [['1/2 cup', 119], ['100 g', 100]] },
  { name: 'Edamame', kcal: 121, portions: [['1 cup', 155], ['100 g', 100]] },
  { name: 'Hummus', kcal: 166, portions: [['2 tbsp', 30], ['100 g', 100]] },

  // --- Fats, oils and condiments ---
  { name: 'Olive oil', kcal: 884, portions: [['1 tbsp', 14], ['1 tsp', 5], ['100 ml', 100]] },
  { name: 'Vegetable oil', kcal: 884, portions: [['1 tbsp', 14], ['100 ml', 100]] },
  { name: 'Coconut oil', kcal: 862, portions: [['1 tbsp', 14], ['100 ml', 100]] },
  { name: 'Mayonnaise', kcal: 680, portions: [['1 tbsp', 14], ['100 g', 100]] },
  { name: 'Ranch dressing', kcal: 430, portions: [['2 tbsp', 30], ['100 g', 100]] },
  { name: 'Ketchup', kcal: 101, portions: [['1 tbsp', 17], ['100 g', 100]] },
  { name: 'Mustard', kcal: 66, portions: [['1 tsp', 5], ['100 g', 100]] },
  { name: 'Soy sauce', kcal: 53, portions: [['1 tbsp', 16], ['100 ml', 100]] },
  { name: 'BBQ sauce', kcal: 172, portions: [['1 tbsp', 17], ['100 g', 100]] },
  { name: 'Salsa', kcal: 36, portions: [['2 tbsp', 32], ['100 g', 100]] },
  { name: 'Guacamole', kcal: 155, portions: [['2 tbsp', 30], ['100 g', 100]] },
  { name: 'Olives', kcal: 115, portions: [['5 olives', 17], ['100 g', 100]] },
  { name: 'Honey', kcal: 304, portions: [['1 tbsp', 21], ['100 g', 100]] },
  { name: 'Maple syrup', kcal: 260, portions: [['1 tbsp', 20], ['100 ml', 100]] },
  { name: 'Sugar', kcal: 387, portions: [['1 tsp', 4], ['1 tbsp', 12], ['100 g', 100]] },
  { name: 'Jam', kcal: 278, portions: [['1 tbsp', 20], ['100 g', 100]] },

  // --- Snacks and sweets ---
  { name: 'Potato chips', kcal: 536, portions: [['1 oz', 28], ['100 g', 100]] },
  { name: 'Tortilla chips', kcal: 489, portions: [['1 oz', 28], ['100 g', 100]] },
  { name: 'Pretzels', kcal: 384, portions: [['1 oz', 28], ['100 g', 100]] },
  { name: 'Milk chocolate', kcal: 535, portions: [['1 bar', 44], ['1 oz', 28], ['100 g', 100]] },
  { name: 'Dark chocolate, 70%', kcal: 598, portions: [['1 oz', 28], ['100 g', 100]] },
  { name: 'Chocolate chip cookie', kcal: 488, portions: [['1 cookie', 28], ['100 g', 100]] },
  { name: 'Brownie', kcal: 466, portions: [['1 square', 56], ['100 g', 100]] },
  { name: 'Glazed donut', kcal: 452, portions: [['1 donut', 60], ['100 g', 100]] },
  { name: 'Blueberry muffin', kcal: 377, portions: [['1 muffin', 113], ['100 g', 100]] },
  { name: 'Frosted cake', kcal: 367, portions: [['1 slice', 95], ['100 g', 100]] },
  { name: 'Gummy candy', kcal: 316, portions: [['1 oz', 28], ['100 g', 100]] },

  // --- Prepared dishes and takeaway ---
  { name: 'Cheese pizza', kcal: 266, portions: [['1 slice', 107], ['100 g', 100]] },
  { name: 'Pepperoni pizza', kcal: 298, portions: [['1 slice', 111], ['100 g', 100]] },
  { name: 'Hamburger', kcal: 254, portions: [['1 burger', 110], ['100 g', 100]] },
  { name: 'Cheeseburger', kcal: 279, portions: [['1 burger', 133], ['100 g', 100]] },
  { name: 'French fries', kcal: 312, portions: [['1 medium serving', 117], ['100 g', 100]] },
  { name: 'Burrito', kcal: 206, portions: [['1 burrito', 250], ['100 g', 100]] },
  { name: 'Beef taco', kcal: 226, portions: [['1 taco', 102], ['100 g', 100]] },
  { name: 'Fried rice', kcal: 163, portions: [['1 cup', 198], ['100 g', 100]] },
  { name: 'Pad thai', kcal: 180, portions: [['1 cup', 200], ['100 g', 100]] },
  { name: 'Instant ramen, prepared', kcal: 188, portions: [['1 package', 225], ['100 g', 100]] },
  { name: 'Mac and cheese', kcal: 164, portions: [['1 cup', 198], ['100 g', 100]] },
  { name: 'Grilled cheese sandwich', kcal: 350, portions: [['1 sandwich', 119], ['100 g', 100]] },
  { name: 'Caesar salad with dressing', kcal: 190, portions: [['1 bowl', 200], ['100 g', 100]] },
  { name: 'Chicken noodle soup', kcal: 36, portions: [['1 cup', 241], ['100 g', 100]] },
  { name: 'Tomato soup', kcal: 32, portions: [['1 cup', 244], ['100 g', 100]] },
  { name: 'Sushi roll', kcal: 150, portions: [['1 roll (6 pcs)', 170], ['100 g', 100]] },

  // --- Drinks ---
  { name: 'Coffee, black', kcal: 1, portions: [['1 cup', 240], ['100 ml', 100]] },
  { name: 'Tea, unsweetened', kcal: 1, portions: [['1 cup', 240], ['100 ml', 100]] },
  { name: 'Latte, whole milk', kcal: 56, portions: [['12 oz', 355], ['16 oz', 473], ['100 ml', 100]] },
  { name: 'Orange juice', kcal: 45, portions: [['1 cup', 248], ['100 ml', 100]] },
  { name: 'Apple juice', kcal: 46, portions: [['1 cup', 248], ['100 ml', 100]] },
  { name: 'Cola', kcal: 42, portions: [['1 can (12 oz)', 355], ['100 ml', 100]] },
  { name: 'Sports drink', kcal: 25, portions: [['1 bottle (20 oz)', 591], ['100 ml', 100]] },
  { name: 'Energy drink', kcal: 45, portions: [['1 can (8 oz)', 240], ['100 ml', 100]] },
  { name: 'Almond milk, unsweetened', kcal: 15, portions: [['1 cup', 240], ['100 ml', 100]] },
  { name: 'Oat milk', kcal: 47, portions: [['1 cup', 240], ['100 ml', 100]] },
  { name: 'Soy milk', kcal: 54, portions: [['1 cup', 243], ['100 ml', 100]] },
  { name: 'Beer', kcal: 43, portions: [['1 can (12 oz)', 355], ['100 ml', 100]] },
  { name: 'Red wine', kcal: 85, portions: [['1 glass (5 oz)', 147], ['100 ml', 100]] },
  { name: 'White wine', kcal: 82, portions: [['1 glass (5 oz)', 147], ['100 ml', 100]] },
  { name: 'Spirits, 80 proof', kcal: 231, portions: [['1 shot (1.5 oz)', 42], ['100 ml', 100]] }
];

/**
 * Everyday staples. Without this, ties are broken by name length, which puts
 * "Chicken noodle soup" above "Chicken breast, cooked" for the query "chicken".
 */
const STAPLES = new Set([
  'Apple', 'Banana', 'Orange', 'Strawberries', 'Blueberries', 'Avocado',
  'Broccoli, raw', 'Spinach, raw', 'Carrot', 'Tomato', 'Potato, baked', 'Sweet potato, baked',
  'White rice, cooked', 'Brown rice, cooked', 'Pasta, cooked', 'Bread, whole wheat',
  'Oatmeal, cooked', 'Chicken breast, cooked', 'Ground beef, 85% lean, cooked',
  'Salmon, cooked', 'Tuna, canned in water', 'Egg, whole', 'Tofu, firm',
  'Milk, 2%', 'Greek yogurt, plain nonfat', 'Cheddar cheese', 'Butter',
  'Almonds', 'Peanut butter', 'Black beans, cooked', 'Olive oil',
  'Coffee, black', 'Cola', 'Beer', 'Red wine',
  'Cheese pizza', 'Hamburger', 'French fries', 'Potato chips', 'Milk chocolate'
]);

/**
 * Rank matches so that a prefix hit beats a word-start hit, which beats a
 * substring hit anywhere in the name. Returns at most `limit` foods.
 */
function searchFoods(query, limit = 8) {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const scored = [];
  FOOD_DB.forEach((food) => {
    const name = food.name.toLowerCase();
    const at = name.indexOf(q);
    if (at === -1) return;

    let score = 2;
    if (at === 0) score = 0;
    else if (name[at - 1] === ' ' || name[at - 1] === ',') score = 1;
    scored.push({ food, score, at, staple: STAPLES.has(food.name) ? 0 : 1 });
  });

  return scored
    .sort((a, b) =>
      a.score - b.score ||
      a.staple - b.staple ||
      a.at - b.at ||
      a.food.name.length - b.food.name.length)
    .slice(0, limit)
    .map((hit) => hit.food);
}

/** kcal for `grams` of a food whose energy is given per 100 g. */
function caloriesFor(kcalPer100, grams) {
  return Math.round((kcalPer100 * grams) / 100);
}
