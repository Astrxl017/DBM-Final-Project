const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
dotenv.config();

let instance = null;

const pool = mysql.createPool({
    host: process.env.HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.PASSWORD || '',
    database: process.env.DATABASE || 'flooring_db',
    port: process.env.DB_PORT || 3306,
    waitForConnections: true,
    connectionLimit: 10
});

class DbService {
    static getDbServiceInstance() {
        return instance ? instance : (instance = new DbService());
    }

    // =====================================================================
    // Dylan: AUTH, CATALOG, PROJECT REQUESTS, QUERIES #1, #2, #4, #6, #7
    // =====================================================================

    // 1. Client Registration & Sign-In
    async registerClient(data) {
        const sql = `
            INSERT INTO clients
                (first_name, last_name, address, phone, email, password_hash, card_last4, card_expiration)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;

        // Extract last 4 digits if full card number was sent
        const rawCard = String(data.card_last4 ?? data.credit_card_number ?? '').trim();
        const cardLast4 = rawCard.slice(-4);

        const [result] = await pool.execute(sql, [
            data.first_name ?? null,
            data.last_name ?? null,
            data.address ?? null,
            data.phone ?? null,
            data.email ?? null,
            data.password_hash ?? data.password ?? null,
            cardLast4 || null,
            data.card_expiration ?? data.credit_card_expiry ?? null
        ]);
        return { client_id: result.insertId };
    }

    async signInClient(email, password) {
        const [rows] = await pool.execute(
            `SELECT client_id, first_name, last_name, email, address, phone
             FROM clients
             WHERE email = ? AND password_hash = ?`,
            [email ?? null, password ?? null]
        );
        return rows[0] || null;
    }

    // 2. Flooring Product Catalog (Anna)
    async getAllProducts() {
        const [rows] = await pool.execute(
            `SELECT * FROM FlooringProducts ORDER BY category, product_name`
        );
        return rows;
    }

    async addProduct(p) {
        const sql = `
            INSERT INTO FlooringProducts
                (product_name, category, brand, material_style, color, unit_price, pricing_unit, dimensions, sqft_per_box, description)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        const [result] = await pool.execute(sql, [
            p.product_name,
            p.category,
            p.brand,
            p.material_style || null,
            p.color || null,
            p.unit_price,
            p.pricing_unit || 'sq. ft.',
            p.dimensions || null,
            p.sqft_per_box || null,
            p.description || null
        ]);
        return { product_id: result.insertId };
    }

    async updateProduct(id, p) {
        const sql = `
            UPDATE FlooringProducts
            SET product_name = ?, category = ?, brand = ?, material_style = ?, color = ?,
                unit_price = ?, pricing_unit = ?, dimensions = ?, sqft_per_box = ?, description = ?
            WHERE product_id = ?
        `;
        const [result] = await pool.execute(sql, [
            p.product_name,
            p.category,
            p.brand,
            p.material_style || null,
            p.color || null,
            p.unit_price,
            p.pricing_unit || 'sq. ft.',
            p.dimensions || null,
            p.sqft_per_box || null,
            p.description || null,
            id
        ]);
        return result.affectedRows === 1;
    }

    async deleteProduct(id) {
        const [result] = await pool.execute(
            `DELETE FROM FlooringProducts WHERE product_id = ?`,
            [id]
        );
        return result.affectedRows === 1;
    }

    // 3. Multi-Room Flooring Project Request (up to 5 photos)
    async createProjectRequest(body, files) {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const rooms = JSON.parse(body.rooms || '[]');
            if (!rooms.length) {
                throw new Error('At least one room/area is required.');
            }

            let totalSqft = 0;
            const processedRooms = rooms.map(r => {
                const len = r.length_ft ? parseFloat(r.length_ft) : null;
                const wid = r.width_ft ? parseFloat(r.width_ft) : null;
                const sqft = r.square_footage
                    ? parseFloat(r.square_footage)
                    : (len && wid ? len * wid : 0);

                if (!sqft || sqft <= 0) {
                    throw new Error(`Invalid dimensions/square footage for room "${r.room_name}".`);
                }
                totalSqft += sqft;
                return { ...r, length_ft: len, width_ft: wid, computed_sqft: sqft };
            });

            const [reqRes] = await conn.execute(
                `INSERT INTO ProjectRequests
                    (client_id, service_address, preferred_start_date, preferred_end_date, proposed_budget, total_requested_sqft, notes)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    body.client_id,
                    body.service_address,
                    body.preferred_start_date,
                    body.preferred_end_date || null,
                    body.proposed_budget || null,
                    totalSqft,
                    body.notes || null
                ]
            );
            const requestId = reqRes.insertId;

            for (const r of processedRooms) {
                await conn.execute(
                    `INSERT INTO RequestRooms
                        (request_id, room_name, length_ft, width_ft, square_footage, product_id, current_flooring_type, removal_required, installation_preference)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        requestId,
                        r.room_name,
                        r.length_ft,
                        r.width_ft,
                        r.computed_sqft,
                        r.product_id,
                        r.current_flooring_type || null,
                        r.removal_required ? 1 : 0,
                        r.installation_preference || 'straight installation'
                    ]
                );
            }

            if (files && files.length > 0) {
                for (const file of files) {
                    await conn.execute(
                        `INSERT INTO RequestPhotos (request_id, photo_url) VALUES (?, ?)`,
                        [requestId, `/uploads/${file.filename}`]
                    );
                }
            }

            await conn.commit();
            return { request_id: requestId, total_requested_sqft: totalSqft };
        } catch (err) {
            await conn.rollback();
            throw err;
        } finally {
            conn.release();
        }
    }

    async getAllRequests() {
        const [rows] = await pool.execute(`
            SELECT pr.request_id,
                   CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                   pr.service_address,
                   pr.preferred_start_date,
                   pr.proposed_budget,
                   pr.total_requested_sqft,
                   pr.status,
                   pr.notes,
                   COUNT(DISTINCT rr.room_id) AS room_count,
                   GROUP_CONCAT(DISTINCT rp.photo_url SEPARATOR ', ') AS photos
            FROM ProjectRequests pr
            JOIN Clients c ON pr.client_id = c.client_id
            LEFT JOIN RequestRooms rr ON pr.request_id = rr.request_id
            LEFT JOIN RequestPhotos rp ON pr.request_id = rp.request_id
            GROUP BY pr.request_id
            ORDER BY pr.created_at DESC
        `);
        return rows;
    }

    // 4. Dylan's A Dashboard Queries (#1, #2, #4, #6, #7)

    // Query #1: Best Customers
    async q1BestCustomers() {
        const [rows] = await pool.execute(`
            SELECT c.client_id,
                   CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                   COUNT(DISTINCT o.order_id) AS completed_projects,
                   COALESCE(SUM(p.amount_paid), 0) AS total_paid
            FROM Clients c
            JOIN Orders o ON c.client_id = o.client_id
            JOIN Bills b ON o.order_id = b.order_id
            JOIN Payments p ON b.bill_id = p.bill_id
            WHERE o.status = 'completed' AND b.status = 'paid'
            GROUP BY c.client_id, c.first_name, c.last_name
            ORDER BY total_paid DESC
        `);
        return rows;
    }

    // Query #2: Window Shoppers (3+ requests, never accepted a quote)
    async q2WindowShoppers() {
        const [rows] = await pool.execute(`
            SELECT c.client_id,
                   CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                   c.email,
                   COUNT(pr.request_id) AS total_requests
            FROM Clients c
            JOIN ProjectRequests pr ON c.client_id = pr.client_id
            WHERE c.client_id NOT IN (
                SELECT DISTINCT client_id
                FROM ProjectRequests
                WHERE status = 'accepted'
            )
            GROUP BY c.client_id, c.first_name, c.last_name, c.email
            HAVING COUNT(pr.request_id) >= 3
        `);
        return rows;
    }

    // Query #4: Registered but Inactive Clients
    async q4InactiveClients() {
        const [rows] = await pool.execute(`
            SELECT c.client_id,
                   CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                   c.email,
                   c.registered_at
            FROM Clients c
            LEFT JOIN ProjectRequests pr ON c.client_id = pr.client_id
            WHERE pr.request_id IS NULL
        `);
        return rows;
    }

    // Query #6: Most Popular Flooring Materials (includes never-installed products)
    async q6PopularMaterials() {
        const [rows] = await pool.execute(`
            SELECT fp.product_id,
                   fp.product_name,
                   fp.category,
                   fp.brand,
                   COALESCE(SUM(CASE WHEN o.status = 'completed' THEN om.actual_quantity_used ELSE 0 END), 0) AS total_installed_sqft
            FROM FlooringProducts fp
            LEFT JOIN OrderMaterials om ON fp.product_id = om.product_id
            LEFT JOIN Orders o ON om.order_id = o.order_id
            GROUP BY fp.product_id, fp.product_name, fp.category, fp.brand
            ORDER BY total_installed_sqft DESC
        `);
        return rows;
    }

    // Query #7: Material Cost Analysis (actual >= 110% of estimated)
    async q7MaterialCostAnalysis() {
        const [rows] = await pool.execute(`
            SELECT CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                   fp.product_name,
                   om.estimated_quantity,
                   om.actual_quantity_used,
                   ROUND(((om.actual_quantity_used - om.estimated_quantity) / om.estimated_quantity) * 100, 2) AS pct_difference,
                   ROUND((om.actual_quantity_used - om.estimated_quantity) * om.unit_price, 2) AS additional_material_cost
            FROM Orders o
            JOIN Clients c ON o.client_id = c.client_id
            JOIN OrderMaterials om ON o.order_id = om.order_id
            JOIN FlooringProducts fp ON om.product_id = fp.product_id
            WHERE o.status = 'completed'
              AND om.actual_quantity_used >= om.estimated_quantity * 1.10
        `);
        return rows;
    }

    // =====================================================================
    // Mahim: QUOTES, ORDERS, BILLING, QUERIES #3, #5, #8, #9, #10
    // =====================================================================

}

module.exports = DbService;