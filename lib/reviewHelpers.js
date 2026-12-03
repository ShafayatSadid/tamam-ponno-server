// lib/reviewHelpers.js
const { ObjectId } = require("mongodb");
const { getCollection } = require("./db");

// ─────────────────────────────────────────────────────────────
// Recompute product rating from approved reviews
// ─────────────────────────────────────────────────────────────
async function recomputeProductRating(productId) {
    const reviewsCollection = await getCollection("reviews");
    const productsCollection = await getCollection("products");

    const pid =
        typeof productId === "string" ? new ObjectId(productId) : productId;

    const result = await reviewsCollection
        .aggregate([
            { $match: { productId: pid, status: "approved" } },
            {
                $group: {
                    _id: null,
                    avg: { $avg: "$rating" },
                    count: { $sum: 1 },
                },
            },
        ])
        .toArray();

    const avg = result[0]?.avg || 0;
    const count = result[0]?.count || 0;
    const rounded = Math.round(avg * 10) / 10;

    await productsCollection.updateOne(
        { _id: pid },
        { $set: { rating: rounded, ratingCount: count } }
    );

    return { rating: rounded, ratingCount: count };
}

module.exports = { recomputeProductRating };