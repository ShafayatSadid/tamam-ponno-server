// routes/admin.js
const express = require("express");
const { ObjectId } = require("mongodb");
const { getCollection } = require("../lib/db");
const { verifyToken, requireAdmin } = require("../middleware/auth");
const { recomputeProductRating } = require("../lib/reviewHelpers");

const router = express.Router();

// ─────────────────────────────────────────────────────────────
// GET /admin/stats — Dashboard stats
// ─────────────────────────────────────────────────────────────
router.get("/stats", verifyToken, requireAdmin, async (req, res) => {
    try {
        const ordersCollection = await getCollection("orders");
        const productsCollection = await getCollection("products");
        const categoriesCollection = await getCollection("categories");
        const reviewsCollection = await getCollection("reviews");

        const [
            totalOrders,
            pendingOrders,
            deliveredOrders,
            totalProducts,
            totalCategories,
            lowStockProducts,
            recentOrders,
            pendingReviews,
        ] = await Promise.all([
            ordersCollection.countDocuments({}),
            ordersCollection.countDocuments({ orderStatus: "pending" }),
            ordersCollection.countDocuments({ orderStatus: "delivered" }),
            productsCollection.countDocuments({}),
            categoriesCollection.countDocuments({}),
            productsCollection
                .find({ stock: { $lte: 5 } })
                .limit(5)
                .toArray(),
            ordersCollection
                .find({})
                .sort({ createdAt: -1 })
                .limit(5)
                .toArray(),
            reviewsCollection.countDocuments({ status: "pending" }),
        ]);

        const revenueResult = await ordersCollection
            .aggregate([
                { $match: { orderStatus: "delivered" } },
                {
                    $group: {
                        _id: null,
                        total: { $sum: "$total" },
                    },
                },
            ])
            .toArray();

        const totalRevenue = revenueResult[0]?.total || 0;

        const customerCount = await ordersCollection
            .aggregate([
                { $group: { _id: "$customer.phone" } },
                { $count: "count" },
            ])
            .toArray();

        const totalCustomers = customerCount[0]?.count || 0;

        res.send({
            totalOrders,
            pendingOrders,
            deliveredOrders,
            totalProducts,
            totalCategories,
            totalCustomers,
            totalRevenue,
            lowStockProducts,
            recentOrders,
            pendingReviews,
        });
    } catch (err) {
        console.error("GET /admin/stats error:", err);
        res.status(500).send({ message: "Server error" });
    }
});

// ─────────────────────────────────────────────────────────────
// GET /admin/reviews — List all reviews with optional filter
// Query: ?status=pending|approved|rejected|all
// ─────────────────────────────────────────────────────────────
router.get("/reviews", verifyToken, requireAdmin, async (req, res) => {
    try {
        const { status } = req.query;
        const reviewsCollection = await getCollection("reviews");

        const query = {};
        if (status && status !== "all") {
            query.status = status;
        }

        const reviews = await reviewsCollection
            .find(query)
            .sort({ createdAt: -1 })
            .toArray();

        // Counts per status
        const counts = await reviewsCollection
            .aggregate([
                {
                    $group: {
                        _id: "$status",
                        count: { $sum: 1 },
                    },
                },
            ])
            .toArray();

        const countMap = { pending: 0, approved: 0, rejected: 0 };
        counts.forEach((c) => {
            if (countMap[c._id] !== undefined) countMap[c._id] = c.count;
        });

        res.send({
            reviews,
            counts: {
                ...countMap,
                all: countMap.pending + countMap.approved + countMap.rejected,
            },
        });
    } catch (err) {
        console.error("GET /admin/reviews error:", err);
        res.status(500).send({ message: "Server error" });
    }
});

// ─────────────────────────────────────────────────────────────
// PATCH /admin/reviews/:id — Approve or Reject
// Body: { status: "approved" | "rejected" }
// ─────────────────────────────────────────────────────────────
router.patch("/reviews/:id", verifyToken, requireAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body || {};

        if (!ObjectId.isValid(id)) {
            return res.status(400).send({ message: "Invalid id" });
        }

        if (!["approved", "rejected"].includes(status)) {
            return res.status(400).send({
                message: "Status must be 'approved' or 'rejected'",
            });
        }

        const reviewsCollection = await getCollection("reviews");
        const review = await reviewsCollection.findOne({
            _id: new ObjectId(id),
        });

        if (!review) {
            return res.status(404).send({ message: "Review not found" });
        }

        const updateDoc = {
            status,
            updatedAt: new Date(),
        };

        if (status === "approved") {
            updateDoc.approvedAt = new Date();
            updateDoc.approvedBy = req.user.id || req.user.sub;
        } else {
            updateDoc.approvedAt = null;
            updateDoc.approvedBy = null;
        }

        await reviewsCollection.updateOne(
            { _id: new ObjectId(id) },
            { $set: updateDoc }
        );

        // Recompute rating
        await recomputeProductRating(review.productId);

        const updated = await reviewsCollection.findOne({
            _id: new ObjectId(id),
        });

        res.send({
            message:
                status === "approved"
                    ? "রিভিউ অনুমোদন করা হয়েছে"
                    : "রিভিউ বাতিল করা হয়েছে",
            review: updated,
        });
    } catch (err) {
        console.error("PATCH /admin/reviews/:id error:", err);
        res.status(500).send({ message: "Server error" });
    }
});

// ─────────────────────────────────────────────────────────────
// DELETE /admin/reviews/:id — Delete permanently
// ─────────────────────────────────────────────────────────────
router.delete("/reviews/:id", verifyToken, requireAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        if (!ObjectId.isValid(id)) {
            return res.status(400).send({ message: "Invalid id" });
        }

        const reviewsCollection = await getCollection("reviews");
        const review = await reviewsCollection.findOne({
            _id: new ObjectId(id),
        });

        if (!review) {
            return res.status(404).send({ message: "Review not found" });
        }

        await reviewsCollection.deleteOne({ _id: new ObjectId(id) });

        // Recompute rating (in case deleted review was approved)
        await recomputeProductRating(review.productId);

        res.send({ message: "রিভিউ মুছে ফেলা হয়েছে", deletedId: id });
    } catch (err) {
        console.error("DELETE /admin/reviews/:id error:", err);
        res.status(500).send({ message: "Server error" });
    }
});

// ─────────────────────────────────────────────────────────────
// GET /admin/coupons — সব কুপন আনা
// ─────────────────────────────────────────────────────────────
router.get("/coupons", verifyToken, requireAdmin, async (req, res) => {
  try {
    const couponsCollection = await getCollection("coupons");
    const coupons = await couponsCollection
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    res.send(coupons);
  } catch (err) {
    console.error("GET /admin/coupons error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /admin/coupons — নতুন কুপন তৈরি
// ─────────────────────────────────────────────────────────────
router.post("/coupons", verifyToken, requireAdmin, async (req, res) => {
  try {
    const { code, discountType, discountValue, minPurchase, expiryDate } = req.body || {};

    if (!code || !discountType || discountValue === undefined) {
      return res.status(400).send({ message: "code, discountType and discountValue are required" });
    }

    const couponsCollection = await getCollection("coupons");

    // কোড ডুপ্লিকেট চেক
    const existing = await couponsCollection.findOne({ code: code.toUpperCase() });
    if (existing) {
      return res.status(409).send({ message: "এই কোডটি আগেই ব্যবহার করা হয়েছে" });
    }

    const newCoupon = {
      code: code.trim().toUpperCase(),
      discountType: discountType, // "percentage" বা "fixed"
      discountValue: Number(discountValue),
      minPurchase: Number(minPurchase) || 0,
      expiryDate: expiryDate ? new Date(expiryDate) : null,
      isActive: true,
      createdAt: new Date(),
    };

    const result = await couponsCollection.insertOne(newCoupon);

    res.status(201).send({
      message: "কুপন তৈরি হয়েছে",
      insertedId: result.insertedId,
      coupon: { _id: result.insertedId, ...newCoupon },
    });
  } catch (err) {
    console.error("POST /admin/coupons error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

// ─────────────────────────────────────────────────────────────
// PATCH /admin/coupons/:id — কুপন আপডেট বা স্ট্যাটাস টগল
// ─────────────────────────────────────────────────────────────
router.patch("/coupons/:id", verifyToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { discountType, discountValue, minPurchase, expiryDate, isActive } = req.body || {};

    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: "Invalid id" });
    }

    const couponsCollection = await getCollection("coupons");

    const updateDoc = {};
    if (discountType !== undefined) updateDoc.discountType = discountType;
    if (discountValue !== undefined) updateDoc.discountValue = Number(discountValue);
    if (minPurchase !== undefined) updateDoc.minPurchase = Number(minPurchase);
    if (expiryDate !== undefined) updateDoc.expiryDate = expiryDate ? new Date(expiryDate) : null;
    if (isActive !== undefined) updateDoc.isActive = Boolean(isActive);

    if (Object.keys(updateDoc).length === 0) {
      return res.status(400).send({ message: "No fields to update" });
    }

    const result = await couponsCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: updateDoc }
    );

    if (result.matchedCount === 0) {
      return res.status(404).send({ message: "Coupon not found" });
    }

    const updated = await couponsCollection.findOne({ _id: new ObjectId(id) });
    res.send({ message: "কুপন আপডেট হয়েছে", coupon: updated });
  } catch (err) {
    console.error("PATCH /admin/coupons/:id error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

// ─────────────────────────────────────────────────────────────
// DELETE /admin/coupons/:id — কুপন ডিলিট
// ─────────────────────────────────────────────────────────────
router.delete("/coupons/:id", verifyToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: "Invalid id" });
    }

    const couponsCollection = await getCollection("coupons");
    const result = await couponsCollection.deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).send({ message: "Coupon not found" });
    }

    res.send({ message: "কুপন ডিলিট হয়েছে", deletedId: id });
  } catch (err) {
    console.error("DELETE /admin/coupons/:id error:", err);
    res.status(500).send({ message: "Server error" });
  }
});


// ─────────────────────────────────────────────────────────────
// GET /admin/reviews — সব রিভিউ (Approved + Pending)
// ─────────────────────────────────────────────────────────────
router.get("/reviews", verifyToken, requireAdmin, async (req, res) => {
  try {
    const reviewsCollection = await getCollection("reviews");
    const reviews = await reviewsCollection
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    res.send(reviews);
  } catch (err) {
    console.error("GET /admin/reviews error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

// ─────────────────────────────────────────────────────────────
// PATCH /admin/reviews/:id — Approve / Reject / Edit
// ─────────────────────────────────────────────────────────────
router.patch("/reviews/:id", verifyToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { isApproved, name, profession, review, rating } = req.body || {};

    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: "Invalid id" });
    }

    const reviewsCollection = await getCollection("reviews");

    const updateDoc = {};
    if (isApproved !== undefined) updateDoc.isApproved = Boolean(isApproved);
    if (name !== undefined) updateDoc.name = name;
    if (profession !== undefined) updateDoc.profession = profession;
    if (review !== undefined) updateDoc.review = review;
    if (rating !== undefined) updateDoc.rating = Number(rating);

    if (Object.keys(updateDoc).length === 0) {
      return res.status(400).send({ message: "No fields to update" });
    }

    const result = await reviewsCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: updateDoc }
    );

    if (result.matchedCount === 0) {
      return res.status(404).send({ message: "Review not found" });
    }

    const updated = await reviewsCollection.findOne({ _id: new ObjectId(id) });
    res.send({ message: "রিভিউ আপডেট হয়েছে", review: updated });
  } catch (err) {
    console.error("PATCH /admin/reviews/:id error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

// ─────────────────────────────────────────────────────────────
// DELETE /admin/reviews/:id — রিভিউ ডিলিট
// ─────────────────────────────────────────────────────────────
router.delete("/reviews/:id", verifyToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: "Invalid id" });
    }

    const reviewsCollection = await getCollection("reviews");
    const result = await reviewsCollection.deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).send({ message: "Review not found" });
    }

    res.send({ message: "রিভিউ ডিলিট হয়েছে", deletedId: id });
  } catch (err) {
    console.error("DELETE /admin/reviews/:id error:", err);
    res.status(500).send({ message: "Server error" });
  }
});


module.exports = router;