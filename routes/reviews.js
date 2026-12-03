// routes/reviews.js
const express = require("express");
const { ObjectId } = require("mongodb");
const { getCollection } = require("../lib/db");
const { verifyToken } = require("../middleware/auth");

const router = express.Router();

// ─────────────────────────────────────────────────────────────
// POST /reviews — Create or update user's review (logged-in only)
// ─────────────────────────────────────────────────────────────
router.post("/", verifyToken, async (req, res) => {
    try {
        const { productSlug, rating, comment } = req.body || {};

        if (!productSlug) {
            return res
                .status(400)
                .send({ message: "Product slug required" });
        }

        const ratingNum = Number(rating);
        if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
            return res.status(400).send({
                message: "রেটিং ১ থেকে ৫ এর মধ্যে দিন",
            });
        }

        const commentText = String(comment || "").trim();
        if (commentText.length > 500) {
            return res.status(400).send({
                message: "রিভিউ ৫০০ অক্ষরের মধ্যে রাখুন",
            });
        }

        const productsCollection = await getCollection("products");
        const product = await productsCollection.findOne({
            slug: productSlug,
        });

        if (!product) {
            return res.status(404).send({ message: "পণ্য পাওয়া যায়নি" });
        }

        const userId = req.user.id || req.user.sub;
        const reviewsCollection = await getCollection("reviews");

        const existing = await reviewsCollection.findOne({
            userId,
            productId: product._id,
        });

        const reviewDoc = {
            productId: product._id,
            productSlug: product.slug,
            productName: product.name,
            userId,
            userName: req.user.name || "ব্যবহারকারী",
            userImage: req.user.image || null,
            rating: ratingNum,
            comment: commentText,
            status: "pending",
            createdAt: new Date(),
            approvedAt: null,
            approvedBy: null,
        };

        if (existing) {
            // Update existing review — reset status to pending
            await reviewsCollection.updateOne(
                { _id: existing._id },
                {
                    $set: {
                        rating: ratingNum,
                        comment: commentText,
                        userName: req.user.name || existing.userName,
                        userImage:
                            req.user.image !== undefined
                                ? req.user.image
                                : existing.userImage,
                        status: "pending",
                        approvedAt: null,
                        approvedBy: null,
                        updatedAt: new Date(),
                    },
                }
            );

            return res.send({
                message:
                    "আপনার রিভিউ আপডেট হয়েছে — যাচাইয়ের পরে প্রকাশিত হবে",
                review: { ...existing, ...reviewDoc },
            });
        }

        const result = await reviewsCollection.insertOne(reviewDoc);

        res.status(201).send({
            message: "ধন্যবাদ! রিভিউ যাচাইয়ের পরে প্রকাশিত হবে",
            reviewId: result.insertedId,
        });
    } catch (err) {
        console.error("POST /reviews error:", err);
        res.status(500).send({ message: "Server error" });
    }
});

// ─────────────────────────────────────────────────────────────
// GET /reviews/product/:slug — Approved reviews + summary (public)
// ─────────────────────────────────────────────────────────────
router.get("/product/:slug", async (req, res) => {
    try {
        const { slug } = req.params;
        const reviewsCollection = await getCollection("reviews");

        const reviews = await reviewsCollection
            .find({ productSlug: slug, status: "approved" })
            .sort({ approvedAt: -1, createdAt: -1 })
            .toArray();

        // Summary
        const total = reviews.length;
        const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
        const average = total > 0 ? Math.round((sum / total) * 10) / 10 : 0;

        // Distribution (৫★ কতগুলো, ৪★ কতগুলো...)
        const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        reviews.forEach((r) => {
            if (distribution[r.rating] !== undefined) {
                distribution[r.rating]++;
            }
        });

        res.send({
            reviews: reviews.map((r) => ({
                _id: r._id,
                userName: r.userName,
                userImage: r.userImage,
                rating: r.rating,
                comment: r.comment,
                createdAt: r.approvedAt || r.createdAt,
            })),
            summary: {
                average,
                total,
                distribution,
            },
        });
    } catch (err) {
        console.error("GET /reviews/product/:slug error:", err);
        res.status(500).send({ message: "Server error" });
    }
});

// ─────────────────────────────────────────────────────────────
// GET /reviews/my/:slug — Current user's review for this product
// ─────────────────────────────────────────────────────────────
router.get("/my/:slug", verifyToken, async (req, res) => {
    try {
        const { slug } = req.params;
        const userId = req.user.id || req.user.sub;

        const productsCollection = await getCollection("products");
        const product = await productsCollection.findOne({ slug });

        if (!product) {
            return res.status(404).send({ message: "পণ্য পাওয়া যায়নি" });
        }

        const reviewsCollection = await getCollection("reviews");
        const review = await reviewsCollection.findOne({
            userId,
            productId: product._id,
        });

        res.send({
            hasReviewed: !!review,
            review: review
                ? {
                      _id: review._id,
                      rating: review.rating,
                      comment: review.comment,
                      status: review.status,
                      createdAt: review.createdAt,
                  }
                : null,
        });
    } catch (err) {
        console.error("GET /reviews/my/:slug error:", err);
        res.status(500).send({ message: "Server error" });
    }
});

module.exports = router;