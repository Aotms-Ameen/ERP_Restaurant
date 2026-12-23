/**
 * The facts the assistant answers from, written once into its Training.
 *
 *   node scripts/assistant-facts.js           write the facts and the prompt
 *   node scripts/assistant-facts.js --dry-run print them, touch nothing
 *
 * Everything below was read back from this repository and from the workspace's
 * own rows — the address, hours and contact lines from the storefront's Contact
 * page, the menu from the live MenuItem table, the WhatsApp number from the
 * connected account. Prices are deliberately absent: the MenuItem rows currently
 * hold the ₹1 live-payment test values, and an assistant that quotes a price it
 * cannot verify is worse than one that sends the customer to the menu.
 *
 * Re-running replaces the previous note of the same title, so this is safe to
 * run after a menu change: one source, never two that disagree.
 */
require('dotenv').config();
const prisma = require('../config/prisma');
const aiAgent = require('../services/aiAgent');

const TITLE = 'Business facts — Biryani Box';

const PROMPT = [
  'You are the WhatsApp assistant for Biryani Box, a biryani restaurant in Vijayawada.',
  'Speak the way a good counter person speaks: warm, brief and concrete.',
  'Answer only from the training material. When the answer is not in it, say you will check with the team and hand the conversation over — never guess a price, a dish, a discount or a delivery time.',
  'Do not call a dish vegetarian unless the training material lists it as vegetarian.',
  'Keep replies under three sentences unless the customer asks for a list.',
  'Never ask for a card number, an OTP, a UPI PIN or a password, and never claim to have placed, changed or cancelled an order.',
].join(' ');

const DESCRIPTION = 'Answers menu, timings and ordering questions on WhatsApp for Biryani Box, Vijayawada.';

// Every fact is one self-contained line that carries the words a customer would
// use to ask for it — "located", "address", "opens", "closes", "price",
// "vegetarian", "book a table", "phone number". That is not decoration: with no
// model key configured the answer is copied sentence by sentence out of this
// text, and a fact only reaches a customer if the question's own words appear
// in the same line as the fact.
const FACTS = `Biryani Box is a biryani restaurant and kitchen at Pothuri Towers, MG Road in Vijayawada, Andhra Pradesh, and every biryani is cooked dum style in a sealed handi; the rest of the menu covers pulao, curries, starters, dosa, tiffins, street-style rice and noodles, desserts and beverages.
The WhatsApp number customers are chatting on is +91 80199 42233.

Location and address: Biryani Box is located at 2nd Floor, Pothuri Towers, opposite DV Manor, MG Road, Vijayawada, Andhra Pradesh 520010, India.
Opening hours and times: Biryani Box opens at 11:30 AM and closes at 10:00 PM, Monday to Saturday.
Sunday opening hours and times: Biryani Box opens at 12:00 PM and closes at 9:00 PM on Sunday.
Contact: the restaurant phone number is +91 80199 52233, the email address is ameen@aotms.com and the website is https://www.biryani-box.com.

Dine in: order at the table, the waiter takes the table number, and the order goes straight to the kitchen.
Takeaway and pickup: order on the website or in the app and collect the parcel from the counter.
Home delivery: order on the website or in the app, we deliver in Vijayawada, and the delivery charge is shown before the order is paid.
Payment: a delivery or pickup order is paid in cash at the door or at the counter, or paid online on the website.

Prices and cost: how much a dish costs is shown on the website and in the app at the moment of ordering, including the price of the Chicken Dum Biryani, and no price is quoted in this chat.

Biryani on the menu: Chicken Dum Biryani, Boneless Chicken Biryani, Goat Dum Biryani, Boneless Mutton Biryani, Fish Biryani, Shrimp Biryani, Veg Biryani.
Pulao on the menu: Fry Piece Chicken Pulao, Ghee Roast Chicken Pulao, Shrimp Pulao, Veg Pulao, Plain Pulao.
Curries on the menu: Andhra Chicken Curry, Chicken Tikka Masala, Chicken Butter Masala, Goat Curry, Lamb Curry, Paneer Tikka Masala, Paneer Butter Masala, Veg Kurma, Malai Kofta, Cashew Curry.
Starters on the menu: Chicken 65, Chicken 555, Chicken Pakodi, Apollo Fish.
Dosa on the menu: Plain Dosa, Masala Dosa, Karam Dosa, Ghee Dosa, Ghee Karam Dosa, Cheese Dosa, Onion Dosa, Paper Dosa, Pesarattu, Upma Pesarattu, Uthapam.
Tiffins on the menu: Idly, Vada, Pongal, Upma, Poori, Chapathi.
Street style on the menu: Veg Fried Rice, Egg Fried Rice, Chicken Fried Rice, Veg Hakka Noodles, Egg Hakka Noodles, Chicken Hakka Noodles, Veg Manchurian Fried Rice, Veg Manchurian Noodles.
Desserts on the menu: Gulab Jamun, Rasmalai, Shrikhand.
Beverages on the menu: Tea, Coffee, Mango Lassi, Coke, Pepsi, Sprite, Thums Up, Limca.

Vegetarian and veg food: the vegetarian dishes on the menu are Veg Biryani, Veg Pulao, Plain Pulao, the paneer and vegetable curries, Malai Kofta, Cashew Curry, every dosa, every tiffin and the vegetarian street-style dishes.

Bookings: a table can be booked for any number of people, so for a table booking tell us the date, the number of people and how to reach you, and the team confirms in this chat.
Catering: catering for an event is arranged with the team, so give the date, the number of guests and how to reach you.
Gift cards are sold at the counter and can be used for any order.

Refunds and complaints: a refund, a complaint about a wrong or late order, an invoice or any question about money goes to the team, who reply in this same chat.
Allergy and ingredients: for an allergy or an ingredient question the team checks with the kitchen before anything is promised.`;

const dryRun = process.argv.includes('--dry-run');

const main = async () => {
  if (dryRun) {
    console.log('PROMPT\n' + PROMPT + '\n');
    console.log('DESCRIPTION\n' + DESCRIPTION + '\n');
    console.log('FACTS (' + FACTS.length + ' chars)\n' + FACTS);
    return;
  }

  // The row currently holds placeholder text from an earlier trial, so the
  // prompt is replaced rather than merged.
  await aiAgent.save({
    name: 'Biryani Box assistant',
    description: DESCRIPTION,
    system_prompt: PROMPT,
    escalate_keywords: ['refund', 'complaint', 'manager'],
  });

  const existing = await prisma.whatsAppAssistantSource.findMany({
    where: { title: TITLE },
    select: { id: true },
  });

  for (const row of existing) {
    await aiAgent.remove(row.id);
    console.log(`removed the previous copy (${row.id})`);
  }

  const source = await aiAgent.addNote({ title: TITLE, text: FACTS });

  console.log(`source ${source.id} — ${source.status}, ${source.chunk_count} chunks, ${source.char_count} chars`);

  const state = await aiAgent.state();
  console.log(`assistant "${state.assistant.name}" — ${state.assistant.readySourceCount}/${state.assistant.sourceCount} sources ready, active ${state.assistant.is_active}`);
};

main()
  .catch((err) => console.error('FAILED:', err.message))
  .finally(() => prisma.$disconnect());
