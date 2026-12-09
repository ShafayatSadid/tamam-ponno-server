// index.js
const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { connectDB } = require("./lib/db");
const categoriesRouter = require("./routes/categories");
const productsRouter = require("./routes/products");
const adminRouter = require("./routes/admin");
const reviewsRouter = require("./routes/reviews");
const couponsRouter = require("./routes/coupons");
const ordersRouter = require("./routes/orders");

// ✅ রেট লিমিটার ইমপোর্ট (যদি গ্লোবালি ব্যবহার করতে চান)
const { generalLimiter } = require("./middleware/rateLimiter");

const app = express();
const PORT = process.env.PORT || 5000;

// ✅ Vercel-এর প্রক্সির জন্য (রেট লিমিটিং সঠিকভাবে কাজ করার জন্য)
app.set("trust proxy", 1);

app.use(cors());
app.use(express.json());

// ✅ যদি গ্লোবালি রেট লিমিট চান, এখানে আনকমেন্ট করুন
app.use(generalLimiter);

// Health check
app.get("/", (req, res) => {
  res.send({ message: "Tamam ponno server running" });
});

// Routes
app.use("/categories", categoriesRouter);
app.use("/products", productsRouter);
app.use("/admin", adminRouter);
app.use("/reviews", reviewsRouter);
app.use("/coupons", couponsRouter);
app.use("/orders", ordersRouter);

// Connect DB, তারপর listen
connectDB()
  .then(() => {
    console.log("MongoDB connected");
    // Vercel Serverless-এ app.listen কাজ করে না, তাই কন্ডিশন দিয়ে চেক করা হলো
    if (process.env.NODE_ENV !== "production") {
      app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
    }
  })
  .catch((err) => {
    console.error("DB connection failed:", err);
    // Vercel-এ process.exit(1) দিলে পুরো সার্ভার ক্র্যাশ করতে পারে, তাই কন্ডিশন
    if (process.env.NODE_ENV !== "production") {
      process.exit(1);
    }
  });

// ✅ Vercel-এর জন্য এক্সপোর্ট করা আবশ্যক
module.exports = app;