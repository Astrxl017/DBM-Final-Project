const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
dotenv.config();

const dbService = require('./dbService');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Ensure uploads directory exists
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}
app.use('/uploads', express.static(uploadDir));

// Multer config for up to 5 project photos
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/\s+/g, '_')}`)
});
const upload = multer({ storage, limits: { files: 5 } });

// =====================================================================
// Dylan routes: Auth, Catalog, Project Requests, Queries #1,2,4,6,7
// =====================================================================

// 1. Client Registration & Sign-In
app.post('/register', async (req, res) => {
    try {
        const db = dbService.getDbServiceInstance();
        const data = await db.registerClient(req.body);
        res.status(201).json({ success: true, data });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

app.post('/signin', async (req, res) => {
    try {
        const db = dbService.getDbServiceInstance();
        const user = await db.signInClient(req.body.email, req.body.password);
        if (!user) {
            return res.status(401).json({ success: false, message: 'Invalid email or password.' });
        }
        res.json({ success: true, user });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// 2. Flooring Product Catalog CRUD
app.get('/products', async (req, res) => {
    try {
        const db = dbService.getDbServiceInstance();
        const data = await db.getAllProducts();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.post('/products', async (req, res) => {
    try {
        const db = dbService.getDbServiceInstance();
        const data = await db.addProduct(req.body);
        res.status(201).json({ success: true, data });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

app.put('/products/:id', async (req, res) => {
    try {
        const db = dbService.getDbServiceInstance();
        const updated = await db.updateProduct(req.params.id, req.body);
        res.json({ success: updated });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

app.delete('/products/:id', async (req, res) => {
    try {
        const db = dbService.getDbServiceInstance();
        const deleted = await db.deleteProduct(req.params.id);
        res.json({ success: deleted });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

// 3. Multi-Room Flooring Project Requests
app.post('/requests', upload.array('photos', 5), async (req, res) => {
    try {
        const db = dbService.getDbServiceInstance();
        const data = await db.createProjectRequest(req.body, req.files);
        res.status(201).json({ success: true, data });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

app.get('/requests', async (req, res) => {
    try {
        const db = dbService.getDbServiceInstance();
        const data = await db.getAllRequests();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// 4. Dylan Dashboard Queries (#1, #2, #4, #6, #7)
app.get('/dashboard/q1', async (req, res) => {
    try {
        const data = await dbService.getDbServiceInstance().q1BestCustomers();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.get('/dashboard/q2', async (req, res) => {
    try {
        const data = await dbService.getDbServiceInstance().q2WindowShoppers();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.get('/dashboard/q4', async (req, res) => {
    try {
        const data = await dbService.getDbServiceInstance().q4InactiveClients();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.get('/dashboard/q6', async (req, res) => {
    try {
        const data = await dbService.getDbServiceInstance().q6PopularMaterials();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.get('/dashboard/q7', async (req, res) => {
    try {
        const data = await dbService.getDbServiceInstance().q7MaterialCostAnalysis();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// =====================================================================
// Mhahim: Quotes, Orders, Billing, Queries #3, #5, #8, #9, #10
// =====================================================================




const PORT = process.env.PORT || 5050;
app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
});