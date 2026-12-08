// routes/coupons.js
const express = require("express");
const { getCollection } = require("../lib/db");
const router = express.Router();

// POST /coupons/validate — কুপন ভ্যালিডেট করা
router.post("/validate", async (req, res) => {
  try {
    const { code, cartTotal } = req.body || {};

    if (!code) {
      return res.status(400).send({ message: "কুপন কোড দিন" });
    }

    const couponsCollection = await getCollection("coupons");
    const coupon = await couponsCollection.findOne({ 
      code: code.toUpperCase().trim() 
    });

    if (!coupon) {
      return res.status(404).send({ message: "কুপনটি সঠিক নয়" });
    }

    if (!coupon.isActive) {
      return res.status(400).send({ message: "কুপনটি নিষ্ক্রিয় করা হয়েছে" });
    }

    // মেয়াদ চেক
    if (coupon.expiryDate && new Date(coupon.expiryDate) < new Date()) {
      return res.status(400).send({ message: "কুপনের মেয়াদ শেষ হয়ে গেছে" });
    }

    // ন্যূনতম কেনাকাটার শর্ত চেক
    if (coupon.minPurchase > 0 && cartTotal < coupon.minPurchase) {
      return res.status(400).send({ 
        message: `কুপনটি ব্যবহার করতে কমপক্ষে ৳${coupon.minPurchase} টাকার কেনাকাটা করতে হবে` 
      });
    }

    // ডিসকাউন্ট ক্যালকুলেশন
    let discountAmount = 0;
    if (coupon.discountType === "percentage") {
      discountAmount = (cartTotal * coupon.discountValue) / 100;
    } else {
      discountAmount = coupon.discountValue;
    }

    // ডিসকাউন্ট যেন টোটালের চেয়ে বেশি না হয়
    if (discountAmount > cartTotal) {
      discountAmount = cartTotal;
    }

    res.send({
      message: "কুপন সফলভাবে প্রয়োগ হয়েছে",
      coupon: {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        discountAmount,
      },
    });
  } catch (err) {
    console.error("POST /coupons/validate error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

module.exports = router;