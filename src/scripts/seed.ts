/** Creates demo accounts, categories and packages. Safe to run again. */
import { hashPassword } from "better-auth/crypto";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { Category } from "../modules/category/category.model.js";
import { Package } from "../modules/package/package.model.js";
import { Business } from "../modules/partner/partner.model.js";
import { User, type Role } from "../modules/user/user.model.js";

const img = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=75`;

async function account(role: Role, name: string) {
  const prefix = role.toUpperCase();
  const email = (process.env[`${prefix}_EMAIL`] || `${role}@caterpro.com`).toLowerCase();
  const password = process.env[`${prefix}_PASSWORD`];
  if (!password || password.length < 8) throw new Error(`Set ${prefix}_PASSWORD (8+ characters) in .env`);

  const user =
    (await User.findOne({ email })) ?? (await User.create({ name, email, role, emailVerified: true } as any));
  user.role = role;
  await user.save();

  // Better Auth stores the password hash on a "credential" account
  await mongoose.connection.collection("account").updateOne(
    { userId: user._id, providerId: "credential" },
    {
      $set: { password: await hashPassword(password), updatedAt: new Date() },
      $setOnInsert: { accountId: String(user._id), createdAt: new Date() },
    },
    { upsert: true },
  );
  return user;
}

await connectDB();
await account("admin", "CaterPro Admin");
const manager = await account("manager", "Rahim Uddin");
await account("customer", "Nusrat Jahan");

await Business.updateOne(
  { managerId: manager._id },
  {
    businessName: "Shorshe Kitchen",
    description: "Dhaka-based caterer for weddings, offices and family events, cooking to order with seasonal produce.",
    phone: "+880 1700 000000",
    address: "Dhanmondi, Dhaka",
    image: img("photo-1555244162-803834f70033"),
  },
  { upsert: true },
);

const categories = [
  ["Wedding Catering", "Full-course feasts for gaye holud, weddings and receptions.", "photo-1519225421980-715cb0215aed"],
  ["Corporate Catering", "Punctual lunches and refreshments for meetings and conferences.", "photo-1511578314322-379afb476865"],
  ["Birthday Party Catering", "Cheerful menus with snacks, mains and dessert tables.", "photo-1530103862676-de8c9debad1d"],
  ["Outdoor Event Catering", "Live grills and mobile counters for picnics and open-air events.", "photo-1555939594-58d7cb561ad1"],
  ["Family Gathering Catering", "Home-style spreads for reunions, aqiqah and festivals.", "photo-1547592180-85f173990554"],
];
const ids: mongoose.Types.ObjectId[] = [];
for (const [name, description, photo] of categories) {
  const c = await Category.findOneAndUpdate(
    { name },
    { name, description, image: img(photo) },
    { upsert: true, returnDocument: "after" },
  );
  ids.push(c!._id);
}

const item = (name: string, foodCategory: string, description: string) => ({ name, foodCategory, description, image: "" });

const packages = [
  { c: 0, name: "Royal Kacchi Wedding Feast", price: 850, min: 100, photo: "photo-1563379091339-03b21ab4a4f8", featured: true,
    menu: [item("Mutton Kacchi Biryani", "Main Course", "Slow-cooked aromatic rice with mutton and potato"), item("Chicken Roast", "Main Course", "Wedding-style roast in rich gravy"), item("Shami Kebab", "Appetizer", "Spiced minced beef patties"), item("Firni", "Dessert", "Chilled rice pudding in clay cups"), item("Borhani", "Beverage", "Spiced yoghurt drink")] },
  { c: 1, name: "Boardroom Lunch Box", price: 420, min: 25, photo: "photo-1512621776951-a57141f2eefd", featured: true,
    menu: [item("Chicken Fried Rice", "Main Course", "Wok-tossed rice with vegetables"), item("Chilli Chicken", "Main Course", "Boneless chicken with capsicum"), item("Garden Salad", "Side", "Crisp seasonal salad"), item("Mineral Water", "Beverage", "250 ml bottle")] },
  { c: 2, name: "Little Celebration Party Pack", price: 480, min: 30, photo: "photo-1565299624946-b28f40a0ae38", featured: true,
    menu: [item("Mini Pizza", "Appetizer", "Cheese and chicken mini pizzas"), item("Crispy Chicken", "Main Course", "Fried chicken with dip"), item("French Fries", "Side", "Lightly salted"), item("Cupcake", "Dessert", "Vanilla or chocolate"), item("Soft Drink", "Beverage", "Chilled")] },
  { c: 3, name: "Riverside BBQ Spread", price: 720, min: 40, photo: "photo-1544025162-d76694265947", featured: false,
    menu: [item("Chicken Tikka", "Main Course", "Charcoal grilled leg quarter"), item("Beef Seekh Kebab", "Appetizer", "Grilled on skewers"), item("Butter Naan", "Side", "Baked fresh on site"), item("Mint Lemonade", "Beverage", "Fresh lime and mint")] },
  { c: 4, name: "Ghoroa Family Table", price: 390, min: 20, photo: "photo-1585937421612-70a008356fbe", featured: false,
    menu: [item("Plain Polao", "Main Course", "Fragrant chinigura rice"), item("Beef Rezala", "Main Course", "Mildly spiced beef curry"), item("Vegetable Labra", "Side", "Mixed seasonal vegetables"), item("Doi", "Dessert", "Sweet set yoghurt")] },
];

for (const p of packages) {
  await Package.updateOne(
    { name: p.name, managerId: manager._id },
    {
      $setOnInsert: {
        category: ids[p.c],
        description: `${p.name} brings ${p.menu.length} freshly prepared items with serving staff and disposable or ceramic tableware on request.`,
        images: [img(p.photo)],
        pricePerPerson: p.price,
        minGuests: p.min,
        menuItems: p.menu,
        additionalInfo: "Please book at least three days ahead. Delivery inside Dhaka city is included.",
        isFeatured: p.featured,
      },
    },
    { upsert: true },
  );
}

console.log("Seed complete");
await mongoose.disconnect();
