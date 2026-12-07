// routes/products.js
const express = require("express");
const { ObjectId } = require("mongodb");
const { getCollection } = require("../lib/db");
const { verifyToken, requireAdmin } = require("../middleware/auth");

const router = express.Router();

// GET /products — filter, sort, search সব একসাথে
router.get("/", async (req, res) => {
  try {
    const {
      category,
      minPrice,
      maxPrice,
      sort,
      search,
      featured,
      newArrival,
      bestSeller,
    } = req.query;

    const query = {};

    if (category) query.category = category;

    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = Number(minPrice);
      if (maxPrice) query.price.$lte = Number(maxPrice);
    }

    if (featured === "true") query.featured = true;
    if (newArrival === "true") query.newArrival = true;
    if (bestSeller === "true") query.bestSeller = true;

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
      ];
    }

    let sortOption = { createdAt: -1 }; // default: newest
    if (sort === "price_asc") sortOption = { price: 1 };
    else if (sort === "price_desc") sortOption = { price: -1 };
    else if (sort === "popular") sortOption = { rating: -1 };
    else if (sort === "newest") sortOption = { createdAt: -1 };

    const collection = await getCollection("products");
    const products = await collection.find(query).sort(sortOption).toArray();

    res.send(products);
  } catch (err) {
    console.error("GET /products error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

// ✅ ১. GET /products/:id (Admin Edit-এর জন্য) — এটা আগে থাকতে হবে


// ✅ ২. GET /products/:slug — এটা পরে থাকবে
router.get("/:slug", async (req, res) => {
  try {
    const { slug } = req.params;
    
    // যদি আইডি না হয়ে slug হয়, তবেই এই রাউটে আসবে
    if (ObjectId.isValid(slug)) {
        return res.status(400).send({ message: "Invalid slug" });
    }

    const collection = await getCollection("products");
    const product = await collection.findOne({ slug });

    if (!product) {
      return res.status(404).send({ message: "Product not found" });
    }

    res.send(product);
  } catch (err) {
    console.error("GET /products/:slug error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

// POST /products — নতুন প্রোডাক্ট
router.post("/", verifyToken, requireAdmin, async (req, res) => {
  try {
    const {
      name,
      slug,
      category,
      price,
      oldPrice,
      stock,
      images,
      description,
      featured,
      newArrival,
      bestSeller,
      variants, // নতুন: ভ্যারিয়েন্ট অ্যারে
    } = req.body;

    // Required field check
    if (!name || !slug || !category || price === undefined) {
      return res.status(400).send({
        message: "name, slug, category and price are required",
      });
    }

    const priceNum = Number(price);
    if (isNaN(priceNum) || priceNum < 0) {
      return res.status(400).send({ message: "Invalid price" });
    }

    // Old Price হ্যান্ডলিং
    let oldPriceNum = null;
    if (oldPrice !== undefined && oldPrice !== null && oldPrice !== "") {
      oldPriceNum = Number(oldPrice);
      if (isNaN(oldPriceNum) || oldPriceNum <= priceNum) {
        return res.status(400).send({ message: "Old price must be greater than current price" });
      }
    }

    // Stock এবং Variants হ্যান্ডলিং
    let stockNum = 0;
    let variantsArray = [];

    if (Array.isArray(variants) && variants.length > 0) {
      // যদি ভ্যারিয়েন্ট থাকে, তবে মোট স্টক হবে সব ভ্যারিয়েন্টের যোগফল
      variantsArray = variants.map((v) => ({
        size: String(v.size).trim().toUpperCase(),
        stock: Number(v.stock) || 0,
      }));
      stockNum = variantsArray.reduce((acc, curr) => acc + curr.stock, 0);
    } else {
      // যদি ভ্যারিয়েন্ট না থাকে, তবে সাধারণ স্টক
      stockNum = stock !== undefined ? Number(stock) : 0;
      if (isNaN(stockNum) || stockNum < 0) {
        return res.status(400).send({ message: "Invalid stock" });
      }
    }

    // Category আছে কিনা চেক
    const categoryCollection = await getCollection("categories");
    const categoryExists = await categoryCollection.findOne({ slug: category });
    if (!categoryExists) {
      return res.status(400).send({ message: "Category not found" });
    }

    const collection = await getCollection("products");

    // Slug duplicate চেক
    const existing = await collection.findOne({ slug });
    if (existing) {
      return res.status(409).send({ message: "Slug already exists" });
    }

    const newProduct = {
      name,
      slug,
      category,
      price: priceNum,
      oldPrice: oldPriceNum,
      stock: stockNum,
      variants: variantsArray,
      images: Array.isArray(images) ? images : [],
      description: description || "",
      rating: 0,
      featured: Boolean(featured),
      newArrival: newArrival !== undefined ? Boolean(newArrival) : true,
      bestSeller: Boolean(bestSeller),
      createdAt: new Date(),
    };

    const result = await collection.insertOne(newProduct);

    res.status(201).send({
      message: "Product created",
      insertedId: result.insertedId,
      product: { _id: result.insertedId, ...newProduct },
    });
  } catch (err) {
    console.error("POST /products error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

// PATCH /products/:id — আপডেট
router.patch("/:id", verifyToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: "Invalid id" });
    }

    const collection = await getCollection("products");
    const existingProduct = await collection.findOne({ _id: new ObjectId(id) });

    if (!existingProduct) {
      return res.status(404).send({ message: "Product not found" });
    }

    const allowed = [
      "name",
      "slug",
      "category",
      "price",
      "oldPrice",
      "stock",
      "variants",
      "images",
      "description",
      "rating",
      "featured",
      "newArrival",
      "bestSeller",
    ];

    const updateDoc = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updateDoc[key] = req.body[key];
    }

    if (Object.keys(updateDoc).length === 0) {
      return res.status(400).send({ message: "No fields to update" });
    }

    // Number convert & validation
    if (updateDoc.price !== undefined) {
      updateDoc.price = Number(updateDoc.price);
      if (isNaN(updateDoc.price) || updateDoc.price < 0) {
        return res.status(400).send({ message: "Invalid price" });
      }
    }

    if (updateDoc.oldPrice !== undefined) {
      if (updateDoc.oldPrice === null || updateDoc.oldPrice === "") {
        updateDoc.oldPrice = null;
      } else {
        updateDoc.oldPrice = Number(updateDoc.oldPrice);
        const currentPrice = updateDoc.price !== undefined ? updateDoc.price : existingProduct.price;
        if (isNaN(updateDoc.oldPrice) || updateDoc.oldPrice <= currentPrice) {
          return res.status(400).send({ message: "Old price must be greater than current price" });
        }
      }
    }

    // Variants এবং Stock হ্যান্ডলিং
    if (updateDoc.variants !== undefined) {
      if (Array.isArray(updateDoc.variants) && updateDoc.variants.length > 0) {
        updateDoc.variants = updateDoc.variants.map((v) => ({
          size: String(v.size).trim().toUpperCase(),
          stock: Number(v.stock) || 0,
        }));
        // ভ্যারিয়েন্ট আপডেট হলে মেইন স্টকও অটো আপডেট হবে
        updateDoc.stock = updateDoc.variants.reduce((acc, curr) => acc + curr.stock, 0);
      } else {
        // যদি ভ্যারিয়েন্ট খালি অ্যারে পাঠানো হয়, তবে মেইন স্টক আপডেট হবে
        updateDoc.variants = [];
        if (updateDoc.stock !== undefined) {
          updateDoc.stock = Number(updateDoc.stock);
          if (isNaN(updateDoc.stock) || updateDoc.stock < 0) {
            return res.status(400).send({ message: "Invalid stock" });
          }
        }
      }
    } else if (updateDoc.stock !== undefined) {
      // যদি শুধু স্টক আপডেট করা হয় (ভ্যারিয়েন্ট ছাড়া)
      updateDoc.stock = Number(updateDoc.stock);
      if (isNaN(updateDoc.stock) || updateDoc.stock < 0) {
        return res.status(400).send({ message: "Invalid stock" });
      }
    }

    if (updateDoc.rating !== undefined) {
      updateDoc.rating = Number(updateDoc.rating);
    }

    // slug বদলালে duplicate চেক
    if (updateDoc.slug) {
      const duplicate = await collection.findOne({
        slug: updateDoc.slug,
        _id: { $ne: new ObjectId(id) },
      });
      if (duplicate) {
        return res.status(409).send({ message: "Slug already exists" });
      }
    }

    // category বদলালে exist চেক
    if (updateDoc.category) {
      const categoryCollection = await getCollection("categories");
      const categoryExists = await categoryCollection.findOne({
        slug: updateDoc.category,
      });
      if (!categoryExists) {
        return res.status(400).send({ message: "Category not found" });
      }
    }

    const result = await collection.updateOne(
      { _id: new ObjectId(id) },
      { $set: updateDoc }
    );

    const updated = await collection.findOne({ _id: new ObjectId(id) });
    res.send({ message: "Product updated", product: updated });
  } catch (err) {
    console.error("PATCH /products/:id error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

// DELETE /products/:id
router.delete("/:id", verifyToken, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: "Invalid id" });
    }

    const collection = await getCollection("products");
    const result = await collection.deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).send({ message: "Product not found" });
    }

    res.send({ message: "Product deleted", deletedId: id });
  } catch (err) {
    console.error("DELETE /products/:id error:", err);
    res.status(500).send({ message: "Server error" });
  }
});

module.exports = router;