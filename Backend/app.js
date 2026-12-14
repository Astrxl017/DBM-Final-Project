const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
dotenv.config();

const dbService = require('./dbService');
const db = dbService.getDbServiceInstance();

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

    destination: (req, file, cb) => {
        fs.mkdirSync(uploadDir, { recursive: true });
        cb(null, uploadDir);
    },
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



// ============================================================
// ISSUE #7: ITEMIZED QUOTE BUILDER API ROUTES
// ============================================================

// Retrieve complete details for one project request.
app.get('/requests/:id', async (req, res) => {
    try {
        const db = dbService.getDbServiceInstance();
        const data = await db.getRequestDetails(req.params.id);
        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Project request not found.'
            });
        }
        res.json({
            success: true,
            data
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

// Create and save an itemized flooring quote.
app.post('/quotes', async (req, res) => {
    try {
        const db = dbService.getDbServiceInstance();

        const data = await db.createQuote(req.body);

        res.status(201).json({
            success: true,
            data
        });

    } catch (err) {
        res.status(400).json({
            success: false,
            error: err.message
        });
    }
});





// Get every quote version for a request.
app.get('/requests/:id/quote-history', async (req, res) => {
    try {
        const data = await db.getQuoteHistory(req.params.id);
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get the negotiation conversation for a request.
app.get('/requests/:id/negotiation', async (req, res) => {
    try {
        const data = await db.getNegotiationMessages(req.params.id);
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Add a client message/counteroffer or contractor response.
app.post('/negotiation/messages', async (req, res) => {
    try {
        const result = await db.addNegotiationMessage(req.body);
        res.json({ success: true, data: result });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

// Client accepts or rejects the current quote.
app.post('/quotes/decision', async (req, res) => {
    try {
        const result = await db.decideQuote(req.body);
        res.json({ success: true, data: result });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

// Cancel a project request.
app.post('/requests/:id/cancel', async (req, res) => {
    try {
        const result = await db.cancelNegotiation(req.params.id);
        res.json({ success: true, data: result });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});







// =====================================================================
// ISSUE #9: FLOORING ORDERS & INSTALLATION TRACKING
// =====================================================================

// Retrieve all flooring orders.
app.get('/orders', async (req, res) => {
    try {
        const data = await db.getAllOrders();

        res.json({
            success: true,
            data
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

// Retrieve one order, including its rooms and materials.
app.get('/orders/:id', async (req, res) => {
    try {
        const data = await db.getOrderDetails(req.params.id);

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Order not found.'
            });
        }

        res.json({
            success: true,
            data
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

// Update installation progress, actual material usage, and completion.
app.put('/orders/:id/installation', async (req, res) => {
    try {
        const data = await db.updateOrderInstallation(
            req.params.id,
            req.body
        );

        res.json({
            success: true,
            data
        });
    } catch (err) {
        res.status(400).json({
            success: false,
            error: err.message
        });
    }
});



// =====================================================================
// ISSUE #10: BILLING & PAYMENT ROUTES
// =====================================================================


// Generate a bill for a completed order.
app.post('/orders/:id/bills', async (req, res) => {
    try {
        const data = await db.createBill(
            req.params.id,
            req.body
        );

        res.status(201).json({
            success: true,
            data
        });

    } catch (err) {
        res.status(400).json({
            success: false,
            error: err.message
        });
    }
});


// Retrieve the current bills for Anna's billing interface.
app.get('/bills', async (req, res) => {
    try {
        const data = await db.getAllBills();

        res.json({
            success: true,
            data
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});


// Retrieve an individual bill and its history-related records.
app.get('/bills/:id', async (req, res) => {
    try {
        const data = await db.getBillDetails(req.params.id);

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Bill not found.'
            });
        }

        res.json({
            success: true,
            data
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});


// Retrieve every bill version for an order.
app.get('/orders/:id/bill-history', async (req, res) => {
    try {
        const data = await db.getBillHistory(req.params.id);

        res.json({
            success: true,
            data
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});


// Retrieve bills belonging to a particular client.
app.get('/clients/:clientId/bills', async (req, res) => {
    try {
        const data = await db.getClientBills(req.params.clientId);

        res.json({
            success: true,
            data
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});


// Create a revised bill version.
app.post('/bills/:id/revise', async (req, res) => {
    try {
        const data = await db.reviseBill(
            req.params.id,
            req.body
        );

        res.status(201).json({
            success: true,
            data
        });

    } catch (err) {
        res.status(400).json({
            success: false,
            error: err.message
        });
    }
});


// Client submits a bill dispute.
app.post('/bills/disputes', async (req, res) => {
    try {
        const data = await db.createBillDispute(req.body);

        res.status(201).json({
            success: true,
            data
        });

    } catch (err) {
        res.status(400).json({
            success: false,
            error: err.message
        });
    }
});


// Anna views submitted bill disputes.
app.get('/bill-disputes', async (req, res) => {
    try {
        const data = await db.getBillDisputes();

        res.json({
            success: true,
            data
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});


// Anna responds to a bill dispute.
app.post('/bill-disputes/:id/respond', async (req, res) => {
    try {
        const data = await db.respondToBillDispute(
            req.params.id,
            req.body.response
        );

        res.json({
            success: true,
            data
        });

    } catch (err) {
        res.status(400).json({
            success: false,
            error: err.message
        });
    }
});


// Client records payment for a bill.
app.post('/bills/:id/pay', async (req, res) => {
    try {
        const data = await db.recordBillPayment({
            bill_id: req.params.id,
            client_id: req.body.client_id
        });

        res.json({
            success: true,
            data
        });

    } catch (err) {
        res.status(400).json({
            success: false,
            error: err.message
        });
    }
});


// =====================================================================
// ISSUE #11: ANNA DASHBOARD QUERIES (#3, #5, #8, #9, #10)
// =====================================================================

// Query #3 requires the selected month and year.
app.get('/dashboard/q3', async (req, res) => {
    const month = Number(req.query.month);
    const year = Number(req.query.year);

    if (
        !Number.isInteger(month) ||
        month < 1 ||
        month > 12 ||
        !Number.isInteger(year) ||
        year < 1900 ||
        year > 9999
    ) {
        return res.status(400).json({
            success: false,
            error: 'Please provide a valid month and year.'
        });
    }

    try {
        const data = await db.q3MonthlyFlooringSales(month, year);
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Query #5: Largest completed flooring project(s).
app.get('/dashboard/q5', async (req, res) => {
    try {
        const data = await db.q5LargestFlooringProject();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Query #8: Unpaid bills outstanding more than 7 days.
app.get('/dashboard/q8', async (req, res) => {
    try {
        const data = await db.q8OverdueBills();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Query #9: Clients with repeated overdue bills and no qualifying timely payment.
app.get('/dashboard/q9', async (req, res) => {
    try {
        const data = await db.q9ProblemCustomers();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Query #10: Clients who paid every current bill within 24 hours.
app.get('/dashboard/q10', async (req, res) => {
    try {
        const data = await db.q10ExcellentCustomers();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});




app.use((err, req, res, next) => {
    console.error('Server error:', err);
    res.status(err.status || 500).json({ success: false, error: err.message });
});




const PORT = process.env.PORT || 5050;
app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
});