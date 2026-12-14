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
                (first_name, last_name, address, phone, email, password_hash, credit_card_number, credit_card_expiration, credit_card_cvv)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;


        const [result] = await pool.execute(sql, [
            data.first_name ?? null,
            data.last_name ?? null,
            data.address ?? null,
            data.phone ?? null,
            data.email ?? null,
            data.password_hash ?? data.password ?? null,
            data.credit_card_number ?? null,
            data.credit_card_expiration ?? data.credit_card_expiry ?? null,
            data.credit_card_cvv ?? null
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


    // ============================================================
    // ITEMIZED QUOTE BUILDER & WASTE FACTOR CALCULATION
    // ============================================================


    async getRequestDetails(requestId) {
        const id = Number(requestId);

        if (!Number.isInteger(id) || id <= 0) {
            return null;
        }

        const [requestRows] = await pool.execute(`
            SELECT
                pr.*,
                CONCAT(c.first_name, ' ', c.last_name) AS client_name,
                c.email AS client_email,
                c.phone AS client_phone
            FROM ProjectRequests pr
            JOIN Clients c ON pr.client_id = c.client_id
            WHERE pr.request_id = ?
        `, [id]);

        if (requestRows.length === 0) {
            return null;
        }

        const [rooms] = await pool.execute(`
            SELECT
                rr.*,
                fp.product_name,
                fp.category,
                fp.brand,
                fp.unit_price,
                fp.pricing_unit,
                fp.dimensions,
                fp.sqft_per_box
            FROM RequestRooms rr
            JOIN FlooringProducts fp
                ON rr.product_id = fp.product_id
            WHERE rr.request_id = ?
            ORDER BY rr.room_id
        `, [id]);

        const [photos] = await pool.execute(`
            SELECT photo_id, photo_url, uploaded_at
            FROM RequestPhotos
            WHERE request_id = ?
            ORDER BY photo_id
        `, [id]);

        return {
            request: requestRows[0],
            rooms,
            photos
        };
    }


    async createQuote(data) {
        const requestId = Number(data.request_id);
        const wastePercentage = Number(data.waste_percentage);
        const installDate = String(data.proposed_install_date || '').trim();
        const note = String(data.note || '').trim();
        const lineItems = data.line_items;

        if (!Number.isInteger(requestId) || requestId <= 0) {
            throw new Error('A valid project request is required.');
        }

        if (
            !Number.isFinite(wastePercentage) ||
            wastePercentage < 0 ||
            wastePercentage > 100
        ) {
            throw new Error('Waste percentage must be between 0 and 100.');
        }

        if (!/^\d{4}-\d{2}-\d{2}$/.test(installDate)) {
            throw new Error('A valid proposed installation date is required.');
        }

        const parsedDate = new Date(`${installDate}T00:00:00Z`);

        if (
            Number.isNaN(parsedDate.getTime()) ||
            parsedDate.toISOString().slice(0, 10) !== installDate
        ) {
            throw new Error('The installation date is invalid.');
        }

        if (!Array.isArray(lineItems) || lineItems.length === 0) {
            throw new Error('At least one quote line item is required.');
        }

        if (lineItems.length > 100) {
            throw new Error('A quote cannot contain more than 100 line items.');
        }

        const allowedTypes = [
            'material',
            'removal',
            'labor',
            'underlayment',
            'trim',
            'stairs',
            'delivery',
            'other'
        ];

        const roundToTwo = value =>
            Math.round((value + Number.EPSILON) * 100) / 100;

        const conn = await pool.getConnection();

        try {
            await conn.beginTransaction();

            const [requestRows] = await conn.execute(`
                SELECT request_id, status
                FROM ProjectRequests
                WHERE request_id = ?
                FOR UPDATE
            `, [requestId]);

            if (requestRows.length === 0) {
                throw new Error('Project request was not found.');
            }

            if (!['pending', 'quoted'].includes(requestRows[0].status)) {
                throw new Error(
                    'A quote cannot be created for this request in its current status.'
                );
            }

            const processedItems = [];

            let materialCost = 0;
            let laborCost = 0;
            let otherChargesDiscounts = 0;

            for (const item of lineItems) {
                const itemType = String(item.item_type || '').trim();
                const description = String(item.description || '').trim();

                let quantity = Number(item.quantity);
                const unitCost = Number(item.unit_cost);

                const roomId =
                    item.room_id === null ||
                    item.room_id === undefined ||
                    item.room_id === ''
                        ? null
                        : Number(item.room_id);

                const productId =
                    item.product_id === null ||
                    item.product_id === undefined ||
                    item.product_id === ''
                        ? null
                        : Number(item.product_id);

                if (!allowedTypes.includes(itemType)) {
                    throw new Error(`Invalid item type: ${itemType}`);
                }

                if (!description || description.length > 255) {
                    throw new Error(
                        'Every quote item needs a description of 1-255 characters.'
                    );
                }

                if (!Number.isFinite(quantity) || quantity <= 0) {
                    throw new Error(`Invalid quantity for ${description}.`);
                }

                if (!Number.isFinite(unitCost)) {
                    throw new Error(`Invalid unit cost for ${description}.`);
                }

                if (unitCost < 0 && itemType !== 'other') {
                    throw new Error(
                        'Negative unit costs are only allowed for discounts or credits.'
                    );
                }

                if (
                    roomId !== null &&
                    (!Number.isInteger(roomId) || roomId <= 0)
                ) {
                    throw new Error('Invalid room selection.');
                }

                if (
                    productId !== null &&
                    (!Number.isInteger(productId) || productId <= 0)
                ) {
                    throw new Error('Invalid product selection.');
                }

                if (itemType === 'material') {
                    if (roomId === null || productId === null) {
                        throw new Error(
                            'Material items require a room and flooring product.'
                        );
                    }

                    const [basisRows] = await conn.execute(`
                        SELECT
                            rr.square_footage,
                            fp.pricing_unit,
                            fp.sqft_per_box
                        FROM RequestRooms rr
                        JOIN FlooringProducts fp
                            ON fp.product_id = ?
                        WHERE rr.room_id = ?
                          AND rr.request_id = ?
                    `, [productId, roomId, requestId]);

                    if (basisRows.length === 0) {
                        throw new Error(
                            'Selected room or flooring product is invalid.'
                        );
                    }

                    const roomArea = Number(basisRows[0].square_footage);
                    const pricingUnit = basisRows[0].pricing_unit;
                    const sqftPerBox = Number(basisRows[0].sqft_per_box);

                    const requiredArea =
                        roomArea * (1 + wastePercentage / 100);

                    if (pricingUnit === 'sq. ft.') {
                        quantity = roundToTwo(requiredArea);
                    } else if (pricingUnit === 'box') {
                        if (
                            !Number.isFinite(sqftPerBox) ||
                            sqftPerBox <= 0
                        ) {
                            throw new Error(
                                'The selected product needs valid box coverage.'
                            );
                        }

                        quantity = Math.ceil(requiredArea / sqftPerBox);
                    }

                } else if (roomId !== null) {
                    const [roomRows] = await conn.execute(`
                        SELECT room_id
                        FROM RequestRooms
                        WHERE room_id = ?
                          AND request_id = ?
                    `, [roomId, requestId]);

                    if (roomRows.length === 0) {
                        throw new Error(
                            'Selected room does not belong to this request.'
                        );
                    }
                }

                const subtotal = roundToTwo(quantity * unitCost);

                const processedItem = {
                    room_id: roomId,
                    product_id: productId,
                    item_type: itemType,
                    description,
                    quantity,
                    unit_cost: unitCost,
                    subtotal
                };

                processedItems.push(processedItem);

                if (itemType === 'material') {
                    materialCost += subtotal;
                } else if (itemType === 'labor') {
                    laborCost += subtotal;
                } else {
                    otherChargesDiscounts += subtotal;
                }
            }

            materialCost = roundToTwo(materialCost);
            laborCost = roundToTwo(laborCost);
            otherChargesDiscounts = roundToTwo(otherChargesDiscounts);

            const totalQuotedPrice = roundToTwo(
                materialCost + laborCost + otherChargesDiscounts
            );

            if (totalQuotedPrice < 0) {
                throw new Error('The total quote cannot be negative.');
            }

            const [versionRows] = await conn.execute(`
                SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version
                FROM Quotes
                WHERE request_id = ?
            `, [requestId]);

            const versionNumber = versionRows[0].next_version;


            await conn.execute(
                `UPDATE Quotes
                SET status = 'superseded'
                WHERE request_id = ? AND status IN ('sent', 'countered')`,
                [requestId]
            );
            const [quoteResult] = await conn.execute(`
                INSERT INTO Quotes (
                    request_id,
                    version_number,
                    waste_percentage,
                    estimated_material_cost,
                    estimated_labor_cost,
                    other_charges_discounts,
                    total_quoted_price,
                    proposed_install_date,
                    note,
                    status
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent')
            `, [
                requestId,
                versionNumber,
                wastePercentage,
                materialCost,
                laborCost,
                otherChargesDiscounts,
                totalQuotedPrice,
                installDate,
                note || null
            ]);

            const quoteId = quoteResult.insertId;


            for (const item of processedItems) {
                await conn.execute(`
                    INSERT INTO QuoteItems (
                        quote_id,
                        room_id,
                        product_id,
                        item_type,
                        description,
                        quantity,
                        unit_cost,
                        subtotal
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    quoteId,
                    item.room_id,
                    item.product_id,
                    item.item_type,
                    item.description,
                    item.quantity,
                    item.unit_cost,
                    item.subtotal
                ]);
            }

            await conn.execute(`
                UPDATE ProjectRequests
                SET status = 'quoted'
                WHERE request_id = ?
            `, [requestId]);

            if (note) {
                await conn.execute(
                    `INSERT INTO NegotiationMessages
                        (request_id, quote_id, sender, message_text, proposed_price)
                    VALUES (?, ?, 'contractor', ?, ?)`,
                    [requestId, quoteId, note, totalQuotedPrice]
                );
            }
            

            await conn.commit();

            return {
                quote_id: quoteId,
                request_id: requestId,
                version_number: versionNumber,
                estimated_material_cost: materialCost,
                estimated_labor_cost: laborCost,
                other_charges_discounts: otherChargesDiscounts,
                total_quoted_price: totalQuotedPrice,
                waste_percentage: wastePercentage,
                line_items: processedItems.length
            };

        } catch (err) {
            await conn.rollback();
            throw err;
        } finally {
            conn.release();
        }
    }



// =====================================================================
// ISSUE #8: APPEND-ONLY QUOTE NEGOTIATION & HISTORY
// =====================================================================

// Create a new quote version.
// This method is used for both Anna's initial quote and revised quotes.

       
// Retrieve every quote version and its line items for a request.
async getQuoteHistory(requestId) {
    const [quotes] = await pool.execute(
        `SELECT *
         FROM Quotes
         WHERE request_id = ?
         ORDER BY version_number ASC`,
        [requestId]
    );

    for (const quote of quotes) {
        const [items] = await pool.execute(
            `SELECT qi.*, rr.room_name, fp.product_name
             FROM QuoteItems qi
             LEFT JOIN RequestRooms rr ON qi.room_id = rr.room_id
             LEFT JOIN FlooringProducts fp ON qi.product_id = fp.product_id
             WHERE qi.quote_id = ?
             ORDER BY qi.item_id`,
            [quote.quote_id]
        );

        quote.items = items;
    }

    return quotes;
}

// Retrieve all negotiation messages for a request.
async getNegotiationMessages(requestId) {
    const [rows] = await pool.execute(
        `SELECT nm.message_id, nm.request_id, nm.quote_id,
                nm.sender, nm.message_text, nm.proposed_price,
                nm.created_at,
                q.version_number
         FROM NegotiationMessages nm
         LEFT JOIN Quotes q ON nm.quote_id = q.quote_id
         WHERE nm.request_id = ?
         ORDER BY nm.created_at ASC, nm.message_id ASC`,
        [requestId]
    );

    return rows;
}

// Add a client counteroffer/question or Anna's response.
async addNegotiationMessage(data) {
    const requestId = Number(data.request_id);
    const quoteId = data.quote_id ? Number(data.quote_id) : null;
    const sender = data.sender;
    const messageText = String(data.message_text || '').trim();

    if (!requestId || !messageText) {
        throw new Error('Request ID and message text are required.');
    }

    if (!['client', 'contractor'].includes(sender)) {
        throw new Error('Sender must be client or contractor.');
    }

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [requests] = await conn.execute(
            `SELECT request_id, status
             FROM ProjectRequests
             WHERE request_id = ?
             FOR UPDATE`,
            [requestId]
        );

        if (!requests.length) {
            throw new Error('Project request not found.');
        }

        if (['accepted', 'rejected', 'canceled'].includes(requests[0].status)) {
            throw new Error('This negotiation is already closed.');
        }

        let currentQuote = null;

        if (quoteId) {
            const [quotes] = await conn.execute(
                `SELECT quote_id, status, total_quoted_price
                 FROM Quotes
                 WHERE quote_id = ? AND request_id = ?`,
                [quoteId, requestId]
            );

            if (!quotes.length) {
                throw new Error('The selected quote does not belong to this request.');
            }

            currentQuote = quotes[0];

            if (currentQuote.status !== 'sent') {
                throw new Error('Only the current sent quote can be negotiated.');
            }
        }

        const proposedPrice =
            data.proposed_price === '' || data.proposed_price == null
                ? null
                : Number(data.proposed_price);

        if (
            proposedPrice !== null &&
            (!Number.isFinite(proposedPrice) || proposedPrice < 0)
        ) {
            throw new Error('Proposed price must be a valid non-negative amount.');
        }

        const [result] = await conn.execute(
            `INSERT INTO NegotiationMessages
                (request_id, quote_id, sender, message_text, proposed_price)
             VALUES (?, ?, ?, ?, ?)`,
            [requestId, quoteId, sender, messageText, proposedPrice]
        );

        // A client response means the quote is now being countered.
        if (sender === 'client' && currentQuote) {
            await conn.execute(
                `UPDATE Quotes
                 SET status = 'countered'
                 WHERE quote_id = ?`,
                [quoteId]
            );
        }

        await conn.commit();

        return { message_id: result.insertId };
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}

// Accept or reject the current quote.
// Accept or reject the current quote.
async decideQuote(data) {
    const quoteId = Number(data.quote_id);
    const decisionInput = String(data.decision || '').toLowerCase();

    const decision = decisionInput === 'accept'
        ? 'accepted'
        : decisionInput === 'reject'
            ? 'rejected'
            : decisionInput;

    if (!quoteId || !['accepted', 'rejected'].includes(decision)) {
        throw new Error('A valid quote ID and decision are required.');
    }

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        // Retrieve and lock the quote and its associated request.
        const [quoteRows] = await conn.execute(`
            SELECT
                q.quote_id,
                q.request_id,
                q.version_number,
                q.total_quoted_price,
                q.proposed_install_date,
                q.status AS quote_status,
                pr.client_id,
                pr.service_address,
                pr.preferred_start_date
            FROM Quotes q
            JOIN ProjectRequests pr
                ON q.request_id = pr.request_id
            WHERE q.quote_id = ?
            FOR UPDATE
        `, [quoteId]);

        if (quoteRows.length === 0) {
            throw new Error('Quote not found.');
        }

        const quote = quoteRows[0];

        // Prevent accepting a second quote for an order that already exists.
        if (decision === 'accepted') {
            const [existingOrders] = await conn.execute(`
                SELECT order_id
                FROM Orders
                WHERE request_id = ?
            `, [quote.request_id]);

            if (existingOrders.length > 0) {
                if (quote.quote_status === 'accepted') {
                    await conn.commit();

                    return {
                        quote_id: quoteId,
                        order_id: existingOrders[0].order_id,
                        status: 'accepted',
                        message: 'This quote already has an associated order.'
                    };
                }

                throw new Error('An order already exists for this request.');
            }
        }

        // Only an active quote may be accepted or rejected.
        if (!['sent', 'countered'].includes(quote.quote_status)) {
            throw new Error('This quote is no longer available for a decision.');
        }

        // ============================================================
        // ACCEPT QUOTE
        // ============================================================

        if (decision === 'accepted') {

            // Determine the agreed installation date.
            const scheduledDate =
                quote.proposed_install_date ||
                quote.preferred_start_date;

            if (!scheduledDate) {
                throw new Error(
                    'An installation date must be assigned before the quote is accepted.'
                );
            }

            // Mark the selected quote as accepted and record
            // the exact date and time when it was accepted.
            await conn.execute(`
                UPDATE Quotes
                SET
                    status = 'accepted',
                    accepted_at = CURRENT_TIMESTAMP
                WHERE quote_id = ?
            `, [quoteId]);

            // Mark any other active versions as superseded.
            await conn.execute(`
                UPDATE Quotes
                SET status = 'superseded'
                WHERE request_id = ?
                  AND quote_id <> ?
                  AND status IN ('sent', 'countered')
            `, [quote.request_id, quoteId]);

            // Update the project request.
            await conn.execute(`
                UPDATE ProjectRequests
                SET status = 'accepted'
                WHERE request_id = ?
            `, [quote.request_id]);

            // Generate the flooring order automatically.
            const [orderResult] = await conn.execute(`
                INSERT INTO Orders (
                    request_id,
                    accepted_quote_id,
                    client_id,
                    service_address,
                    agreed_price,
                    scheduled_install_date,
                    status
                )
                VALUES (?, ?, ?, ?, ?, ?, 'scheduled')
            `, [
                quote.request_id,
                quote.quote_id,
                quote.client_id,
                quote.service_address,
                quote.total_quoted_price,
                scheduledDate
            ]);

            const orderId = orderResult.insertId;

            // Copy the accepted quote's material quantities into the order.
            // Aggregate by product so each order has one materials row
            // per product, even when the product is used in multiple rooms.
            const [materialResult] = await conn.execute(`
                INSERT INTO OrderMaterials (
                    order_id,
                    product_id,
                    estimated_quantity,
                    actual_quantity_used,
                    unit_price
                )
                SELECT
                    ?,
                    qi.product_id,
                    SUM(qi.quantity),
                    NULL,
                    ROUND(
                        SUM(qi.quantity * qi.unit_cost) /
                        NULLIF(SUM(qi.quantity), 0),
                        2
                    )
                FROM QuoteItems qi
                WHERE qi.quote_id = ?
                  AND qi.item_type = 'material'
                  AND qi.product_id IS NOT NULL
                GROUP BY qi.product_id
            `, [orderId, quoteId]);

            // Fallback: if the quote has no material line items,
            // preserve the products and expected quantities from the rooms.
            if (materialResult.affectedRows === 0) {
                await conn.execute(`
                    INSERT INTO OrderMaterials (
                        order_id,
                        product_id,
                        estimated_quantity,
                        actual_quantity_used,
                        unit_price
                    )
                    SELECT
                        ?,
                        rr.product_id,
                        SUM(
                            rr.square_footage *
                            (1 + COALESCE(q.waste_percentage, 0) / 100)
                        ),
                        NULL,
                        fp.unit_price
                    FROM RequestRooms rr
                    JOIN FlooringProducts fp
                        ON rr.product_id = fp.product_id
                    JOIN Quotes q
                        ON q.request_id = rr.request_id
                    WHERE rr.request_id = ?
                      AND q.quote_id = ?
                      AND rr.product_id IS NOT NULL
                    GROUP BY rr.product_id, fp.unit_price
                `, [orderId, quote.request_id, quoteId]);
            }

            // Preserve the client's acceptance in negotiation history.
            await conn.execute(`
                INSERT INTO NegotiationMessages (
                    request_id,
                    quote_id,
                    sender,
                    message_text,
                    proposed_price
                )
                VALUES (?, ?, 'client', ?, NULL)
            `, [
                quote.request_id,
                quoteId,
                `Client accepted quote version ${quote.version_number}. Order #${orderId} was generated.`
            ]);

            await conn.commit();

            return {
                quote_id: quoteId,
                request_id: quote.request_id,
                order_id: orderId,
                status: 'accepted',
                message: 'Quote accepted and flooring order generated.'
            };
        }

        // ============================================================
        // REJECT QUOTE
        // ============================================================

        await conn.execute(`
            UPDATE Quotes
            SET status = 'rejected'
            WHERE quote_id = ?
        `, [quoteId]);

        await conn.execute(`
            UPDATE Quotes
            SET status = 'superseded'
            WHERE request_id = ?
              AND quote_id <> ?
              AND status IN ('sent', 'countered')
        `, [quote.request_id, quoteId]);

        await conn.execute(`
            UPDATE ProjectRequests
            SET status = 'rejected'
            WHERE request_id = ?
        `, [quote.request_id]);

        await conn.execute(`
            INSERT INTO NegotiationMessages (
                request_id,
                quote_id,
                sender,
                message_text,
                proposed_price
            )
            VALUES (?, ?, 'client', ?, NULL)
        `, [
            quote.request_id,
            quoteId,
            `Client rejected quote version ${quote.version_number}.`
        ]);

        await conn.commit();

        return {
            quote_id: quoteId,
            request_id: quote.request_id,
            status: 'rejected',
            message: 'Quote rejected.'
        };

    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}

// Cancel a project request and retain the existing quote/message history.
async cancelNegotiation(requestId) {
    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [requests] = await conn.execute(
            `SELECT status FROM ProjectRequests
             WHERE request_id = ? FOR UPDATE`,
            [requestId]
        );

        if (!requests.length) {
            throw new Error('Project request not found.');
        }

        if (['accepted', 'rejected', 'canceled'].includes(requests[0].status)) {
            throw new Error('This project request has already been finalized.');
        }

        await conn.execute(
            `UPDATE Quotes
             SET status = 'rejected'
             WHERE request_id = ? AND status = 'sent'`,
            [requestId]
        );

        await conn.execute(
            `UPDATE ProjectRequests
             SET status = 'canceled'
             WHERE request_id = ?`,
            [requestId]
        );

        await conn.execute(
            `INSERT INTO NegotiationMessages
                (request_id, sender, message_text)
             VALUES (?, 'contractor', 'Project request canceled.')`,
            [requestId]
        );

        await conn.commit();
        return { request_id: Number(requestId), status: 'canceled' };
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}


async getAllOrders() {
    const [rows] = await pool.execute(`
        SELECT
            o.order_id,
            o.request_id,
            o.accepted_quote_id,
            o.client_id,
            CONCAT(c.first_name, ' ', c.last_name) AS client_name,
            c.email,
            o.service_address,
            o.agreed_price,
            o.scheduled_install_date,
            o.actual_install_date,
            o.completion_date,
            o.status,
            o.completion_notes,
            COALESCE(r.room_count, 0) AS room_count,
            COALESCE(r.total_sqft, 0) AS total_requested_sqft
        FROM Orders o
        JOIN Clients c
            ON o.client_id = c.client_id
        LEFT JOIN (
            SELECT
                request_id,
                COUNT(*) AS room_count,
                SUM(square_footage) AS total_sqft
            FROM RequestRooms
            GROUP BY request_id
        ) r ON o.request_id = r.request_id
        ORDER BY o.order_id DESC
    `);

    return rows;
}



async getOrderDetails(orderId) {
    const [orderRows] = await pool.execute(`
        SELECT
            o.*,
            CONCAT(c.first_name, ' ', c.last_name) AS client_name,
            c.email,
            q.version_number
        FROM Orders o
        JOIN Clients c
            ON o.client_id = c.client_id
        JOIN Quotes q
            ON o.accepted_quote_id = q.quote_id
        WHERE o.order_id = ?
    `, [orderId]);

    if (orderRows.length === 0) {
        return null;
    }

    const order = orderRows[0];

    const [rooms] = await pool.execute(`
        SELECT
            rr.room_id,
            rr.room_name,
            rr.length_ft,
            rr.width_ft,
            rr.square_footage,
            rr.product_id,
            rr.current_flooring_type,
            rr.removal_required,
            rr.installation_preference,
            fp.product_name
        FROM RequestRooms rr
        LEFT JOIN FlooringProducts fp
            ON rr.product_id = fp.product_id
        WHERE rr.request_id = ?
        ORDER BY rr.room_id
    `, [order.request_id]);

    const [materials] = await pool.execute(`
        SELECT
            om.order_id,
            om.product_id,
            fp.product_name,
            fp.category,
            om.estimated_quantity,
            om.actual_quantity_used,
            om.unit_price,
            ROUND(
                om.estimated_quantity * om.unit_price,
                2
            ) AS estimated_material_cost
        FROM OrderMaterials om
        JOIN FlooringProducts fp
            ON om.product_id = fp.product_id
        WHERE om.order_id = ?
        ORDER BY fp.product_name
    `, [orderId]);

    return {
        order,
        rooms,
        materials
    };
}



async updateOrderInstallation(orderId, data) {
    const allowedStatuses = [
        'scheduled',
        'in_progress',
        'completed',
        'canceled'
    ];

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [orderRows] = await conn.execute(`
            SELECT *
            FROM Orders
            WHERE order_id = ?
            FOR UPDATE
        `, [orderId]);

        if (orderRows.length === 0) {
            throw new Error('Order not found.');
        }

        const existingOrder = orderRows[0];

        const status = data.status || existingOrder.status;

        if (!allowedStatuses.includes(status)) {
            throw new Error('Invalid order status.');
        }

        const actualInstallDate =
            data.actual_install_date ||
            existingOrder.actual_install_date;

        const completionDate =
            data.completion_date ||
            existingOrder.completion_date;

        const completionNotes =
            data.completion_notes !== undefined
                ? data.completion_notes
                : existingOrder.completion_notes;

        if (status === 'completed') {
            if (!actualInstallDate || !completionDate) {
                throw new Error(
                    'Actual installation date and completion date are required to complete an order.'
                );
            }
        }

        await conn.execute(`
            UPDATE Orders
            SET
                status = ?,
                actual_install_date = ?,
                completion_date = ?,
                completion_notes = ?
            WHERE order_id = ?
        `, [
            status,
            actualInstallDate,
            completionDate,
            completionNotes || null,
            orderId
        ]);

        // Save actual quantities used for each flooring product.
        if (Array.isArray(data.materials)) {
            for (const material of data.materials) {
                if (
                    material.actual_quantity_used === null ||
                    material.actual_quantity_used === ''
                ) {
                    continue;
                }

                const quantity = Number(material.actual_quantity_used);
                const productId = Number(material.product_id);

                if (
                    !productId ||
                    !Number.isFinite(quantity) ||
                    quantity < 0
                ) {
                    throw new Error('Invalid actual material quantity.');
                }

                const [updateResult] = await conn.execute(`
                    UPDATE OrderMaterials
                    SET actual_quantity_used = ?
                    WHERE order_id = ?
                      AND product_id = ?
                `, [quantity, orderId, productId]);

                if (updateResult.affectedRows === 0) {
                    throw new Error(
                        `Material product ${productId} was not found on this order.`
                    );
                }
            }
        }

        await conn.commit();

        return {
            order_id: Number(orderId),
            status,
            message: 'Order installation information updated successfully.'
        };

    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}



// =====================================================================
// ISSUE #10: BILLING & PAYMENT
// =====================================================================

// Generate the first bill for a completed order.
async createBill(orderId, data = {}) {
    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [orders] = await conn.execute(`
            SELECT *
            FROM Orders
            WHERE order_id = ?
            FOR UPDATE
        `, [orderId]);

        if (orders.length === 0) {
            throw new Error('Order not found.');
        }

        const order = orders[0];

        if (order.status !== 'completed') {
            throw new Error(
                'A bill can only be generated after the project is completed.'
            );
        }

        const [existingBills] = await conn.execute(`
            SELECT bill_id
            FROM Bills
            WHERE order_id = ?
            LIMIT 1
        `, [orderId]);

        if (existingBills.length > 0) {
            throw new Error(
                'A bill already exists for this order. Create a revised bill instead.'
            );
        }

        const baseAmount = Number(
            data.base_amount ?? data.subtotal ?? order.agreed_price
        );

        const adjustmentsAmount = Number(
            data.adjustments_amount ?? data.adjustments ?? 0
        );

        if (
            !Number.isFinite(baseAmount) ||
            !Number.isFinite(adjustmentsAmount) ||
            baseAmount < 0
        ) {
            throw new Error('Invalid bill amounts.');
        }

        const totalAmount = Number(
            (baseAmount + adjustmentsAmount).toFixed(2)
        );

        if (totalAmount < 0) {
            throw new Error('The final bill cannot be negative.');
        }

        const adjustmentReason =
            data.adjustment_reason ??
            data.notes ??
            null;

        const [result] = await conn.execute(`
            INSERT INTO Bills (
                order_id,
                version_number,
                base_amount,
                adjustments_amount,
                total_amount,
                adjustment_reason,
                status
            )
            VALUES (?, 1, ?, ?, ?, ?, 'unpaid')
        `, [
            orderId,
            baseAmount,
            adjustmentsAmount,
            totalAmount,
            adjustmentReason
        ]);

        await conn.commit();

        return {
            bill_id: result.insertId,
            order_id: Number(orderId),
            version_number: 1,
            subtotal: baseAmount,
            adjustments: adjustmentsAmount,
            total_amount: totalAmount,
            status: 'unpaid'
        };

    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}



// Retrieve the latest bill version for each order.
async getAllBills() {
    const [rows] = await pool.execute(`
        SELECT
            b.bill_id,
            b.order_id,
            b.version_number,
            b.generated_at AS bill_date,
            b.base_amount AS subtotal,
            b.adjustments_amount AS adjustments,
            b.total_amount,
            b.adjustment_reason AS notes,
            b.status,
            o.client_id,
            CONCAT(c.first_name, ' ', c.last_name) AS client_name,
            c.email,
            o.service_address
        FROM Bills b
        JOIN Orders o
            ON b.order_id = o.order_id
        JOIN Clients c
            ON o.client_id = c.client_id
        WHERE b.version_number = (
            SELECT MAX(b2.version_number)
            FROM Bills b2
            WHERE b2.order_id = b.order_id
        )
        ORDER BY b.generated_at DESC
    `);

    return rows;
}


// Retrieve every bill version for an order.
async getBillHistory(orderId) {
    const [rows] = await pool.execute(`
        SELECT
            bill_id,
            order_id,
            version_number,
            generated_at AS bill_date,
            base_amount AS subtotal,
            adjustments_amount AS adjustments,
            total_amount,
            adjustment_reason AS notes,
            status
        FROM Bills
        WHERE order_id = ?
        ORDER BY version_number DESC
    `, [orderId]);

    return rows;
}


// Retrieve all bill versions belonging to a client.
async getClientBills(clientId) {
    const [rows] = await pool.execute(`
        SELECT
            b.bill_id,
            b.order_id,
            b.version_number,
            b.generated_at AS bill_date,
            b.base_amount AS subtotal,
            b.adjustments_amount AS adjustments,
            b.total_amount,
            b.adjustment_reason AS notes,
            b.status
        FROM Bills b
        JOIN Orders o
            ON b.order_id = o.order_id
        WHERE o.client_id = ?
        ORDER BY b.generated_at DESC, b.version_number DESC
    `, [clientId]);

    return rows;
}


async reviseBill(billId, data) {
    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [billRows] = await conn.execute(`
            SELECT *
            FROM Bills
            WHERE bill_id = ?
            FOR UPDATE
        `, [billId]);

        if (billRows.length === 0) {
            throw new Error('Bill not found.');
        }

        const oldBill = billRows[0];

        // Lock the order to serialize revisions for the same order.
        const [orders] = await conn.execute(`
            SELECT order_id, status
            FROM Orders
            WHERE order_id = ?
            FOR UPDATE
        `, [oldBill.order_id]);

        if (orders.length === 0) {
            throw new Error('Associated order not found.');
        }

        if (orders[0].status !== 'completed') {
            throw new Error('Only completed orders can have revised bills.');
        }

        if (oldBill.status === 'paid' || oldBill.status === 'revised') {
            throw new Error('This bill cannot be revised.');
        }

        const [latestRows] = await conn.execute(`
            SELECT *
            FROM Bills
            WHERE order_id = ?
            ORDER BY version_number DESC
            LIMIT 1
            FOR UPDATE
        `, [oldBill.order_id]);

        const latestBill = latestRows[0];

        if (Number(latestBill.bill_id) !== Number(billId)) {
            throw new Error(
                'Only the latest bill version can be revised.'
            );
        }

        const baseAmount = Number(
            data.base_amount ??
            data.subtotal ??
            oldBill.base_amount
        );

        const adjustmentsAmount = Number(
            data.adjustments_amount ??
            data.adjustments ??
            oldBill.adjustments_amount
        );

        if (
            !Number.isFinite(baseAmount) ||
            !Number.isFinite(adjustmentsAmount) ||
            baseAmount < 0
        ) {
            throw new Error('Invalid revised bill amounts.');
        }

        const totalAmount = Number(
            (baseAmount + adjustmentsAmount).toFixed(2)
        );

        if (totalAmount < 0) {
            throw new Error('The revised bill cannot be negative.');
        }

        const adjustmentReason =
            data.adjustment_reason ??
            data.notes ??
            'Revised bill.';

        const newVersion = Number(oldBill.version_number) + 1;

        // Preserve the old bill while identifying it as a replaced version.
        await conn.execute(`
            UPDATE Bills
            SET status = 'revised'
            WHERE bill_id = ?
        `, [billId]);

        // Insert a new bill rather than overwriting the old one.
        const [result] = await conn.execute(`
            INSERT INTO Bills (
                order_id,
                version_number,
                base_amount,
                adjustments_amount,
                total_amount,
                adjustment_reason,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, 'unpaid')
        `, [
            oldBill.order_id,
            newVersion,
            baseAmount,
            adjustmentsAmount,
            totalAmount,
            adjustmentReason
        ]);

        await conn.commit();

        return {
            bill_id: result.insertId,
            order_id: oldBill.order_id,
            version_number: newVersion,
            subtotal: baseAmount,
            adjustments: adjustmentsAmount,
            total_amount: totalAmount,
            status: 'unpaid'
        };

    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}



async createBillDispute(data) {
    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [billRows] = await conn.execute(`
            SELECT
                b.bill_id,
                b.order_id,
                b.version_number,
                b.status,
                o.client_id
            FROM Bills b
            JOIN Orders o
                ON b.order_id = o.order_id
            WHERE b.bill_id = ?
            FOR UPDATE
        `, [data.bill_id]);

        if (billRows.length === 0) {
            throw new Error('Bill not found.');
        }

        const bill = billRows[0];

        if (Number(bill.client_id) !== Number(data.client_id)) {
            throw new Error('This bill does not belong to this client.');
        }

        if (bill.status !== 'unpaid') {
            throw new Error('Only unpaid bills can be disputed.');
        }

        const [latestRows] = await conn.execute(`
            SELECT MAX(version_number) AS latest_version
            FROM Bills
            WHERE order_id = ?
        `, [bill.order_id]);

        if (Number(bill.version_number) !== Number(latestRows[0].latest_version)) {
            throw new Error('Only the latest bill version can be disputed.');
        }

        const reason = String(data.dispute_reason || '').trim();

        if (!reason) {
            throw new Error('Please provide a reason for the dispute.');
        }

        const [result] = await conn.execute(`
            INSERT INTO BillDisputes (
                bill_id,
                client_id,
                dispute_reason,
                contractor_response,
                created_at
            )
            VALUES (?, ?, ?, NULL, NOW())
        `, [
            data.bill_id,
            data.client_id,
            reason
        ]);

        await conn.execute(`
            UPDATE Bills
            SET status = 'disputed'
            WHERE bill_id = ?
        `, [data.bill_id]);

        await conn.commit();

        return {
            dispute_id: result.insertId,
            bill_id: data.bill_id,
            message: 'Bill dispute submitted.'
        };

    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}



async getBillDisputes() {
    const [rows] = await pool.execute(`
        SELECT
            d.dispute_id,
            d.bill_id,
            d.client_id,
            d.dispute_reason,
            d.contractor_response,
            d.created_at,
            d.responded_at,
            b.order_id,
            b.version_number,
            b.total_amount,
            CONCAT(c.first_name, ' ', c.last_name) AS client_name
        FROM BillDisputes d
        JOIN Bills b
            ON d.bill_id = b.bill_id
        JOIN Orders o
            ON b.order_id = o.order_id
        JOIN Clients c
            ON d.client_id = c.client_id
        ORDER BY d.created_at DESC
    `);

    return rows;
}


async respondToBillDispute(disputeId, response) {
    const reply = String(response || '').trim();

    if (!reply) {
        throw new Error('A response is required.');
    }

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [disputes] = await conn.execute(`
            SELECT
                d.dispute_id,
                d.bill_id,
                b.status
            FROM BillDisputes d
            JOIN Bills b
                ON d.bill_id = b.bill_id
            WHERE d.dispute_id = ?
            FOR UPDATE
        `, [disputeId]);

        if (disputes.length === 0) {
            throw new Error('Dispute not found.');
        }

        // Append instead of replacing an earlier contractor response.
        await conn.execute(`
            UPDATE BillDisputes
            SET
                contractor_response = CONCAT(
                    COALESCE(contractor_response, ''),
                    CASE
                        WHEN contractor_response IS NULL
                             OR contractor_response = ''
                        THEN ''
                        ELSE '\n\n'
                    END,
                    ?,
                    ' [',
                    DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'),
                    ']'
                ),
                responded_at = NOW()
            WHERE dispute_id = ?
        `, [reply, disputeId]);

        // Anna's response returns the bill to unpaid.
        // If an adjustment is required, Anna can create a new bill version.
        if (disputes[0].status === 'disputed') {
            await conn.execute(`
                UPDATE Bills
                SET status = 'unpaid'
                WHERE bill_id = ?
            `, [disputes[0].bill_id]);
        }

        await conn.commit();

        return {
            dispute_id: Number(disputeId),
            message: 'Response saved successfully.'
        };

    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}



// Record payment for a bill.
async recordBillPayment(data) {
    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        // Retrieve the bill and verify its associated client.
        const [billRows] = await conn.execute(`
            SELECT
                b.*,
                o.client_id
            FROM Bills b
            JOIN Orders o
                ON b.order_id = o.order_id
            WHERE b.bill_id = ?
            FOR UPDATE
        `, [data.bill_id]);

        if (billRows.length === 0) {
            throw new Error('Bill not found.');
        }

        const bill = billRows[0];

        if (Number(bill.client_id) !== Number(data.client_id)) {
            throw new Error('This bill does not belong to this client.');
        }

        if (bill.status !== 'unpaid') {
            throw new Error('Only unpaid bills can be paid.');
        }

        // Verify that this is the latest version of the bill.
        const [latestRows] = await conn.execute(`
            SELECT MAX(version_number) AS latest_version
            FROM Bills
            WHERE order_id = ?
        `, [bill.order_id]);

        if (Number(bill.version_number) !== Number(latestRows[0].latest_version)) {
            throw new Error('Only the latest bill version can be paid.');
        }

        // Prevent duplicate payments.
        const [existingPayments] = await conn.execute(`
            SELECT payment_id
            FROM Payments
            WHERE bill_id = ?
        `, [bill.bill_id]);

        if (existingPayments.length > 0) {
            throw new Error('A payment has already been recorded for this bill.');
        }

        const amount = Number(bill.total_amount);

        // Record the payment using the actual Payments table columns.
        const [paymentResult] = await conn.execute(`
            INSERT INTO Payments (
                bill_id,
                client_id,
                amount_paid,
                paid_at
            )
            VALUES (?, ?, ?, CURRENT_TIMESTAMP)
        `, [
            bill.bill_id,
            bill.client_id,
            amount
        ]);

        // Update the bill status after successful payment recording.
        await conn.execute(`
            UPDATE Bills
            SET status = 'paid'
            WHERE bill_id = ?
        `, [bill.bill_id]);

        await conn.commit();

        return {
            payment_id: paymentResult.insertId,
            bill_id: bill.bill_id,
            amount_paid: amount,
            status: 'paid',
            message: 'Payment recorded successfully.'
        };

    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}


async getBillDetails(billId) {
    const [billRows] = await pool.execute(`
        SELECT
            b.*,
            b.generated_at AS bill_date,
            b.base_amount AS subtotal,
            b.adjustments_amount AS adjustments,
            b.adjustment_reason AS notes,
            o.client_id,
            o.service_address,
            CONCAT(c.first_name, ' ', c.last_name) AS client_name,
            c.email
        FROM Bills b
        JOIN Orders o
            ON b.order_id = o.order_id
        JOIN Clients c
            ON o.client_id = c.client_id
        WHERE b.bill_id = ?
    `, [billId]);

    if (billRows.length === 0) {
        return null;
    }

    const bill = billRows[0];

    const [disputes] = await pool.execute(`
        SELECT *
        FROM BillDisputes
        WHERE bill_id = ?
        ORDER BY created_at DESC
    `, [billId]);

    const [payments] = await pool.execute(`
        SELECT *
        FROM Payments
        WHERE bill_id = ?
        ORDER BY payment_date DESC
    `, [billId]);

    return {
        bill,
        disputes,
        payments
    };
}

// =====================================================================
// ISSUE #11: ANNA'S DASHBOARD QUERIES (#3, #5, #8, #9, #10)
// =====================================================================

// Query #3: This Month's Flooring Sales
async q3MonthlyFlooringSales(month, year) {
    const selectedMonth = Number(month);
    const selectedYear = Number(year);

    if (
        !Number.isInteger(selectedMonth) ||
        selectedMonth < 1 ||
        selectedMonth > 12 ||
        !Number.isInteger(selectedYear) ||
        selectedYear < 1900 ||
        selectedYear > 9999
    ) {
        throw new Error('Please provide a valid month and year.');
    }

    const startDate =
        `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;

    const [rows] = await pool.execute(`
        SELECT
            c.client_id,
            CONCAT(c.first_name, ' ', c.last_name) AS client,
            o.order_id AS project_order,
            q.accepted_at AS accepted_date,
            q.total_quoted_price AS quoted_amount,
            o.scheduled_install_date
        FROM Quotes q
        JOIN ProjectRequests pr
            ON q.request_id = pr.request_id
        JOIN Clients c
            ON pr.client_id = c.client_id
        JOIN Orders o
            ON o.accepted_quote_id = q.quote_id
        WHERE q.status = 'accepted'
          AND q.accepted_at >= ?
          AND q.accepted_at < DATE_ADD(?, INTERVAL 1 MONTH)
        ORDER BY q.accepted_at, o.order_id
    `, [startDate, startDate]);

    return rows;
}


// Query #5: Largest Flooring Project
// Returns every completed order tied for the largest floor area.
async q5LargestFlooringProject() {
    const [rows] = await pool.execute(`
        WITH completed_project_sizes AS (
            SELECT
                o.order_id,
                o.client_id,
                CONCAT(c.first_name, ' ', c.last_name) AS client,
                COALESCE(SUM(rr.square_footage), 0) AS total_installed_sqft,
                o.completion_date,
                o.agreed_price AS total_project_price
            FROM Orders o
            JOIN Clients c
                ON o.client_id = c.client_id
            LEFT JOIN RequestRooms rr
                ON rr.request_id = o.request_id
            WHERE o.status = 'completed'
            GROUP BY
                o.order_id,
                o.client_id,
                c.first_name,
                c.last_name,
                o.completion_date,
                o.agreed_price
        )
        SELECT
            client,
            order_id AS project_order,
            total_installed_sqft,
            completion_date,
            total_project_price
        FROM completed_project_sizes
        WHERE total_installed_sqft = (
            SELECT MAX(total_installed_sqft)
            FROM completed_project_sizes
        )
        ORDER BY order_id
    `);

    return rows;
}


// Query #8: Overdue Bills
async q8OverdueBills() {
    const [rows] = await pool.execute(`
        SELECT
            c.client_id,
            CONCAT(c.first_name, ' ', c.last_name) AS client,
            b.bill_id AS bill_number,
            b.generated_at AS bill_date,
            b.total_amount AS amount_due,
            TIMESTAMPDIFF(
                DAY,
                b.generated_at,
                CURRENT_TIMESTAMP
            ) AS days_outstanding
        FROM Bills b
        JOIN Orders o
            ON b.order_id = o.order_id
        JOIN Clients c
            ON o.client_id = c.client_id
        WHERE b.status = 'unpaid'
          AND b.generated_at < DATE_SUB(
                CURRENT_TIMESTAMP,
                INTERVAL 7 DAY
          )
        ORDER BY b.generated_at, b.bill_id
    `);

    return rows;
}


// Query #9: Problem Customers
async q9ProblemCustomers() {
    const [rows] = await pool.execute(`
        SELECT
            c.client_id,
            CONCAT(c.first_name, ' ', c.last_name) AS client,
            COUNT(DISTINCT b.bill_id) AS overdue_bill_count
        FROM Clients c
        JOIN Orders o
            ON o.client_id = c.client_id
        JOIN Bills b
            ON b.order_id = o.order_id
        LEFT JOIN Payments p
            ON p.bill_id = b.bill_id
        WHERE b.status <> 'revised'
          AND (
                (
                    b.status IN ('unpaid', 'disputed')
                    AND p.payment_id IS NULL
                    AND b.generated_at < DATE_SUB(
                        CURRENT_TIMESTAMP,
                        INTERVAL 7 DAY
                    )
                )
                OR
                p.paid_at > DATE_ADD(
                    b.generated_at,
                    INTERVAL 7 DAY
                )
              )
        GROUP BY
            c.client_id,
            c.first_name,
            c.last_name
        HAVING COUNT(DISTINCT b.bill_id) >= 2
           AND NOT EXISTS (
                SELECT 1
                FROM Orders o2
                JOIN Bills b2
                    ON b2.order_id = o2.order_id
                JOIN Payments p2
                    ON p2.bill_id = b2.bill_id
                WHERE o2.client_id = c.client_id
                  AND b2.status <> 'revised'
                  AND p2.paid_at > DATE_ADD(
                        b2.generated_at,
                        INTERVAL 7 DAY
                  )
                  AND p2.paid_at <= DATE_ADD(
                        b2.generated_at,
                        INTERVAL 14 DAY
                  )
           )
        ORDER BY overdue_bill_count DESC, client
    `);

    return rows;
}


// Query #10: Excellent Customers
async q10ExcellentCustomers() {
    const [rows] = await pool.execute(`
        SELECT
            c.client_id,
            CONCAT(c.first_name, ' ', c.last_name) AS client,
            COUNT(*) AS bill_count,
            SUM(p.amount_paid) AS total_paid,
            ROUND(
                AVG(
                    TIMESTAMPDIFF(
                        SECOND,
                        b.generated_at,
                        p.paid_at
                    ) / 3600.0
                ),
                2
            ) AS average_payment_time_hours
        FROM Clients c
        JOIN Orders o
            ON o.client_id = c.client_id
        JOIN Bills b
            ON b.order_id = o.order_id
        LEFT JOIN Payments p
            ON p.bill_id = b.bill_id
        WHERE b.status <> 'revised'
        GROUP BY
            c.client_id,
            c.first_name,
            c.last_name
        HAVING COUNT(*) >= 1
           AND COUNT(*) = SUM(
                CASE
                    WHEN b.status = 'paid'
                     AND p.payment_id IS NOT NULL
                     AND p.paid_at <= DATE_ADD(
                            b.generated_at,
                            INTERVAL 24 HOUR
                     )
                    THEN 1
                    ELSE 0
                END
           )
        ORDER BY total_paid DESC, client
    `);

    return rows;
    }
}
module.exports = DbService;