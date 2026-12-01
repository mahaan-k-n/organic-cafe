"""Writes data/menu.json for The Organic Café & Bakehouse.

Source: the café's printed 3-page menu card (Google listing photos, read 29 Nov 2026). Prices are the card's,
which include GST. Coffee is not on the three card pages that were photographed; it comes from Google's
menu list, whose drink prices match the card exactly. Bakery prices are ESTIMATES (no price is published
anywhere) and are marked "est" until the owner confirms them.

Run:  python3 tools/build-tocb-menu.py
"""
import json, pathlib

# category id -> (name, prep minutes, eat minutes)
CATS = {
    'eggs':   ('Free-range eggs', 10, 15),
    'bfast':  ('Veg & vegan breakfast', 10, 15),
    'bowl':   ('Bowls', 6, 12),
    'sand':   ('Sandwiches & toasts', 8, 12),
    'salad':  ('Salads', 7, 12),
    'soup':   ('Soups', 4, 10),
    'med':    ('Mediterranean', 8, 15),
    'small':  ('Small plates', 10, 12),
    'large':  ('Large plates', 14, 20),
    'pizza':  ('Pizza', 15, 18),
    'rice':   ('Rice bowls', 9, 18),
    'hot':    ('Tea, lattes & shakes', 4, 10),
    'coffee': ('Coffee', 4, 10),
    'juice':  ('Juices, mocktails & ferments', 4, 10),
    'bake':   ('Bakery', 1, 10),
    'addon':  ('Add-ons', 1, 0),
}
LUNCH = {'soup', 'med', 'small', 'large', 'pizza', 'rice'}   # the card's lunch menu, 12 pm to 9 pm

# (id, name, price, description, flags, kcal, protein)
# flags: D dairy · G gluten · N nuts/sesame/soy · E egg · S seasonal · V vegan · O vegan option · P popular
M = {
 'eggs': [
  ('ros', 'Ros Omelette', 200, 'Indian-style omelette served with spiced tomato sauce.', 'E', 250, 14),
  ('ftoast', 'French Toast', 200, 'Bread soaked in egg and cinnamon, fried, served with syrup.', 'EGD', 320, 10),
  ('pancakes', 'Pan Cakes', 180, 'Fluffy pancakes made from ragi or oat flour.', 'EGO', 280, 8),
  ('shakshouka', 'Shakshouka', 220, 'Poached eggs in a spicy tomato and pepper sauce.', 'EP', 220, 13),
  ('tocbbf', 'TOCB Breakfast', 260, 'A new, special spread curated every day.', 'EDG', 180, 5),
  ('akoori', 'Akoori on Toast', 200, 'Parsi-style scrambled eggs with spices on toast.', 'EG', 290, 14),
 ],
 'bfast': [
  ('dosa', 'Dosa / Pesarettu', 180, 'Thin South Indian crepes made from lentil batter.', 'V', 180, 5),
  ('idli', 'Thatte / Button Idli', 180, 'Steamed South Indian red or white rice and lentil cakes.', 'V', 150, 5),
  ('muesli', 'Muesli Bowl', 240, 'Organic in-house muesli with honey, milk, fresh fruits and nuts.', 'DN', 420, 12),
  ('fruitbowl', 'Assorted Fruit Bowl', 200, 'Seasonal fruit medley, refreshing and vitamin-rich.', 'VS', 180, 3),
 ],
 'bowl': [
  ('protbrew', 'Protein Brew', 280, 'High-protein smoothie with peanut butter, protein mix, granola, cacao nibs and cold brew.', 'DN', 450, 22),
  ('avolicious', 'Avo-licious', 280, 'Avocado, coconut and in-house protein mix.', 'NS', 400, 18),
  ('dragon', 'Dragon Bloom', 280, 'Dragon fruit purée topped with nuts, seeds and granola.', 'NS', 360, 9),
  ('gutglow', 'Gut Glow', 280, 'Papaya, tahini, flaxseeds and granola for digestive health.', 'N', 340, 8),
  ('cacao', 'Cacao', 280, 'Smooth cacao blend topped with nibs, nuts or seeds.', 'N', 380, 10),
  ('detox', 'Detox Elixir', 280, 'Musk melon with organic spirulina and alkaline matcha.', 'S', 220, 7),
 ],
 'sand': [
  ('club', 'Club Croissant', 240, 'Layered croissant sandwich with veggies, cheese and egg (optional).', 'GDE', 400, 12),
  ('spinach', 'Spinach Corn & Bell Peppers', 220, 'Multigrain bread filled with spinach, sweet corn and roasted bell peppers.', 'GD', 280, 9),
  ('bombay', 'Bombay Masala', 240, 'Spiced mashed potato filling, chutney and veggies in toasted bread.', 'G', 320, 7),
  ('tpaneer', 'Tandoori Paneer', 240, 'Grilled tandoori-spiced paneer served in a sandwich.', 'GD', 350, 15),
  ('chilli', 'Cheese Chilli Toast', 200, 'Toasted bread with cheese and green chillies.', 'GD', 330, 11),
  ('avotoast', 'Avocado on Toast', 260, 'Creamy avocado smash with herbs on sourdough or whole-grain toast.', 'GNS', 310, 8),
  ('mushtoast', 'Tamarind Glazed Mushroom on Toast', 220, 'Mushrooms glazed in tangy tamarind, served on toast.', 'G', 280, 8),
 ],
 'salad': [
  ('rabbit', 'Rabbit Bowl w/ Honey Mustard Dressing', 240, 'Grain and veggie salad with a sweet-tangy honey mustard dressing.', 'N', 350, 10),
  ('quinoa', 'Quinoa w/ Cocoa Dressing', 240, 'Protein-packed quinoa tossed with veggies and a light cocoa vinaigrette.', '', 320, 11),
  ('green', 'Green Bowl w/ Mixed Herb Dressing', 220, 'Leafy greens, seasonal veggies and herbs in a basil parsley dressing.', 'S', 240, 6),
  ('millet', 'Indian Millet w/ Lemon Dressing', 220, 'Seasonal millet salad with herbs, veggies and lemon dressing.', 'V', 300, 9),
  ('somtam', 'Som Tam', 220, 'Thai-style green papaya salad with raw mango, chilli, lime and peanuts.', 'NS', 280, 7),
  ('sprouts', 'Mixed Sprouts Salad', 220, 'Healthy sprouted legumes with chopped veggies and herbs.', 'V', 260, 14),
 ],
 'soup': [
  ('moringa', 'Moringa Lentil', 140, 'Protein-rich lentils simmered with moringa leaves and spices.', 'V', 180, 11),
  ('pumpkin', 'Vegan Pumpkin', 160, 'Creamy roasted pumpkin blended with herbs and coconut milk.', 'VS', 160, 3),
  ('roastveg', 'Roasted Veggies', 160, 'Seasonal roasted vegetables blended into a hearty soup.', 'VS', 170, 4),
  ('broccoli', 'Broccoli Almond', 180, 'Steamed broccoli puréed with almonds and mild spices.', 'NS', 190, 7),
  ('miso', 'Miso Tofu Soup', 180, 'Japanese-style soup with miso broth, tofu and veggies.', 'N', 150, 10),
  ('leek', 'Potato Leek', 140, 'Classic creamy soup of leek, potato and mild seasoning.', 'DS', 210, 4),
 ],
 'med': [
  ('pita', 'Pita Pocket', 240, 'Stuffed pita bread with fresh salad, hummus and falafel.', 'GN', 420, 14),
  ('mezze', 'Med Mezze Platter', 620, 'Hummus, baba ghanoush, muhammara, falafel, olives, pita, tabbouleh and pickles.', 'DGNP', 650, 20),
  ('minimed', 'Mini Med Platter', 350, 'Hummus, baba ghanoush, 2 falafel, pita, tabbouleh and pickles.', 'DGN', 650, 20),
  ('falafel', 'Falafel w/ Dips', 200, 'Crispy chickpea falafel with Middle Eastern dips: hummus, baba ghanoush or muhammara.', 'N', 360, 12),
  ('okra', 'Okra Chips w/ Hummus', 220, 'Crispy okra chips served with creamy hummus.', 'N', 280, 8),
  ('zaatar', 'Zaatar Bread w/ Dips', 200, 'Flatbread topped with zaatar spice blend, served with classic dips.', 'GN', 400, 10),
  ('pitahummus', 'Pita w/ Hummus', 140, 'Fresh pita bread served with hummus.', 'GN', None, None),
 ],
 'small': [
  ('stirfry', 'Stir-Fried Assorted Veggies', 220, 'Seasonal veggies lightly stir-fried with garlic and soy.', 'N', 200, 6),
  ('lettuce', 'Butter Head Lettuce Cups', 260, 'Fresh lettuce cups filled with seasoned veggies and cottage cheese.', 'DN', 180, 7),
  ('carpaccio', 'Beetroot Carpaccio', 180, 'Thinly sliced beetroot with herbs and a light dressing.', 'N', 150, 4),
  ('shashlik', 'Paneer-Mushroom Shashlik', 320, 'Skewered paneer and mushrooms grilled with spices.', 'D', 320, 18),
  ('tacos', 'Akki Roti Tacos', 280, 'Karnataka-style rice roti as taco wraps with paneer ghee roast and pineapple salsa, cashew feta cream.', 'NS', 280, 8),
 ],
 'large': [
  ('cauli', 'Cauliflower Steak', 240, 'Grilled cauliflower "steak" served with herbs and purée.', 'D', 380, 9),
  ('thepla', 'Besan Methi Thepla w/ Paneer Bhurji', 260, 'Gujarati flatbread with spiced paneer scramble.', 'DG', 500, 22),
  ('chana', 'Chana Masala & Stuffed Kulcha', 240, 'Spiced chickpea curry served with stuffed kulcha bread.', 'G', 520, 18),
  ('thali', 'Everyday Thali', 280, 'The thali of the day, freshly made.', 'P', None, None),
 ],
 'rice': [
  ('burrito', 'Mexican Burrito Bowl', 320, 'Rice with soya keema, corn and beans, salsa, corn, guacamole and toppings.', 'D', 520, 14),
  ('rajma', 'Rajma Chawal', 240, 'North Indian-style kidney bean curry served with rice.', '', 450, 15),
  ('sichuan', 'Sichuan Rice Bowl', 240, 'Spicy Sichuan-style veggies and sauce over steamed rice.', 'N', 470, 12),
  ('thai', 'Thai Curry w/ Rice', 280, 'Aromatic Thai curry served with aromatic rice.', 'N', 480, 10),
  ('tofubowl', 'Asian Tofu Bowl', 240, 'Fried garlic rice with stir-fried tofu, veggies and soy-ginger sauce.', 'N', 450, 18),
  ('khichdi', 'Dal Khichdi', 260, 'Comforting rice and lentil porridge with spices.', 'D', 380, 14),
  ('kadhi', 'Kadhi Chawal', 220, 'Yogurt-based kadhi curry with onion fritters, served with rice.', 'D', 420, 11),
 ],
 'hot': [
  ('hotchoc', 'Hot Chocolate', 160, 'Creamy cocoa milk drink.', 'DP', 200, 8),
  ('turmlatte', 'Turmeric Latte', 100, 'Golden milk with turmeric and spices.', 'D', 160, 6),
  ('turmmilk', 'Turmeric Milk', 90, 'Warm milk infused with turmeric.', 'D', 160, 6),
  ('morlatte', 'Moringa Latte', 180, 'Herbal moringa blended with milk.', 'D', 160, 6),
  ('masalachai', 'Masala Chai', 50, 'Spiced Indian tea with milk.', 'D', 140, 4),
  ('gingerchai', 'Ginger Chai', 50, 'Tea with ginger and milk.', 'D', 150, 4),
  ('matcha', 'Matcha Latte', 200, 'Matcha green tea with milk.', 'D', 150, 5),
  ('coldchoc', 'Cold Chocolate', 200, 'Chilled chocolate milk drink.', 'D', 190, 7),
  ('cococloud', 'Coconut Matcha Cloud', 200, 'Matcha with coconut cream and milk foam.', 'D', 170, 5),
  ('icedmor', 'Iced Moringa Latte', 200, 'Moringa with milk and ice.', 'D', 140, 5),
  ('icedmatcha', 'Iced Matcha Latte', 220, 'Matcha green tea with milk and ice.', 'D', 150, 5),
  ('icedturm', 'Iced Turmeric Latte', 180, 'Turmeric-infused milk latte over ice.', 'D', 150, 5),
  ('lassi', 'Lassi', 120, 'Traditional yogurt-based drink.', 'D', 180, 6),
  ('mangolassi', 'Mango Lassi', 200, 'Yogurt blended with mango pulp.', 'DS', 200, 6),
  ('bananalassi', 'Banana Lassi', 150, 'Yogurt blended with banana.', 'D', 220, 8),
  ('mangoshake', 'Mango Milkshake', 200, 'Creamy shake with mango and milk.', 'DS', 240, 7),
  ('masalabm', 'Masala Buttermilk', 100, 'Buttermilk with spices and herbs.', 'D', 85, 4),
  ('plainbm', 'Plain Buttermilk', 80, 'Lightly salted, spiced yogurt drink.', 'D', 80, 4),
 ],
 'coffee': [
  ('espresso', 'Espresso', 110, 'Strong black coffee shot.', 'V', 5, 0),
  ('americano', 'Americano', 120, 'Espresso diluted with hot water.', 'V', 10, 0),
  ('longblack', 'Long Black', 120, 'Espresso with hot water.', 'V', 10, 0),
  ('latte', 'Latte', 160, 'Espresso with steamed milk.', 'D', 150, 6),
  ('cappuccino', 'Cappuccino', 160, 'Espresso with frothy milk foam.', 'DP', 140, 6),
  ('flatwhite', 'Flat White', 160, 'Espresso with microfoam milk.', 'D', 150, 6),
  ('cortado', 'Cortado', 160, 'Equal espresso and milk.', 'D', 120, 5),
  ('piccolo', 'Piccolo Latte', 160, 'Mini latte shot with milk.', 'D', 80, 3),
  ('caramel', 'Hot Caramel Latte', 160, 'Latte with caramel syrup.', 'D', 190, 6),
  ('vanilla', 'Hot Vanilla Latte', 160, 'Latte flavoured with vanilla syrup.', 'D', 180, 6),
  ('hazelnut', 'Hot Hazelnut Latte', 160, 'Latte flavoured with hazelnut syrup.', 'D', 190, 6),
  ('bombon', 'Café Bombón', 180, 'Espresso with sweetened condensed milk.', 'D', 180, 6),
  ('macchiato', 'Macchiato', 180, 'Espresso "stained" with milk foam.', 'D', 80, 3),
  ('spanish', 'Spanish Latte', 180, 'Latte with condensed milk.', 'D', 200, 7),
  ('mocha', 'Hot Mocha', 200, 'Espresso with cocoa and milk.', 'D', 190, 7),
  ('bulletproof', 'Bulletproof Coffee', 150, 'Coffee blended with butter and MCT oil.', 'D', 220, 1),
  ('coldcoffee', 'Cold Coffee', 180, 'Chilled brewed coffee with milk.', 'D', 120, 4),
  ('icedamericano', 'Iced Americano', 180, 'Espresso with cold water and ice.', 'V', 10, 0),
  ('icedcapp', 'Iced Cappuccino', 180, 'Cold version of the classic cappuccino.', 'D', 140, 6),
  ('icedlatte', 'Iced Latte', 200, 'Espresso with chilled milk over ice.', 'D', 130, 6),
  ('icedcaramel', 'Iced Caramel Latte', 200, 'Iced latte with caramel syrup.', 'D', 170, 6),
  ('icedhazel', 'Iced Hazelnut Latte', 200, 'Iced latte with hazelnut syrup.', 'D', 160, 6),
  ('icedvanilla', 'Iced Vanilla Latte', 200, 'Espresso, vanilla, milk and ice.', 'D', 160, 6),
  ('icedmocha', 'Iced Mocha', 200, 'Espresso, cocoa, milk and ice.', 'D', 180, 6),
  ('bumble', 'Bumble', 200, 'Espresso mixed with orange juice.', 'V', 90, 2),
  ('americoco', 'Iced Americoco', 220, 'Cold americano with coconut water.', 'V', 50, 0),
  ('aeropress', 'Aeropress', 160, 'Coffee brewed using the Aeropress method.', 'V', None, None),
  ('frenchpress', 'French Press', 160, 'Coffee brewed using a French press.', 'V', None, None),
  ('v60', 'V60', 160, 'Pour-over coffee using a V60 dripper.', 'V', None, None),
  ('moka', 'Moka Pot', 180, 'Coffee brewed using a moka pot.', 'V', None, None),
 ],
 'juice': [
  ('citrus', 'Sweet Lime / Orange / Pineapple', 120, 'Cold-pressed, no refined sugar and no dilution with water or ice.', 'VS', None, None),
  ('carrotpine', 'Carrot & Pineapple', 150, 'Cold-pressed juice.', 'V', None, None),
  ('wheatgrass', 'Wheatgrass & Cucumber', 120, 'Cold-pressed juice.', 'V', None, None),
  ('rainbow', 'Rainbow', 150, 'Carrot, beetroot, pineapple, pomegranate and orange.', 'V', None, None),
  ('abc', 'ABC', 180, 'Classic apple, beetroot and carrot juice for detox and energy.', 'V', None, None),
  ('melon', 'Watermelon / Passionfruit', 110, 'Cold-pressed juice.', 'VS', None, None),
  ('pomjuice', 'Pomegranate', 190, 'Cold-pressed juice.', 'V', None, None),
  ('mintlime', 'Mint & Fresh Lime', 80, 'Cold-pressed juice.', 'V', None, None),
  ('ashgourd', 'Ash Gourd, Cucumber & Mint', 120, 'Cold-pressed juice.', 'V', None, None),
  ('mojito', 'Virgin Mojito', 130, 'Mint, lemon, ice, brown sugar and soda, blended.', 'V', None, None),
  ('wmojito', 'Watermelon Mojito', 150, 'Mojito with watermelon.', 'VS', None, None),
  ('pmojito', 'Pomegranate Mojito', 190, 'Mojito with pomegranate.', 'V', None, None),
  ('pfmojito', 'Passionfruit Mojito', 170, 'Mojito with passionfruit.', 'VS', None, None),
  ('omojito', 'Orange Mojito', 150, 'Mojito with orange.', 'V', None, None),
  ('smojito', 'Sunset Mojito', 150, 'Orange and watermelon twist on a mojito.', 'V', None, None),
  ('kombucha', 'Kombucha', 160, 'Tangy, probiotic-rich fermented tea. May contain trace caffeine.', 'V', 35, 0),
  ('fruitsoda', 'Fruit Soda', 160, 'In-house, naturally fermented fruit soda. Non-alcoholic, no artificial colours or flavours.', 'V', 50, 0),
 ],
 # ESTIMATES: the bakery has no published prices. Counted stock, sold until the day's batch runs out.
 'bake': [
  ('carrotcake', 'Carrot Cake (slice)', 180, 'House-baked carrot cake with cream-cheese frosting.', 'DGNEP', None, None),
  ('choctart', 'Chocolate Tart (slice)', 200, 'Dark chocolate tart topped with pomegranate.', 'DGP', None, None),
  ('keylime', 'Key Lime Pie (slice)', 200, 'Tangy lime pie on a biscuit crust.', 'DGE', None, None),
  ('redvelvet', 'Red Velvet Muffin', 120, 'Beetroot and chocolate red velvet muffin.', 'DGE', None, None),
  ('veganchoc', 'Vegan Dark Chocolate Cake (slice)', 200, 'Rich dark chocolate cake, no dairy or egg.', 'GV', None, None),
  ('bakedyog', 'Baked Yoghurt', 180, 'Creamy baked yoghurt with seasonal fruit.', 'DS', None, None),
  ('cookie', 'Cookie', 60, 'Ginger or peanut butter, baked fresh.', 'DGN', None, None),
  ('energyball', 'Energy Balls (2)', 80, 'Dates, nuts and seeds, no refined sugar.', 'NV', None, None),
 ],
 'addon': [
  ('xegg', 'Extra Egg', 60, 'Add one egg to any dish.', 'E', None, None),
  ('xcheese', 'Extra Cheese', 30, 'Add cheese to any dish.', 'D', None, None),
 ],
}
BAKE_STOCK = {'carrotcake': 10, 'choctart': 8, 'keylime': 8, 'redvelvet': 12, 'veganchoc': 8, 'bakedyog': 8, 'cookie': 30, 'energyball': 20}
ALG = {'D': 'dairy', 'G': 'gluten', 'N': 'nuts', 'E': 'egg'}
TAG = {'S': 'seasonal', 'V': 'vegan', 'O': 'vegan-option'}

menu = []
for cat, rows in M.items():
    _, prep, eat = CATS[cat]
    for (iid, name, price, desc, flags, kcal, prot) in rows:
        it = {'id': iid, 'name': name, 'desc': desc, 'price': price, 'cat': cat, 'veg': 'E' not in flags or iid == 'club',
              'prep': prep, 'eat': eat, 'allergens': [ALG[f] for f in flags if f in ALG], 'tags': [TAG[f] for f in flags if f in TAG]}
        if 'P' in flags: it['pop'] = True
        if kcal is not None: it['kcal'] = kcal; it['protein'] = prot
        if cat in LUNCH: it['lunch'] = True
        # onion and garlic: plainly absent in drinks, bakes, smoothie bowls and sweet breakfasts; everything else is 'ask' until the owner marks it
        it['og'] = 'no' if cat in ('hot', 'coffee', 'juice', 'bake', 'bowl', 'addon') or iid in ('fruitbowl', 'muesli', 'pancakes', 'ftoast') else 'ask'
        if cat in ('bake',): it['pack'] = True; it['est'] = True
        if cat == 'addon': it['prep'] = 0
        menu.append(it)

tables = [f'G{n:02d}' for n in range(1, 13)] + [f'F{n:02d}' for n in range(1, 11)]
labels = {t: ('Ground ' if t[0] == 'G' else 'First floor ') + str(int(t[1:])) for t in tables}

builders = {
 'pizza': {
  'name': 'Your Pizza', 'title': 'Build your pizza (9")', 'blurb': 'Pick the crust, one sauce and up to five toppings. Hand-rolled and oven-fired.',
  'cat': 'pizza', 'prep': 15, 'eat': 18, 'lunch': True,
  'groups': [
   {'k': 'crust', 'label': 'Crust', 'one': True, 'base': True, 'def': 'wheat', 'opts': [
     {'k': 'wheat', 'n': 'Whole wheat thin crust', 'p': 450}, {'k': 'sour', 'n': 'Sourdough crust', 'p': 495}]},
   {'k': 'sauce', 'label': 'Sauce', 'one': True, 'def': 'marinara', 'opts': [
     {'k': 'marinara', 'n': 'Marinara'}, {'k': 'pesto', 'n': 'Basil pesto (contains parmesan)'}, {'k': 'half', 'n': 'Half and half'}]},
   {'k': 'top', 'label': 'Toppings', 'many': True, 'max': 5, 'def': ['spinach', 'mushroom', 'peppers'], 'opts': [
     {'k': k, 'n': n} for k, n in [('zucchini', 'Zucchini'), ('spinach', 'Baby spinach'), ('peppers', 'Bell peppers'), ('mushroom', 'Mushroom'), ('onion', 'Onion'),
       ('babycorn', 'Baby corn'), ('broccoli', 'Broccoli'), ('paneer', 'Paneer'), ('tofu', 'Tofu'), ('jalapeno', 'Jalapeños'), ('olives', 'Olives'), ('corn', 'Sweet corn')]]},
  ]},
 # ── TOCB "make it yours" builders. Prices are the card's; swaps marked p 0 are free until the owner prices them (plant milk, toppings). ──
 'brew': {
  'name': 'Your Coffee', 'title': 'Make your coffee', 'blurb': 'Pick the drink, your milk and how sweet. Hot or over ice.',
  'cat': 'coffee', 'prep': 4, 'eat': 10,
  'groups': [
   {'k': 'drink', 'label': 'Drink', 'one': True, 'base': True, 'def': 'cappuccino', 'opts': [
     {'k': k, 'n': n, 'p': p} for k, n, p in [('espresso', 'Espresso', 110), ('americano', 'Americano', 120), ('cappuccino', 'Cappuccino', 160), ('latte', 'Latte', 160),
       ('flatwhite', 'Flat white', 160), ('cortado', 'Cortado', 160), ('spanish', 'Spanish latte', 180), ('mocha', 'Mocha', 200),
       ('icedamericano', 'Iced Americano', 180), ('icedlatte', 'Iced latte', 200), ('icedmocha', 'Iced mocha', 200), ('coldcoffee', 'Cold coffee', 180)]]},
   {'k': 'milk', 'label': 'Milk', 'one': True, 'def': 'cow', 'opts': [{'k': 'cow', 'n': 'Cow milk (A2)'}, {'k': 'oat', 'n': 'Oat milk'}, {'k': 'almond', 'n': 'Almond milk'}]},
   {'k': 'sweet', 'label': 'Sweetness', 'one': True, 'def': 'none', 'opts': [{'k': 'none', 'n': 'Unsweetened'}, {'k': 'jaggery', 'n': 'Jaggery'}, {'k': 'brown', 'n': 'Brown sugar'}, {'k': 'sugar', 'n': 'Sugar'}]},
   {'k': 'syrup', 'label': 'Flavour', 'one': True, 'def': 'none', 'opts': [{'k': 'none', 'n': 'No syrup'}, {'k': 'caramel', 'n': 'Caramel'}, {'k': 'vanilla', 'n': 'Vanilla'}, {'k': 'hazelnut', 'n': 'Hazelnut'}]},
  ]},
 'teapot': {
  'name': 'Your Teapot', 'title': 'Brew a teapot', 'blurb': 'Infused and floral teas, steeped to order. Watch the colour change.',
  'cat': 'hot', 'prep': 4, 'eat': 15,
  'groups': [
   {'k': 'tea', 'label': 'Tea', 'one': True, 'base': True, 'def': 'bluepea', 'opts': [
     {'k': k, 'n': n, 'p': 80} for k, n in [('green', 'Green tea'), ('lemon', 'Lemon'), ('jasmine', 'Jasmine'), ('mint', 'Mint'), ('honeylemon', 'Honey-lemon'), ('kahwa', 'Kashmiri kahwa'),
       ('hibiscus', 'Hibiscus'), ('bluepea', 'Blue pea'), ('chamomile', 'Chamomile'), ('lavender', 'Lavender'), ('moringa', 'Moringa')]]},
   {'k': 'sweet', 'label': 'Sweetness', 'one': True, 'def': 'none', 'opts': [{'k': 'none', 'n': 'As it is'}, {'k': 'honey', 'n': 'Honey', 'vg': False}, {'k': 'jaggery', 'n': 'Jaggery'}]},
  ]},
 'bowl': {
  'name': 'Your Smoothie Bowl', 'title': 'Make your bowl', 'blurb': 'Pick a bowl, then choose up to four toppings. No refined sugar.',
  'cat': 'bowl', 'prep': 6, 'eat': 12,
  'groups': [
   {'k': 'base', 'label': 'Bowl', 'one': True, 'base': True, 'def': 'dragon', 'opts': [
     {'k': k, 'n': n, 'p': 280} for k, n in [('dragon', 'Dragon Bloom'), ('cacao', 'Cacao'), ('avo', 'Avo-licious'), ('gutglow', 'Gut Glow'), ('protein', 'Protein Brew'), ('detox', 'Detox Elixir')]]},
   {'k': 'top', 'label': 'Toppings', 'many': True, 'max': 4, 'def': ['granola', 'banana', 'chia'], 'opts': [
     {'k': k, 'n': n} for k, n in [('granola', 'Granola'), ('banana', 'Banana'), ('fruit', 'Seasonal fruit'), ('chia', 'Chia seeds'), ('flax', 'Flaxseeds'), ('pumpkin', 'Pumpkin seeds'),
       ('nibs', 'Cacao nibs'), ('coconut', 'Coconut flakes'), ('almonds', 'Almonds'), ('pbutter', 'Peanut butter')]]},
   {'k': 'sweet', 'label': 'Sweetness', 'one': True, 'def': 'none', 'opts': [{'k': 'none', 'n': 'Just the fruit'}, {'k': 'honey', 'n': 'Honey drizzle', 'vg': False}, {'k': 'dates', 'n': 'Date syrup'}]},
  ]},
 # TOCB bowls (Keerthi, 1 Dec: guests are mostly foreigners who love healthy bowls). Base prices follow the card's
 # nearest dish (quinoa salad 240, green and millet salads 220, muesli bowl 240); add-on prices are 0 until the owner sets them.
 # 'al' marks allergens and 'vg': False marks a choice that is vegetarian but not vegan, so the builder can flag it for the diet passport.
 'buddha': {
  'name': 'Your Buddha Bowl', 'title': 'Build a Buddha bowl', 'blurb': 'A grain or greens base, your proteins, a rainbow of vegetables, one dressing and some crunch.',
  'cat': 'bowl', 'prep': 8, 'eat': 15,
  'groups': [
   {'k': 'base', 'label': 'Base', 'one': True, 'base': True, 'def': 'quinoa', 'opts': [
     {'k': 'quinoa', 'n': 'Quinoa', 'p': 240}, {'k': 'greens', 'n': 'Garden greens', 'p': 220}, {'k': 'millet', 'n': 'Foxtail millet', 'p': 220}, {'k': 'rice', 'n': 'Brown rice', 'p': 220}]},
   {'k': 'pro', 'label': 'Protein', 'many': True, 'max': 2, 'def': ['chickpea'], 'opts': [
     {'k': 'chickpea', 'n': 'Spiced chickpeas'}, {'k': 'tofu', 'n': 'Grilled tofu', 'al': ['nuts']}, {'k': 'paneer', 'n': 'Paneer tikka', 'al': ['dairy'], 'vg': False},
     {'k': 'falafel', 'n': 'Falafel', 'al': ['gluten']}, {'k': 'sprouts', 'n': 'Moong sprouts'}, {'k': 'egg', 'n': 'Boiled egg', 'p': 60, 'veg': False}]},
   {'k': 'veg', 'label': 'Vegetables', 'many': True, 'max': 5, 'def': ['pumpkin', 'beet', 'cucumber', 'avocado'], 'opts': [
     {'k': k, 'n': n} for k, n in [('pumpkin', 'Roast pumpkin'), ('beet', 'Beetroot'), ('cucumber', 'Cucumber'), ('tomato', 'Cherry tomato'), ('carrot', 'Carrot ribbons'),
       ('avocado', 'Avocado'), ('corn', 'Sweet corn'), ('broccoli', 'Broccoli'), ('cabbage', 'Purple cabbage')]]},
   {'k': 'dress', 'label': 'Dressing', 'one': True, 'def': 'tahini', 'opts': [
     {'k': 'tahini', 'n': 'Lemon tahini', 'al': ['nuts']}, {'k': 'herb', 'n': 'Lemon & herb'}, {'k': 'peanut', 'n': 'Peanut lime', 'al': ['nuts']},
     {'k': 'miso', 'n': 'Miso ginger', 'al': ['nuts']}, {'k': 'hummus', 'n': 'Hummus', 'al': ['nuts']}, {'k': 'curd', 'n': 'Mint curd', 'al': ['dairy'], 'vg': False}]},
   {'k': 'crunch', 'label': 'Crunch', 'many': True, 'max': 2, 'def': ['seeds'], 'opts': [
     {'k': 'seeds', 'n': 'Toasted seeds'}, {'k': 'nuts', 'n': 'Roasted nuts', 'al': ['nuts']}, {'k': 'crispy', 'n': 'Crispy chickpeas'}, {'k': 'pita', 'n': 'Pita chips', 'al': ['gluten']}]},
  ]},
 'brekkie': {
  'name': 'Your Breakfast Bowl', 'title': 'Build a breakfast bowl', 'blurb': 'Muesli, overnight oats or chia pudding, your milk, fresh fruit and toppings.',
  'cat': 'bowl', 'prep': 5, 'eat': 12,
  'groups': [
   {'k': 'base', 'label': 'Bowl', 'one': True, 'base': True, 'def': 'oats', 'opts': [
     {'k': 'muesli', 'n': 'House muesli', 'p': 240, 'al': ['gluten', 'nuts']}, {'k': 'oats', 'n': 'Overnight oats', 'p': 240, 'al': ['gluten']},
     {'k': 'chia', 'n': 'Chia pudding', 'p': 240}, {'k': 'granola', 'n': 'Granola & curd', 'p': 240, 'al': ['gluten', 'dairy'], 'vg': False}]},
   {'k': 'milk', 'label': 'Milk', 'one': True, 'def': 'oat', 'opts': [
     {'k': 'oat', 'n': 'Oat milk', 'al': ['gluten']}, {'k': 'almond', 'n': 'Almond milk', 'al': ['nuts']}, {'k': 'coconut', 'n': 'Coconut milk'}, {'k': 'cow', 'n': 'A2 cow milk', 'al': ['dairy'], 'vg': False}]},
   {'k': 'fruit', 'label': 'Fruit', 'many': True, 'max': 3, 'def': ['banana', 'papaya'], 'opts': [
     {'k': k, 'n': n} for k, n in [('banana', 'Banana'), ('papaya', 'Papaya'), ('apple', 'Apple'), ('pomegranate', 'Pomegranate'), ('mango', 'Mango (in season)'), ('berries', 'Berries')]]},
   {'k': 'top', 'label': 'Toppings', 'many': True, 'max': 3, 'def': ['chia', 'pumpkin'], 'opts': [
     {'k': 'chia', 'n': 'Chia seeds'}, {'k': 'flax', 'n': 'Flaxseeds'}, {'k': 'pumpkin', 'n': 'Pumpkin seeds'}, {'k': 'nibs', 'n': 'Cacao nibs'},
     {'k': 'coconut', 'n': 'Coconut flakes'}, {'k': 'almonds', 'n': 'Almonds', 'al': ['nuts']}, {'k': 'pbutter', 'n': 'Peanut butter', 'al': ['nuts']}]},
   {'k': 'sweet', 'label': 'Sweetness', 'one': True, 'def': 'none', 'opts': [
     {'k': 'none', 'n': 'Just the fruit'}, {'k': 'honey', 'n': 'Honey', 'vg': False}, {'k': 'jaggery', 'n': 'Jaggery'}, {'k': 'dates', 'n': 'Date syrup'}]},
  ]},
 'eggs': {
  'name': 'Eggs Your Way', 'title': 'Eggs your way', 'blurb': 'Free-range eggs, cooked the way you like them.',
  'cat': 'eggs', 'prep': 9, 'eat': 15,
  'groups': [
   {'k': 'style', 'label': 'Style', 'one': True, 'base': True, 'def': 'scrambled', 'opts': [
     {'k': k, 'n': n, 'p': 180, 'veg': False} for k, n in [('scrambled', 'Scrambled'), ('fried', 'Fried, sunny side up'), ('poached', 'Poached'), ('boiled', 'Boiled'),
       ('masala', 'Masala omelette'), ('spanish', 'Spanish omelette'), ('mushroom', 'Mushroom, pepper & cheese omelette')]]},
   {'k': 'side', 'label': 'On the side', 'one': True, 'def': 'bread', 'opts': [{'k': 'bread', 'n': 'Bread & butter'}, {'k': 'nobread', 'n': 'No bread'}]},
   {'k': 'add', 'label': 'Add', 'many': True, 'max': 2, 'def': [], 'opts': [{'k': 'egg', 'n': 'Extra egg', 'p': 60, 'veg': False}, {'k': 'cheese', 'n': 'Extra cheese', 'p': 30}]},
  ]},
 'paratha': {
  'name': 'Paratha', 'title': 'Parathas', 'blurb': 'Indian flatbread baked with ghee, stuffed with your choice of filling.',
  'cat': 'bfast', 'prep': 12, 'eat': 15,
  'groups': [
   {'k': 'fill', 'label': 'Filling', 'one': True, 'base': True, 'def': 'potato', 'opts': [
     {'k': k, 'n': n, 'p': 180} for k, n in [('paneer', 'Paneer'), ('potato', 'Potato'), ('gobi', 'Gobi'), ('methi', 'Methi'), ('onion', 'Onion')]]},
  ]},
}

# bowls lead the "make it your way" row: they are what TOCB's guests order most (Keerthi, 1 Dec)
builders = {k: builders[k] for k in ['bowl', 'buddha', 'brekkie'] + [k for k in builders if k not in ('bowl', 'buddha', 'brekkie')]}

for o in builders['bowl']['groups'][1]['opts']:   # smoothie bowl toppings: same allergen marks as the other bowls
    o['al'] = {'granola': ['gluten', 'nuts'], 'almonds': ['nuts'], 'pbutter': ['nuts']}.get(o['k'], [])

# Kitchen sections. TOCB has one kitchen with a counter for each kind of food (Keerthi, 1 Dec). Each order line goes to the
# first section that names its item, its builder or its category; anything else goes to the section marked default.
# Every section gets its own screen (kitchen.html?station=pizza) and its own printed chit (kot.html?station=pizza).
STATIONS = [
 {'id': 'chai',    'name': 'Chai & milk drinks',       'cats': ['hot'], 'builders': ['teapot']},
 {'id': 'coffee',  'name': 'Coffee bar',               'cats': ['coffee'], 'builders': ['brew']},
 {'id': 'juice',   'name': 'Juice & bowl bar',         'cats': ['juice', 'bowl'], 'builders': ['bowl', 'brekkie'], 'items': ['fruitbowl', 'muesli']},
 {'id': 'pizza',   'name': 'Pizzeria',                 'cats': ['pizza'], 'builders': ['pizza']},
 {'id': 'wok',     'name': 'Noodles, pasta & soups',   'cats': ['soup', 'small'], 'items': ['sichuan', 'thai', 'tofubowl']},
 {'id': 'indian',  'name': 'Paratha & Indian',         'builders': ['paratha'], 'items': ['dosa', 'idli', 'akoori', 'thepla', 'chana', 'thali', 'rajma', 'khichdi', 'kadhi', 'bombay']},
 {'id': 'eggs',    'name': 'Eggs, toasts & griddle',   'cats': ['eggs', 'sand', 'addon'], 'builders': ['eggs']},
 {'id': 'cold',    'name': 'Salads & Mediterranean',   'cats': ['salad', 'med', 'large', 'rice'], 'builders': ['buddha'], 'default': True},
]

# Every option carries a price (0 when free) and a Kannada name (English until translated), as the screens expect.
for b in builders.values():
    b.setdefault('kn', b['name']); b.setdefault('titleKn', b['title']); b.setdefault('blurbKn', b['blurb'])
    for g in b['groups']:
        for o in g['opts']:
            o.setdefault('p', 0); o.setdefault('kn', o['n'])

out = {
 'cats': {k: v[0] for k, v in CATS.items()},
 'menu': menu, 'sets': [], 'tables': tables, 'tableLabels': labels, 'bays': [],
 'extraPlaces': [['COUNTER', 'counter', 'Counter & take-away']],
 'builders': builders, 'thali': None, 'lines': {'k': 3, 'b': 1}, 'stations': STATIONS,
 'stock': [[k, v, 'DAY', 2] for k, v in BAKE_STOCK.items()],
}
p = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'menu.json'
p.write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
print(len(menu), 'items,', len(tables), 'tables ->', p)
