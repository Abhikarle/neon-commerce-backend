const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;
const SECRET_KEY = process.env.JWT_SECRET || 'super_secret_key_change_in_production';

app.use(cors());
app.use(express.json());

const db = new sqlite3.Database('./ecommerce.db', (err) => {
    if (err) {
        console.error('Error opening database', err.message);
    } else {
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            price REAL,
            description TEXT,
            image_url TEXT
        )`, (err) => {
            if (!err) {
                // Initialize with some dummy products if empty
                db.get("SELECT COUNT(*) as count FROM products", (err, row) => {
                    if (row && row.count === 0) {
                        const stmt = db.prepare("INSERT INTO products (name, price, description, image_url) VALUES (?, ?, ?, ?)");
                        const dummyProducts = [
                            ["Premium Wireless Headphones", 199.99, "High-quality noise-canceling wireless headphones.", "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=500&q=80"],
                            ["Mechanical Keyboard", 149.99, "RGB mechanical keyboard with cherry MX switches.", "https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=500&q=80"],
                            ["Smartwatch Series 5", 299.99, "Latest generation smartwatch with health tracking.", "https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=500&q=80"],
                            ["4K Action Camera", 249.99, "Waterproof 4K action camera for extreme sports.", "https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=500&q=80"]
                        ];
                        dummyProducts.forEach(product => stmt.run(product));
                        stmt.finalize();
                    }
                });
            }
        });
    }
});

// Auth Middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ error: 'Access denied' });

    jwt.verify(token, SECRET_KEY, (err, user) => {
        if (err) return res.status(403).json({ error: 'Invalid token' });
        req.user = user;
        next();
    });
};

// Routes
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Missing username or password' });

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        db.run("INSERT INTO users (username, password) VALUES (?, ?)", [username, hashedPassword], function (err) {
            if (err) {
                return res.status(400).json({ error: 'Username already exists' });
            }
            res.status(201).json({ message: 'User registered successfully', userId: this.lastID });
        });
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    db.get("SELECT * FROM users WHERE username = ?", [username], async (err, user) => {
        if (err) return res.status(500).json({ error: 'Server error' });
        if (!user) return res.status(400).json({ error: 'User not found' });

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) return res.status(400).json({ error: 'Invalid password' });

        const token = jwt.sign({ id: user.id, username: user.username }, SECRET_KEY, { expiresIn: '2h' });
        res.json({ token, username: user.username });
    });
});

app.get('/api/products', (req, res) => {
    db.all("SELECT * FROM products", [], (err, rows) => {
        if (err) return res.status(500).json({ error: 'Server error' });
        res.json(rows);
    });
});

app.get('/api/products/:id', (req, res) => {
    db.get("SELECT * FROM products WHERE id = ?", [req.params.id], (err, row) => {
        if (err) return res.status(500).json({ error: 'Server error' });
        if (!row) return res.status(404).json({ error: 'Product not found' });
        res.json(row);
    });
});

app.post('/api/chat', (req, res) => {
    const { message } = req.body;
    if (!message) return res.status(400).json({ error: 'Message is required' });

    const lowerMsg = message.toLowerCase();
    
    db.all("SELECT * FROM products", [], (err, products) => {
        if (err) return res.status(500).json({ error: 'Server error' });

        let response = "";
        
        if (lowerMsg.includes("product") || lowerMsg.includes("buy") || lowerMsg.includes("item") || lowerMsg.includes("recommend")) {
            response = "We have some amazing tech products like " + products.map(p => p.name).slice(0, 3).join(", ") + " and more! Which one would you like to know more about?";
        } else if (lowerMsg.includes("price") || lowerMsg.includes("cost")) {
            const found = products.find(p => lowerMsg.includes(p.name.toLowerCase()));
            if (found) {
                response = `The ${found.name} is priced at $${found.price}. It's a great deal!`;
            } else {
                response = "Could you specify which product's price you are looking for? Our prices range from $149 to $299.";
            }
        } else if (lowerMsg.includes("hello") || lowerMsg.includes("hi") || lowerMsg.includes("hey")) {
            response = "Hello! I'm your NeonCommerce AI assistant. How can I help you future-proof your tech today?";
        } else if (lowerMsg.includes("shipping") || lowerMsg.includes("delivery")) {
            response = "We offer free worldwide shipping on all orders! Your tech package usually arrives within 3-5 business days.";
        } else if (lowerMsg.includes("auth") || lowerMsg.includes("login") || lowerMsg.includes("account")) {
            response = "You can create an account by clicking the Register button to save your cart and access exclusive deals!";
        } else {
            response = "I'm here to help! You can ask me about our headphones, keyboards, smartwatches, or anything else in our store.";
        }

        setTimeout(() => {
            res.json({ response });
        }, 600);
    });
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
