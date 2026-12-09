// services/orderService.js
const { ObjectId } = require("mongodb");
const { getCollection } = require("../lib/db");
const { getDeliveryCharge, generateOrderNumber } = require("../lib/orderHelpers");

async function createOrder({ items, customer, paymentMethod, paymentInfo, note }) {
    // ─── 1. Validation ───
    if (!items || !Array.isArray(items) || items.length === 0) {
        throw new Error("কার্ট খালি");
    }

    if (!customer || !customer.name?.trim() || !customer.phone?.trim() || !customer.address) {
        throw new Error("নাম, ফোন ও ঠিকানা দিতে হবে");
    }

    const phone = String(customer.phone).trim();
    if (!/^01[3-9]\d{8}$/.test(phone)) {
        throw new Error("সঠিক ফোন নাম্বার দিন (১১ ডিজিট)");
    }

    const allowedMethods = ["COD", "MANUAL"];
    if (!allowedMethods.includes(paymentMethod)) {
        throw new Error("অবৈধ পেমেন্ট পদ্ধতি");
    }

    if (items.length > 30) {
        throw new Error("একবারে সর্বোচ্চ ৩০টি পণ্য");
    }

    // ─── 2. Price lookup + stock validation ───
    const productsCollection = await getCollection("products");
    const orderItems = [];
    let subtotal = 0;

    for (const item of items) {
        const slug = String(item?.slug || "").trim();
        const qty = Number(item?.qty);
        const variantSize = item?.size ? String(item.size).trim() : null;

        if (!slug || !Number.isInteger(qty) || qty < 1 || qty > 100) {
            throw new Error("প্রতিটি পণ্যের তথ্য সঠিক নয়");
        }

        const product = await productsCollection.findOne({ slug });
        if (!product) throw new Error(`পণ্য পাওয়া যায়নি: ${slug}`);

        let effectivePrice = Number(product.price);
        let variantSnapshot = null;
        const productHasVariants = Array.isArray(product.variants) && product.variants.length > 0;

        if (productHasVariants) {
            if (!variantSize) throw new Error(`"${product.name}" এর জন্য সাইজ নির্বাচন করুন`);
            const variant = product.variants.find((v) => v.size === variantSize);
            if (!variant) throw new Error(`"${product.name}" এর নির্বাচিত সাইজ পাওয়া যায়নি`);
            variantSnapshot = { size: variant.size, label: variant.size };
        }

        if (Number(product.stock) < qty) {
            throw new Error(`"${product.name}" এর স্টক অপর্যাপ্ত (মাত্র ${product.stock}টি আছে)`);
        }

        const lineTotal = effectivePrice * qty;
        subtotal += lineTotal;

        orderItems.push({
            productId: product._id,
            slug: product.slug,
            name: product.name,
            variant: variantSnapshot,
            price: effectivePrice,
            qty,
            lineTotal,
            image: product.images?.[0] || null,
        });
    }

    // ─── 3. Delivery charge + Total ───
    const deliveryCharge = getDeliveryCharge(customer.address);
    const total = subtotal + deliveryCharge;
    const orderNumber = await generateOrderNumber();

    // ─── 4. Build Order Document ───
    const newOrder = {
        orderNumber,
        user: null,
        customer: {
            name: String(customer.name).trim(),
            phone,
            email: customer.email ? String(customer.email).trim() : null,
            address: {
                division: customer.address.division || "",
                district: customer.address.district || "",
                area: customer.address.area || "",
                fullAddress: String(customer.address.fullAddress || "").trim(),
            },
        },
        items: orderItems,
        subtotal,
        deliveryCharge,
        discount: 0,
        couponCode: null,
        total,
        paymentMethod,
        paymentStatus: paymentMethod === "COD" ? "cod-pending" : "unpaid",
        paymentInfo: paymentMethod === "MANUAL" ? {
            transactionId: paymentInfo?.transactionId || "",
            lastFourDigits: paymentInfo?.lastFourDigits || "",
        } : null,
        orderStatus: "pending",
        adminNote: note ? String(note).slice(0, 500) : "",
        steadfast: { consignmentId: null, trackingCode: null, sentAt: null },
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    // ─── 5. Insert Order ───
    const ordersCollection = await getCollection("orders");
    const result = await ordersCollection.insertOne(newOrder);

    // ─── 6. Decrement stock + Rollback ───
    const successfulUpdates = [];

    for (const item of orderItems) {
        let updateResult;
        if (item.variant && item.variant.size) {
            updateResult = await productsCollection.updateOne(
                { _id: item.productId, variants: { $elemMatch: { size: item.variant.size, stock: { $gte: item.qty } } } },
                { $inc: { "variants.$.stock": -item.qty, stock: -item.qty } }
            );
        } else {
            updateResult = await productsCollection.updateOne(
                { _id: item.productId, stock: { $gte: item.qty } },
                { $inc: { stock: -item.qty } }
            );
        }

        if (updateResult.modifiedCount === 0) {
            // Rollback
            await ordersCollection.deleteOne({ _id: result.insertedId });
            for (const success of successfulUpdates) {
                if (success.variant) {
                    await productsCollection.updateOne(
                        { _id: success.productId, "variants.size": success.variant },
                        { $inc: { "variants.$.stock": success.qty, stock: success.qty } }
                    );
                } else {
                    await productsCollection.updateOne(
                        { _id: success.productId },
                        { $inc: { stock: success.qty } }
                    );
                }
            }
            throw new Error(`দুঃখিত, "${item.name}" ${item.variant ? `(${item.variant.size})` : ''} এর স্টক শেষ হয়ে গেছে!`);
        }
        successfulUpdates.push({ productId: item.productId, variant: item.variant?.size || null, qty: item.qty });
    }

    return {
        orderId: result.insertedId,
        orderNumber,
        subtotal,
        deliveryCharge,
        total,
        paymentMethod,
        orderStatus: "pending",
    };
}

module.exports = { createOrder };