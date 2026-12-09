// routes/orders.js
const express = require("express");
const { ObjectId } = require("mongodb");
const { getCollection } = require("../lib/db");
const { verifyToken, requireAdmin } = require("../middleware/auth");
const { createConsignment } = require("../lib/steadfast");
const { sendOrderConfirmationEmail } = require("../lib/email");
const { orderLimiter } = require("../middleware/rateLimiter");
const { createOrder } = require("../services/orderService"); // ✅ সার্ভিস ইমপোর্ট

const router = express.Router();

const ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];

// ─────────────────────────────────────────────────────────────
// POST /orders — Create order
// ─────────────────────────────────────────────────────────────
router.post("/", orderLimiter, async (req, res) => {
    try {
        const { items, customer, paymentMethod = "COD", paymentInfo, note } = req.body || {};
        
        // সার্ভিস কল করে অর্ডার তৈরি
        const orderData = await createOrder({ items, customer, paymentMethod, paymentInfo, note });
        
        res.status(201).send({
            message: "অর্ডার সফলভাবে জমা হয়েছে",
            ...orderData,
        });
    } catch (err) {
        console.error("POST /orders error:", err);
        // সার্ভিস থেকে আসা এরর মেসেজ
        res.status(400).send({ message: err.message || "Server error" });
    }
});

// ─────────────────────────────────────────────────────────────
// GET /orders — List all orders (admin)
// ─────────────────────────────────────────────────────────────
router.get("/", verifyToken, requireAdmin, async (req, res) => {
    try {
        const { status, phone, page, limit } = req.query;
        const query = {};
        if (status && ORDER_STATUSES.includes(status)) query.orderStatus = status;
        if (phone) query["customer.phone"] = String(phone);

        const ordersCollection = await getCollection("orders");
        const pageNum = Math.max(1, parseInt(page) || 1);
        const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 20));
        const skip = (pageNum - 1) * limitNum;

        const [orders, total] = await Promise.all([
            ordersCollection.find(query).sort({ createdAt: -1 }).skip(skip).limit(limitNum).toArray(),
            ordersCollection.countDocuments(query),
        ]);

        res.send({ orders, total, page: pageNum, limit: limitNum, totalPages: Math.ceil(total / limitNum) || 1 });
    } catch (err) {
        res.status(500).send({ message: "Server error" });
    }
});

// ─────────────────────────────────────────────────────────────
// GET /orders/track/:orderNumber — Guest track
// ─────────────────────────────────────────────────────────────
router.get("/track/:orderNumber", async (req, res) => {
    try {
        const order = await (await getCollection("orders")).findOne({ orderNumber: String(req.params.orderNumber).trim() });
        if (!order) return res.status(404).send({ message: "অর্ডার পাওয়া যায়নি" });

        res.send({
            orderNumber: order.orderNumber,
            orderStatus: order.orderStatus,
            paymentMethod: order.paymentMethod,
            paymentStatus: order.paymentStatus,
            paymentInfo: order.paymentInfo,
            total: order.total,
            deliveryCharge: order.deliveryCharge,
            subtotal: order.subtotal,
            customer: { name: order.customer.name, phone: order.customer.phone },
            items: order.items,
            steadfast: order.steadfast,
            createdAt: order.createdAt,
        });
    } catch (err) {
        res.status(500).send({ message: "Server error" });
    }
});

// ─────────────────────────────────────────────────────────────
// GET /orders/:id — Single order (admin)
// ─────────────────────────────────────────────────────────────
router.get("/:id", verifyToken, requireAdmin, async (req, res) => {
    try {
        if (!ObjectId.isValid(req.params.id)) return res.status(400).send({ message: "Invalid id" });
        const order = await (await getCollection("orders")).findOne({ _id: new ObjectId(req.params.id) });
        if (!order) return res.status(404).send({ message: "Order not found" });
        res.send(order);
    } catch (err) {
        res.status(500).send({ message: "Server error" });
    }
});

// ─────────────────────────────────────────────────────────────
// PATCH /orders/:id — Update status/steadfast (admin)
// ─────────────────────────────────────────────────────────────
router.patch("/:id", verifyToken, requireAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        if (!ObjectId.isValid(id)) return res.status(400).send({ message: "Invalid id" });

        const { orderStatus, paymentStatus, adminNote, steadfast } = req.body || {};
        const updateDoc = {};
        if (orderStatus) updateDoc.orderStatus = orderStatus;
        if (paymentStatus) updateDoc.paymentStatus = paymentStatus;
        if (adminNote !== undefined) updateDoc.adminNote = String(adminNote).slice(0, 1000);
        if (steadfast) updateDoc.steadfast = steadfast;
        updateDoc.updatedAt = new Date();

        const ordersCollection = await getCollection("orders");
        const existingOrder = await ordersCollection.findOne({ _id: new ObjectId(id) });
        if (!existingOrder) return res.status(404).send({ message: "Order not found" });

        await ordersCollection.updateOne({ _id: new ObjectId(id) }, { $set: updateDoc });
        let updated = await ordersCollection.findOne({ _id: new ObjectId(id) });

        // Email Trigger
        if (existingOrder.orderStatus !== "confirmed" && updateDoc.orderStatus === "confirmed" && !existingOrder.emailSent) {
            if (updated.customer?.email) {
                const emailResult = await sendOrderConfirmationEmail(updated);
                if (emailResult.ok) {
                    await ordersCollection.updateOne({ _id: new ObjectId(id) }, { $set: { emailSent: true, emailSentAt: new Date() } });
                    updated = await ordersCollection.findOne({ _id: new ObjectId(id) });
                }
            }
        }

        res.send({ message: "Order updated", order: updated });
    } catch (err) {
        res.status(500).send({ message: "Server error" });
    }
});

// ─────────────────────────────────────────────────────────────
// POST /orders/:id/send-steadfast — Admin
// ─────────────────────────────────────────────────────────────
router.post("/:id/send-steadfast", verifyToken, requireAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        if (!ObjectId.isValid(id)) return res.status(400).send({ message: "Invalid id" });

        const ordersCollection = await getCollection("orders");
        const order = await ordersCollection.findOne({ _id: new ObjectId(id) });
        if (!order) return res.status(404).send({ message: "Order not found" });
        if (order.steadfast?.consignmentId) return res.status(409).send({ message: "আগেই পাঠানো হয়েছে" });
        if (order.orderStatus === "cancelled") return res.status(400).send({ message: "বাতিল অর্ডার পাঠানো যাবে না" });

        const result = await createConsignment(order);
        if (!result.ok) return res.status(502).send({ message: result.message || "Steadfast-এ পাঠানো যায়নি" });

        const updateDoc = {
            steadfast: {
                consignmentId: result.consignment.consignment_id,
                trackingCode: result.consignment.tracking_code,
                status: result.consignment.status || "in_review",
                sentAt: new Date(),
            },
            orderStatus: "shipped",
            updatedAt: new Date(),
        };

        await ordersCollection.updateOne({ _id: new ObjectId(id) }, { $set: updateDoc });
        const updated = await ordersCollection.findOne({ _id: new ObjectId(id) });

        res.send({ message: "Steadfast-এ সফলভাবে পাঠানো হয়েছে", order: updated });
    } catch (err) {
        res.status(500).send({ message: "Server error" });
    }
});

module.exports = router;