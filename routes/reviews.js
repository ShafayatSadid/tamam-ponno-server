// routes/reviews.js
const express = require("express");
const { getCollection } = require("../lib/db");
const { reviewLimiter } = require("../middleware/rateLimiter");
const router = express.Router();

// POST /reviews — কাস্টমারের রিভিউ সাবমিট (পাবলিক)
router.post("/", reviewLimiter, async (req, res) => {
  try {
    const { name, profession, review, rating, image } = req.body || {};

    if (!name || !review || !rating) {
      return res.status(400).send({ message: "নাম, রিভিউ এবং রেটিং আবশ্যক" });
    }

    const ratingNum = Number(rating);
    if (ratingNum < 1 || ratingNum > 5) {
      return res.status(400).send({ message: "রেটিং ১ থেকে ৫ এর মধ্যে হতে হবে" });
    }

    const reviewsCollection = await getCollection("reviews");

    const newReview = {
      name: name.trim(),
      profession: profession ? profession.trim() : "Customer",
      review: review.trim(),
      rating: ratingNum,
      image: image || "",
      isApproved: false, // ডিফল্টভাবে Pending থাকবে
      createdAt: new Date(),
    };

    const result = await reviewsCollection.insertOne(newReview);

    res.status(201).send({
      message: "ধন্যবাদ! আপনার রিভিউটি যাচাইয়ের পর প্রকাশ করা হবে।",
      reviewId: result.insertedId,
    });
  } catch (err) {
    console.error("POST /reviews error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

// GET /reviews — হোমপেজের জন্য শুধু Approved রিভিউ (পাবলিক)
router.get("/", async (req, res) => {
  try {
    const reviewsCollection = await getCollection("reviews");
    const reviews = await reviewsCollection
      .find({ isApproved: true })
      .sort({ createdAt: -1 })
      .toArray();
    res.send(reviews);
  } catch (err) {
    console.error("GET /reviews error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

module.exports = router;