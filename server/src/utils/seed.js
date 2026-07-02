import dotenv from "dotenv";
import { connectDB } from "../config/db.js";
import Hospital from "../models/Hospital.js";
import Signal from "../models/Signal.js";
import StockSnapshot from "../models/StockSnapshot.js";
import { scoreUrgencyFromText } from "../services/urgencyNLP.js";
import { generateApiKey, generateWebhookSecret, hashSecret, encryptWebhookSecret } from "../services/securityService.js";

dotenv.config();

async function buildHospitalCredentials() {
  const { raw: apiKey, prefix: apiKeyPrefix } = generateApiKey();
  const apiKeyHash = await hashSecret(apiKey);
  const webhookSecret = generateWebhookSecret();
  const webhookSecretEncrypted = encryptWebhookSecret(webhookSecret);
  return { apiKeyHash, apiKeyPrefix, webhookSecretEncrypted, rawApiKey: apiKey, rawWebhookSecret: webhookSecret };
}

async function seed() {
  await connectDB();

  console.log("Clearing existing data...");
  await Promise.all([
    Hospital.deleteMany({}),
    Signal.deleteMany({}),
    StockSnapshot.deleteMany({}),
  ]);

  console.log("Creating hospitals (with hashed API keys + encrypted webhook secrets)...");

  const hospitalSeeds = [
    {
      name: "City General Hospital",
      networkId: "MUMBAI-NET-1",
      location: { lat: 19.076, lng: 72.8777, city: "Mumbai" },
      contactEmail: "admin@citygeneral.example.in",
      pharmacistName: "Dr. Anjali Mehra",
    },
    {
      name: "Sunrise Multispecialty Hospital",
      networkId: "MUMBAI-NET-1",
      location: { lat: 19.119, lng: 72.8479, city: "Mumbai" },
      contactEmail: "admin@sunrisemulti.example.in",
      pharmacistName: "Dr. Rakesh Iyer",
    },
    {
      name: "Lakeview District Hospital",
      networkId: "MUMBAI-NET-1",
      location: { lat: 19.2183, lng: 72.9781, city: "Thane" },
      contactEmail: "admin@lakeview.example.in",
      pharmacistName: "Dr. Priya Nair",
    },
    {
      name: "St. Xavier's Medical Center",
      networkId: "MUMBAI-NET-1",
      location: { lat: 18.9647, lng: 72.8258, city: "Mumbai" },
      contactEmail: "admin@stxaviers.example.in",
      pharmacistName: "Dr. Farah Khan",
    },
  ];

  const credentialsByName = {};
  const hospitals = [];

  for (const seedData of hospitalSeeds) {
    const creds = await buildHospitalCredentials();
    const hospital = await Hospital.create({
      ...seedData,
      apiKeyHash: creds.apiKeyHash,
      apiKeyPrefix: creds.apiKeyPrefix,
      webhookSecretEncrypted: creds.webhookSecretEncrypted,
    });
    credentialsByName[seedData.name] = { apiKey: creds.rawApiKey, webhookSecret: creds.rawWebhookSecret };
    hospitals.push(hospital);
  }

  const [cityGeneral, sunrise, lakeview, stXaviers] = hospitals;

  console.log("Creating 21 days of stock history for City General (insulin)...");
  const stockHistory = [];
  let stock = 180;
  for (let i = 21; i >= 1; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const consumed = 7 + Math.round(Math.random() * 3);
    stock = Math.max(0, stock - consumed);
    stockHistory.push({
      hospital: cityGeneral._id,
      medicineName: "Insulin (Human, 100IU/ml)",
      date,
      unitsOnHand: stock,
      unitsConsumed: consumed,
    });
  }
  await StockSnapshot.insertMany(stockHistory);

  console.log("Creating signals...");

  const shortageNotes = "ICU patients on insulin, only 4 vials left, ward needs by tonight.";
  const urgency1 = scoreUrgencyFromText(shortageNotes);

  const shortageSignal = await Signal.create({
    hospital: cityGeneral._id,
    type: "shortage",
    medicineName: "Insulin (Human, 100IU/ml)",
    quantity: 50,
    unit: "vials",
    notes: shortageNotes,
    urgencyScore: urgency1.score,
    urgencyLabel: urgency1.label,
    urgencyKeywords: urgency1.matchedKeywords,
    status: "open",
  });

  const surplusNotes = "Surplus insulin batch, no rush, can restock when convenient.";
  const urgency2 = scoreUrgencyFromText(surplusNotes);

  await Signal.create({
    hospital: sunrise._id,
    type: "surplus",
    medicineName: "Insulin (Human, 100IU/ml)",
    quantity: 80,
    unit: "vials",
    lotNumber: "INS-2026-0417",
    expiryDate: new Date(Date.now() + 12 * 24 * 60 * 60 * 1000),
    notes: surplusNotes,
    urgencyScore: urgency2.score,
    urgencyLabel: urgency2.label,
    urgencyKeywords: urgency2.matchedKeywords,
    status: "open",
  });

  await Signal.create({
    hospital: lakeview._id,
    type: "surplus",
    medicineName: "Insulin (Human, 100IU/ml)",
    quantity: 30,
    unit: "vials",
    lotNumber: "INS-2026-0512",
    expiryDate: new Date(Date.now() + 50 * 24 * 60 * 60 * 1000),
    notes: "General surplus, available for transfer.",
    urgencyScore: 3,
    urgencyLabel: "routine",
    urgencyKeywords: [],
    status: "open",
  });

  const criticalNotes = "Emergency - cardiac arrest patient incoming, need adrenaline immediately, zero stock remaining.";
  const urgency3 = scoreUrgencyFromText(criticalNotes);

  await Signal.create({
    hospital: stXaviers._id,
    type: "shortage",
    medicineName: "Adrenaline Injection 1mg/ml",
    quantity: 20,
    unit: "ampoules",
    notes: criticalNotes,
    urgencyScore: urgency3.score,
    urgencyLabel: urgency3.label,
    urgencyKeywords: urgency3.matchedKeywords,
    status: "open",
  });

  await Signal.create({
    hospital: cityGeneral._id,
    type: "surplus",
    medicineName: "Adrenaline Injection 1mg/ml",
    quantity: 40,
    unit: "ampoules",
    lotNumber: "ADR-2026-0201",
    expiryDate: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000),
    notes: "Surplus from recent bulk procurement.",
    urgencyScore: 4,
    urgencyLabel: "routine",
    urgencyKeywords: [],
    status: "open",
  });

  console.log("\nSeed complete.");
  console.log("\n--- Hospital credentials (shown once, as they would be at real registration) ---");
  for (const h of hospitals) {
    const creds = credentialsByName[h.name];
    console.log(`\n${h.name} (${h._id})`);
    console.log(`  X-API-Key:           ${creds.apiKey}`);
    console.log(`  Webhook secret:      ${creds.webhookSecret}`);
  }
  console.log("\n--- Use these to test the authenticated webhook endpoint ---");
  console.log("POST /api/webhooks/stock-push");
  console.log("Headers: X-API-Key: <key above>, X-Webhook-Signature: <HMAC-SHA256 of body, signed with the webhook secret above>");
  console.log("\nShortage signal ID to test matching against:", shortageSignal._id);
  console.log("\nRun the server with `npm run dev`, then POST to /api/signals with");
  console.log("a new shortage to see the matching engine + AI scoring run live.");

  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
