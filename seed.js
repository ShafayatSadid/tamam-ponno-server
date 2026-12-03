// seed.js
require("dotenv").config();
const { MongoClient } = require("mongodb");
const dns = require("dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);

const uri = process.env.MONGODB_URI;
const dbName = "tamam-ponno"; // আপনার ডাটাবেসের নাম

if (!uri) {
  throw new Error("MONGODB_URI is not defined in .env");
}

const client = new MongoClient(uri);

const categoriesData = [
  { name: "Jubba", slug: "jubba", image: "/images/jubba.jpg" },
  { name: "Panjabi", slug: "panjabi", image: "/images/panjabi.jpg" },
  { name: "Borkha", slug: "borkha", image: "/images/borkha.jpg" },
  { name: "T-Shirt", slug: "t-shirt", image: "/images/tshirt.jpg" },
  { name: "Abaya", slug: "abaya", image: "/images/abaya.jpg" },
  { name: "Pant", slug: "pant", image: "/images/pant.jpg" },
];

// ২০টি ডামি প্রোডাক্টের ডাটা
const productsData = [
  // Jubba (4)
  {
    name: "Premium Cotton Jubba",
    slug: "premium-cotton-jubba",
    category: "jubba",
    price: 1990,
    oldPrice: 2500,
    images: ["/images/jubba.jpg"],
    description: "১০০% এক্সপোর্ট কোয়ালিটি কটন দিয়ে তৈরি। গরমে আরামদায়ক এবং রঙ সহজে নষ্ট হয় না।",
    variants: [{ size: "M", stock: 10 }, { size: "L", stock: 15 }, { size: "XL", stock: 5 }],
    featured: true,
    newArrival: true,
    bestSeller: true,
  },
  {
    name: "Classic Navy Blue Jubba",
    slug: "classic-navy-blue-jubba",
    category: "jubba",
    price: 2490,
    oldPrice: null,
    images: ["/images/jubba.jpg"],
    description: "আভিজাত্যের ছোঁয়ায় তৈরি প্রতিটি জুব্বা, যা আপনার ব্যক্তিত্বকে করে তুলবে অনন্য।",
    variants: [{ size: "M", stock: 5 }, { size: "L", stock: 8 }, { size: "XL", stock: 2 }],
    featured: false,
    newArrival: true,
    bestSeller: false,
  },
  {
    name: "Embroidered Luxury Jubba",
    slug: "embroidered-luxury-jubba",
    category: "jubba",
    price: 3500,
    oldPrice: 4000,
    images: ["/images/jubba.jpg"],
    description: "হাতে বোনা নকশি এবং প্রিমিয়াম ফেব্রিকের নিখুঁত মেলবন্ধন।",
    variants: [{ size: "L", stock: 6 }, { size: "XL", stock: 4 }],
    featured: true,
    newArrival: false,
    bestSeller: true,
  },
  {
    name: "Simple Casual Jubba",
    slug: "simple-casual-jubba",
    category: "jubba",
    price: 1500,
    oldPrice: null,
    images: ["/images/jubba.jpg"],
    description: "প্রতিদিনের ব্যবহারের জন্য আরামদায়ক ও সাশ্রয়ী জুব্বা।",
    variants: [{ size: "M", stock: 20 }, { size: "L", stock: 20 }],
    featured: false,
    newArrival: false,
    bestSeller: false,
  },

  // Panjabi (4)
  {
    name: "Premium Cotton Panjabi",
    slug: "premium-cotton-panjabi",
    category: "panjabi",
    price: 1990,
    oldPrice: 2500,
    images: ["/images/panjabi.jpg"],
    description: "সুবাসেই বলে দেবে আসলটা। আধুনিক ডিজাইনের প্রিমিয়াম পাঞ্জাবি।",
    variants: [{ size: "M", stock: 12 }, { size: "L", stock: 18 }, { size: "XL", stock: 10 }],
    featured: true,
    newArrival: true,
    bestSeller: true,
  },
  {
    name: "Elegant Eid Panjabi",
    slug: "elegant-eid-panjabi",
    category: "panjabi",
    price: 2990,
    oldPrice: 3500,
    images: ["/images/panjabi.jpg"],
    description: "ঈদ স্পেশাল কালেকশন। আভিজাত্যের ছোঁয়ায় নতুন পাঞ্জাবি ২০২৬।",
    variants: [{ size: "L", stock: 8 }, { size: "XL", stock: 6 }],
    featured: true,
    newArrival: true,
    bestSeller: false,
  },
  {
    name: "Classic White Panjabi",
    slug: "classic-white-panjabi",
    category: "panjabi",
    price: 1790,
    oldPrice: null,
    images: ["/images/panjabi.jpg"],
    description: "সাদা রঙের ক্লাসিক পাঞ্জাবি, যা যেকোনো অনুষ্ঠানে মানায়।",
    variants: [{ size: "M", stock: 15 }, { size: "L", stock: 15 }],
    featured: false,
    newArrival: false,
    bestSeller: true,
  },
  {
    name: "Trendy Printed Panjabi",
    slug: "trendy-printed-panjabi",
    category: "panjabi",
    price: 2190,
    oldPrice: 2600,
    images: ["/images/panjabi.jpg"],
    description: "নতুন কালেকশনের প্রিন্টেড পাঞ্জাবি, যুবকদের জন্য পারফেক্ট।",
    variants: [{ size: "M", stock: 10 }, { size: "L", stock: 10 }, { size: "XL", stock: 5 }],
    featured: false,
    newArrival: true,
    bestSeller: false,
  },

  // Borkha (4)
  {
    name: "Elegant Black Borkha",
    slug: "elegant-black-borkha",
    category: "borkha",
    price: 3500,
    oldPrice: 4000,
    images: ["/images/borkha.jpg"],
    description: "শালীনতা ও আধুনিকতার নিখুঁত মেলবন্ধন। আরামদায়ক ফেব্রিক ও এক্সক্লুসিভ ডিজাইন।",
    variants: [{ size: "M", stock: 8 }, { size: "L", stock: 12 }],
    featured: true,
    newArrival: true,
    bestSeller: true,
  },
  {
    name: "Minimalist Dubai Borkha",
    slug: "minimalist-dubai-borkha",
    category: "borkha",
    price: 4200,
    oldPrice: 4800,
    images: ["/images/borkha.jpg"],
    description: "দুবাই স্টাইলের প্রিমিয়াম বোরখা, যা আপনার ব্যক্তিত্বকে করে তুলবে অনন্য।",
    variants: [{ size: "L", stock: 6 }, { size: "XL", stock: 4 }],
    featured: true,
    newArrival: false,
    bestSeller: true,
  },
  {
    name: "Floral Printed Borkha",
    slug: "floral-printed-borkha",
    category: "borkha",
    price: 2800,
    oldPrice: null,
    images: ["/images/borkha.jpg"],
    description: "হালকা ফেব্রিক ও সুন্দর ফ্লোরাল প্রিন্টের বোরখা।",
    variants: [{ size: "M", stock: 10 }, { size: "L", stock: 10 }],
    featured: false,
    newArrival: true,
    bestSeller: false,
  },
  {
    name: "Premium Silk Borkha",
    slug: "premium-silk-borkha",
    category: "borkha",
    price: 5500,
    oldPrice: 6000,
    images: ["/images/borkha.jpg"],
    description: "সিল্কের তৈরি প্রিমিয়াম বোরখা, বিশেষ অনুষ্ঠানের জন্য।",
    variants: [{ size: "L", stock: 3 }],
    featured: false,
    newArrival: false,
    bestSeller: false,
  },

  // T-Shirt (3)
  {
    name: "Minimalist White T-Shirt",
    slug: "minimalist-white-tshirt",
    category: "t-shirt",
    price: 890,
    oldPrice: 1200,
    images: ["/images/panjabi.jpg"], // ডামি ছবি
    description: "প্রতিদিনের ব্যবহারের জন্য আরামদায়ক কটন টি-শার্ট।",
    variants: [{ size: "M", stock: 25 }, { size: "L", stock: 25 }, { size: "XL", stock: 15 }],
    featured: false,
    newArrival: true,
    bestSeller: true,
  },
  {
    name: "Oversized Drop Shoulder T-Shirt",
    slug: "oversized-drop-shoulder-tshirt",
    category: "t-shirt",
    price: 1290,
    oldPrice: null,
    images: ["/images/panjabi.jpg"],
    description: "ওভারসাইজড ড্রপ শোল্ডার টি-শার্ট, যা জেনারেশন জেড-এর কাছে জনপ্রিয়।",
    variants: [{ size: "L", stock: 20 }, { size: "XL", stock: 10 }],
    featured: true,
    newArrival: true,
    bestSeller: false,
  },
  {
    name: "Graphic Print T-Shirt",
    slug: "graphic-print-tshirt",
    category: "t-shirt",
    price: 990,
    oldPrice: 1100,
    images: ["/images/panjabi.jpg"],
    description: "আকর্ষণীয় গ্রাফিক প্রিন্টের টি-শার্ট, ক্যাজুয়াল আউটিংয়ের জন্য পারফেক্ট।",
    variants: [{ size: "M", stock: 15 }, { size: "L", stock: 15 }],
    featured: false,
    newArrival: false,
    bestSeller: false,
  },

  // Abaya (3)
  {
    name: "Classic Fit Abaya",
    slug: "classic-fit-abaya",
    category: "abaya",
    price: 2990,
    oldPrice: 3500,
    images: ["/images/borkha.jpg"], // ডামি ছবি
    description: "ক্লাসিক ফিট এবং আরামদায়ক ফেব্রিকের আবায়া।",
    variants: [{ size: "M", stock: 10 }, { size: "L", stock: 10 }],
    featured: true,
    newArrival: false,
    bestSeller: true,
  },
  {
    name: "Embellished Evening Abaya",
    slug: "embellished-evening-abaya",
    category: "abaya",
    price: 4500,
    oldPrice: 5000,
    images: ["/images/borkha.jpg"],
    description: "সান্ধ্যকালীন অনুষ্ঠানের জন্য ডিজাইন করা হয়েছে।",
    variants: [{ size: "L", stock: 5 }],
    featured: true,
    newArrival: true,
    bestSeller: false,
  },
  {
    name: "Simple Daily Wear Abaya",
    slug: "simple-daily-wear-abaya",
    category: "abaya",
    price: 1990,
    oldPrice: null,
    images: ["/images/borkha.jpg"],
    description: "প্রতিদিনের ব্যবহারের জন্য সাশ্রয়ী ও আরামদায়ক আবায়া।",
    variants: [{ size: "M", stock: 20 }, { size: "L", stock: 20 }],
    featured: false,
    newArrival: false,
    bestSeller: false,
  },

  // Pant (2)
  {
    name: "Slim Fit Chino Pant",
    slug: "slim-fit-chino-pant",
    category: "pant",
    price: 1590,
    oldPrice: 1800,
    images: ["/images/panjabi.jpg"], // ডামি ছবি
    description: "প্রিমিয়াম কটন দিয়ে তৈরি স্লিম ফিট চিনো প্যান্ট।",
    variants: [{ size: "30", stock: 10 }, { size: "32", stock: 15 }, { size: "34", stock: 10 }],
    featured: false,
    newArrival: true,
    bestSeller: true,
  },
  {
    name: "Formal Cotton Trouser",
    slug: "formal-cotton-trouser",
    category: "pant",
    price: 1890,
    oldPrice: null,
    images: ["/images/panjabi.jpg"],
    description: "অফিস বা ফরমাল অকেশনের জন্য আরামদায়ক কটন ট্রাউজার।",
    variants: [{ size: "32", stock: 8 }, { size: "34", stock: 8 }],
    featured: false,
    newArrival: false,
    bestSeller: false,
  },
];

async function seedDatabase() {
  try {
    await client.connect();
    console.log("Connected to MongoDB!");

    const db = client.db(dbName);
    const categoriesCollection = db.collection("categories");
    const productsCollection = db.collection("products");

    // ১. ক্যাটাগরি চেক এবং ইনসার্ট (যদি না থাকে)
    const existingCategories = await categoriesCollection.countDocuments();
    if (existingCategories === 0) {
      await categoriesCollection.insertMany(categoriesData);
      console.log("Categories seeded!");
    } else {
      console.log("Categories already exist, skipping...");
    }

    // ২. প্রোডাক্ট ক্লিন করা (আগের ডাটা থাকলে মুছে ফেলা)
    await productsCollection.deleteMany({});
    console.log("Old products cleared.");

    // ৩. নতুন প্রোডাক্ট ইনসার্ট করা
    const formattedProducts = productsData.map((p) => ({
      ...p,
      stock: p.variants.reduce((acc, curr) => acc + curr.stock, 0),
      rating: 0,
      ratingCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    const result = await productsCollection.insertMany(formattedProducts);
    console.log(`${result.insertedCount} products seeded successfully!`);

    console.log("Database seeding complete.");
  } catch (err) {
    console.error("Error seeding database:", err);
  } finally {
    await client.close();
    process.exit(0);
  }
}

seedDatabase();