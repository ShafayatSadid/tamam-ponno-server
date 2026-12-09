// lib/orderHelpers.js
const { getCollection } = require("./db");


const DHAKA_CHARGE = 100;
const OUTSIDE_CHARGE = 150;

function getDeliveryCharge(address) {
  if (!address) return OUTSIDE_CHARGE;
  
  // ✅ শুধুমাত্র District চেক করা হচ্ছে
  const district = (address.district || "").toLowerCase();
  
  // যদি ডিস্ট্রিক্ট Dhaka বা ঢাকা হয়, তবে ১০০ টাকা, নয়তো ১৫০ টাকা
  const isDhakaDistrict = district === "dhaka" || district === "ঢাকা";
  
  return isDhakaDistrict ? DHAKA_CHARGE : OUTSIDE_CHARGE;
}


// Atomic order number generator
async function generateOrderNumber() {
  const counters = await getCollection("counters");
  const result = await counters.findOneAndUpdate(
    { _id: "orderNumber" },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" }
  );
  const seq = result?.seq ?? result?.value?.seq ?? 1;
  return `TP-${1000 + seq}`; // TP = Tamam Ponno
}

module.exports = {
  getDeliveryCharge,
  generateOrderNumber,
};