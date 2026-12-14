const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const crypto = require('crypto');

dotenv.config();

let instance = null;

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'flooring_db',
    port: Number(process.env.DB_PORT || 3306),
    waitForConnections: true,
    connectionLimit: 10
});


// Derive current bill status without modifying historical Bills rows.
const BILL_STATUS_SQL = `
    CASE
        WHEN EXISTS (
            SELECT 1
            FROM Payments p
            WHERE p.bill_id = b.bill_id
              AND p.payment_status = 'succeeded'
        ) THEN 'paid'

        ELSE COALESCE(
            (
                SELECT
                    CASE be.event_type
                        WHEN 'disputed' THEN 'disputed'
                        WHEN 'revised' THEN 'revised'
                        WHEN 'paid' THEN 'paid'
                        ELSE 'unpaid'
                    END
                FROM BillEvents be
                WHERE be.bill_id = b.bill_id
                ORDER BY be.event_id DESC
                LIMIT 1
            ),
            'unpaid'
        )
    END
`;

const roundMoney = value =>
    Math.round((value + Number.EPSILON) * 100) / 100;


// Accept card information for simulation, but only retain safe metadata.
function normalizeSavedCard(data = {}) {
    const rawNumber = String(
        data.card_number ??
        data.credit_card_number ??
        ''
    );

    const digits = rawNumber.replace(/\D/g, '');

    const lastFour = String(
        data.saved_card_last_four ??
        data.card_last_four ??
        (digits.length >= 4 ? digits.slice(-4) : '')
    ).trim();

    const rawExpiration = String(
        data.saved_card_expiration ??
        data.card_expiration ??
        data.credit_card_expiration ??
        data.credit_card_expiry ??
        ''
    ).trim();

    const hasCardData = Boolean(
        digits ||
        lastFour ||
        rawExpiration ||
        data.saved_card_brand ||
        data.card_brand
    );

    if (!hasCardData) {
        return null;
    }

    if (!/^\d{4}$/.test(lastFour)) {
        throw new Error('A valid card last-four value is required.');
    }

    let expirationMatch = rawExpiration.match(
        /^(\d{1,2})\/(\d{2}|\d{4})$/
    );

    if (!expirationMatch && /^\d{4}-\d{2}$/.test(rawExpiration)) {
        const [year, month] = rawExpiration.split('-');
        expirationMatch = [rawExpiration, month, year];
    }

    if (!expirationMatch) {
        throw new Error('Card expiration must use MM/YY or MM/YYYY format.');
    }

    const month = Number(expirationMatch[1]);
    let year = Number(expirationMatch[2]);

    if (month < 1 || month > 12) {
        throw new Error('Invalid card expiration month.');
    }

    if (String(expirationMatch[2]).length === 2) {
        year += 2000;
    }

    const expiration = `${String(month).padStart(2, '0')}/${year}`;

    const brand = String(
        data.saved_card_brand ||
        data.card_brand ||
        'Simulated card'
    ).trim().slice(0, 30);

    return {
        saved_card_brand: brand,
        saved_card_last_four: lastFour,
        saved_card_expiration: expiration
    };
}



class DbService {
    static getDbServiceInstance() {
        return instance ? instance : (instance = new DbService());
    }

    // =====================================================================
    // Dylan: AUTH, CATALOG, PROJECT REQUESTS, QUERIES #1, #2, #4, #6, #7
    // =====================================================================

    // 1. Client Registration & Sign-In
    async registerClient(data) {
    const card = normalizeSavedCard(data);

    const sql = `
        INSERT INTO Clients (
            first_name,
            last_name,
            address,
            phone,
            email,
            password_hash,
            saved_card_brand,
            saved_card_last_four,
            saved_card_expiration
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const [result] = await pool.execute(sql, [
        data.first_name,
        data.last_name,
        data.address,
        data.phone,
        data.email,
        data.password_hash ?? data.password,
        card?.saved_card_brand ?? null,
        card?.saved_card_last_four ?? null,
        card?.saved_card_expiration ?? null
    ]);

    return {
        client_id: result.insertId,
        saved_card: card
    };
}


async signInClient(email, password) {
    const [rows] = await pool.execute(
        `SELECT
            client_id,
            first_name,
            last_name,
            email,
            address,
            phone,
            saved_card_brand,
            saved_card_last_four,
            saved_card_expiration
         FROM Clients
         WHERE email = ?
           AND password_hash = ?`,
        [email ?? null, password ?? null]
    );

    return rows[0] || null;
}



async getClientPaymentMethod(clientId) {
    const id = Number(clientId);

    if (!Number.isInteger(id) || id <= 0) {
        throw new Error('Invalid client ID.');
    }

    const [rows] = await pool.execute(`
        SELECT
            client_id,
            saved_card_brand,
            saved_card_last_four,
            saved_card_expiration
        FROM Clients
        WHERE client_id = ?
    `, [id]);

    if (!rows.length) {
        throw new Error('Client not found.');
    }

    return rows[0];
}


async saveClientPaymentMethod(clientId, data) {
    const id = Number(clientId);

    if (!Number.isInteger(id) || id <= 0) {
        throw new Error('Invalid client ID.');
    }

    const card = normalizeSavedCard(data);

    if (!card) {
        throw new Error('Simulated card information is required.');
    }

    const [result] = await pool.execute(`
        UPDATE Clients
        SET
            saved_card_brand = ?,
            saved_card_last_four = ?,
            saved_card_expiration = ?
        WHERE client_id = ?
    `, [
        card.saved_card_brand,
        card.saved_card_last_four,
        card.saved_card_expiration,
        id
    ]);

    if (result.affectedRows === 0) {
        const [rows] = await pool.execute(
            `SELECT client_id FROM Clients WHERE client_id = ?`,
            [id]
        );

        if (!rows.length) {
            throw new Error('Client not found.');
        }
    }

    return {
        client_id: id,
        saved_card: card
    };
}

    // 2. Flooring Product Catalog (Anna)
    async getAllProducts() {
        const [rows] = await pool.execute(
            `SELECT * FROM FlooringProducts ORDER BY category, product_name`
        );
        return rows;
    }

    async addProduct(p) {
    const [result] = await pool.execute(`INSERT INTO FlooringProducts (
            product_name,category,brand,material_style,
            color,unit_price,pricing_unit,dimensions,
            sqft_per_box,sqft_per_piece,description)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            p.product_name,
            p.category,
            p.brand || null,
            p.material_style || null,
            p.color || null,
            p.unit_price,
            p.pricing_unit,
            p.dimensions || null,
            p.sqft_per_box ?? null,
            p.sqft_per_piece ?? null,
            p.description || null
        ]
    );

    return result;
}

    
async updateProduct(id, p) {
    const [result] = await pool.execute(
        `UPDATE FlooringProducts
         SET
            product_name = ?,
            category = ?,
            brand = ?,
            material_style = ?,
            color = ?,
            unit_price = ?,
            pricing_unit = ?,
            dimensions = ?,
            sqft_per_box = ?,
            sqft_per_piece = ?,
            description = ?
         WHERE product_id = ?`,
        [
            p.product_name,
            p.category,
            p.brand || null,
            p.material_style || null,
            p.color || null,
            p.unit_price,
            p.pricing_unit,
            p.dimensions || null,
            p.sqft_per_box ?? null,
            p.sqft_per_piece ?? null,
            p.description || null,
            id
        ]
    );

    return result;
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
        SELECT
            c.client_id,
            CONCAT(c.first_name, ' ', c.last_name) AS client_name,
            COUNT(DISTINCT o.order_id) AS completed_projects,
            COALESCE(SUM(p.amount_paid), 0) AS total_paid
        FROM Clients c
        JOIN Orders o
            ON c.client_id = o.client_id
        JOIN Bills b
            ON o.order_id = b.order_id
        JOIN Payments p
            ON b.bill_id = p.bill_id
        WHERE o.status = 'completed'
          AND p.payment_status = 'succeeded'
        GROUP BY
            c.client_id,
            c.first_name,
            c.last_name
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
        JOIN Clients c
            ON pr.client_id = c.client_id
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
            fp.sqft_per_box,
            fp.sqft_per_piece
        FROM RequestRooms rr
        LEFT JOIN FlooringProducts fp
            ON rr.product_id = fp.product_id
        WHERE rr.request_id = ?
        ORDER BY rr.room_id
    `, [id]);

    const [photos] = await pool.execute(`
        SELECT
            photo_id,
            photo_url,
            uploaded_at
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
    const installEndDate = String(data.proposed_install_end_date || '').trim();
    const note = String(data.note || '').trim();
    const lineItems = data.line_items;

    // -------------------------------------------------------------
    // Validate request ID and waste percentage
    // -------------------------------------------------------------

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

    // -------------------------------------------------------------
    // Validate installation dates
    // -------------------------------------------------------------

    const isValidSqlDate = (value) => {
        if (
            typeof value !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(value)
        ) {
            return false;
        }

        const parsedDate = new Date(`${value}T00:00:00.000Z`);

        return (
            !Number.isNaN(parsedDate.getTime()) &&
            parsedDate.toISOString().slice(0, 10) === value
        );
    };

    if (!isValidSqlDate(installDate)) {
        throw new Error('A valid proposed installation date is required.');
    }

    if (installEndDate && !isValidSqlDate(installEndDate)) {
        throw new Error('The proposed installation end date is invalid.');
    }

    if (installEndDate && installEndDate < installDate) {
        throw new Error(
            'Installation end date cannot be before the start date.'
        );
    }

    // -------------------------------------------------------------
    // Validate quote line items
    // -------------------------------------------------------------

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

        // ---------------------------------------------------------
        // Confirm request exists and can receive a quote
        // ---------------------------------------------------------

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

        // ---------------------------------------------------------
        // Calculate line items and quote totals
        // ---------------------------------------------------------

        const processedItems = [];

        let materialCost = 0;
        let laborCost = 0;
        let otherChargesDiscounts = 0;

        for (const item of lineItems) {
            const itemType = String(item.item_type || '').trim();
            const description = String(item.description || '').trim();

            let quantity = Number(item.quantity);
            let unitCost = Number(item.unit_cost);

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

            // -----------------------------------------------------
            // MATERIAL LINE ITEM
            // Calculate quantity and price using database values.
            // -----------------------------------------------------

            if (itemType === 'material') {
                if (roomId === null || productId === null) {
                    throw new Error(
                        'Material items require a room and flooring product.'
                    );
                }

                const [basisRows] = await conn.execute(
                    `SELECT
                        rr.square_footage,
                        fp.pricing_unit,
                        fp.unit_price,
                        fp.sqft_per_box,
                        fp.sqft_per_piece
                    FROM RequestRooms rr
                    JOIN FlooringProducts fp
                        ON fp.product_id = ?
                    WHERE rr.room_id = ?
                      AND rr.request_id = ?`,
                    [productId, roomId, requestId]
                );

                if (basisRows.length === 0) {
                    throw new Error(
                        'Selected room or flooring product is invalid.'
                    );
                }

                const basis = basisRows[0];

                const roomArea = Number(basis.square_footage);
                const pricingUnit = basis.pricing_unit;
                const catalogUnitPrice = Number(basis.unit_price);

                if (!Number.isFinite(roomArea) || roomArea <= 0) {
                    throw new Error(
                        'Room square footage must be greater than zero.'
                    );
                }

                if (
                    !Number.isFinite(catalogUnitPrice) ||
                    catalogUnitPrice < 0
                ) {
                    throw new Error(
                        'The selected product has an invalid catalog price.'
                    );
                }

                // Calculate required material including waste.
                const requiredArea =
                    roomArea * (1 + wastePercentage / 100);

                // Calculate quantity based on the product pricing unit.
                if (pricingUnit === 'sq. ft.') {
                    quantity = roundToTwo(requiredArea);

                } else if (pricingUnit === 'box') {
                    const sqftPerBox = Number(basis.sqft_per_box);

                    if (!Number.isFinite(sqftPerBox) || sqftPerBox <= 0) {
                        throw new Error(
                            'The selected product needs valid box coverage.'
                        );
                    }

                    quantity = Math.ceil(requiredArea / sqftPerBox);

                } else if (pricingUnit === 'piece') {
                    const sqftPerPiece = Number(basis.sqft_per_piece);

                    if (!Number.isFinite(sqftPerPiece) || sqftPerPiece <= 0) {
                        throw new Error(
                            'The selected product needs valid piece coverage.'
                        );
                    }

                    quantity = Math.ceil(requiredArea / sqftPerPiece);

                } else {
                    throw new Error(
                        'Unsupported flooring product pricing unit.'
                    );
                }

                // Never trust browser-supplied material unit cost.
                unitCost = catalogUnitPrice;

            } else if (roomId !== null) {

                // -------------------------------------------------
                // Validate room ownership for non-material items
                // -------------------------------------------------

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

            // -----------------------------------------------------
            // Validate final quantity and unit cost
            // -----------------------------------------------------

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

            // -----------------------------------------------------
            // Calculate line subtotal
            // -----------------------------------------------------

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

            // -----------------------------------------------------
            // Accumulate quote totals
            // -----------------------------------------------------

            if (itemType === 'material') {
                materialCost += subtotal;

            } else if (itemType === 'labor') {
                laborCost += subtotal;

            } else {
                otherChargesDiscounts += subtotal;
            }
        }

        // ---------------------------------------------------------
        // Final quote totals
        // ---------------------------------------------------------

        materialCost = roundToTwo(materialCost);
        laborCost = roundToTwo(laborCost);
        otherChargesDiscounts = roundToTwo(otherChargesDiscounts);

        const totalQuotedPrice = roundToTwo(
            materialCost + laborCost + otherChargesDiscounts
        );

        if (totalQuotedPrice < 0) {
            throw new Error('The total quote cannot be negative.');
        }

        // ---------------------------------------------------------
        // Determine next quote version
        // ---------------------------------------------------------

        const [versionRows] = await conn.execute(`
            SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version
            FROM Quotes
            WHERE request_id = ?
        `, [requestId]);

        const versionNumber = versionRows[0].next_version;

        // ---------------------------------------------------------
        // Identify previous active quotes without modifying them.
        // Their status transitions will be recorded in QuoteEvents.
        // ---------------------------------------------------------

        const [previousQuoteRows] = await conn.execute(`
            SELECT
                q.quote_id,
                q.version_number,
                COALESCE(
                    (
                        SELECT qe.event_type
                        FROM QuoteEvents qe
                        WHERE qe.quote_id = q.quote_id
                        ORDER BY qe.event_id DESC
                        LIMIT 1
                    ),
                    q.status
                ) AS current_status
            FROM Quotes q
            WHERE q.request_id = ?
        `, [requestId]);

        const quotesToSupersede = previousQuoteRows.filter(quote =>
            ['sent', 'countered'].includes(quote.current_status)
        );

        // ---------------------------------------------------------
        // Insert new quote, including installation end date.
        // ---------------------------------------------------------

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
                proposed_install_end_date,
                note,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent')
        `, [
            requestId,
            versionNumber,
            wastePercentage,
            materialCost,
            laborCost,
            otherChargesDiscounts,
            totalQuotedPrice,
            installDate,
            installEndDate || null,
            note || null
        ]);

        const quoteId = quoteResult.insertId;

        // ---------------------------------------------------------
        // Append superseded events for previous active quote versions.
        // No historical Quotes rows are updated.
        // ---------------------------------------------------------

        for (const previousQuote of quotesToSupersede) {
            await conn.execute(`
                INSERT INTO QuoteEvents (
                    request_id,
                    quote_id,
                    actor,
                    event_type,
                    event_note
                )
                VALUES (?, ?, 'contractor', 'superseded', ?)
            `, [
                requestId,
                previousQuote.quote_id,
                `Superseded by quote version ${versionNumber}.`
            ]);
        }

        // ---------------------------------------------------------
        // Record the newly created quote as sent.
        // ---------------------------------------------------------

        await conn.execute(`
            INSERT INTO QuoteEvents (
                request_id,
                quote_id,
                actor,
                event_type,
                event_note
            )
            VALUES (?, ?, 'contractor', 'sent', ?)
        `, [
            requestId,
            quoteId,
            `Quote version ${versionNumber} sent.`
        ]);

        // ---------------------------------------------------------
        // Insert calculated quote line items
        // ---------------------------------------------------------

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

        // ---------------------------------------------------------
        // Update project request status
        // ---------------------------------------------------------

        await conn.execute(`
            UPDATE ProjectRequests
            SET status = 'quoted'
            WHERE request_id = ?
        `, [requestId]);

        // ---------------------------------------------------------
        // Preserve Issue #8 negotiation message behavior
        // ---------------------------------------------------------

        if (note) {
            await conn.execute(
                `INSERT INTO NegotiationMessages
                    (request_id, quote_id, sender, message_text, proposed_price)
                 VALUES (?, ?, 'contractor', ?, ?)`,
                [requestId, quoteId, note, totalQuotedPrice]
            );
        }

        // ---------------------------------------------------------
        // Commit transaction
        // ---------------------------------------------------------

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
            proposed_install_date: installDate,
            proposed_install_end_date: installEndDate || null,
            line_items: processedItems.length
        };

    } catch (err) {
        await conn.rollback();
        throw err;

    } finally {
        conn.release();
    }
}



async rejectProjectRequest(requestId, reason) {
    const parsedRequestId = Number(requestId);
    const rejectionReason =
        typeof reason === 'string' ? reason.trim() : '';

    if (!Number.isInteger(parsedRequestId) || parsedRequestId <= 0) {
        throw new Error('Invalid project request ID.');
    }

    if (!rejectionReason) {
        throw new Error('A rejection explanation is required.');
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [requestRows] = await connection.execute(
            `SELECT request_id, status
             FROM ProjectRequests
             WHERE request_id = ?
             FOR UPDATE`,
            [parsedRequestId]
        );

        if (requestRows.length === 0) {
            throw new Error('Project request not found.');
        }

        if (!['pending', 'quoted'].includes(requestRows[0].status)) {
            throw new Error(
                'This project request cannot be rejected in its current status.'
            );
        }

        // Find active quote versions without modifying Quotes.
        const [quoteRows] = await connection.execute(`
            SELECT
                q.quote_id,
                q.version_number,
                COALESCE(
                    (
                        SELECT qe.event_type
                        FROM QuoteEvents qe
                        WHERE qe.quote_id = q.quote_id
                        ORDER BY qe.event_id DESC
                        LIMIT 1
                    ),
                    q.status
                ) AS current_status
            FROM Quotes q
            WHERE q.request_id = ?
        `, [parsedRequestId]);

        // Record rejection events for active quotes.
        for (const quote of quoteRows) {
            if (['sent', 'countered'].includes(quote.current_status)) {
                await connection.execute(`
                    INSERT INTO QuoteEvents (
                        request_id,
                        quote_id,
                        actor,
                        event_type,
                        event_note
                    )
                    VALUES (?, ?, 'contractor', 'rejected', ?)
                `, [
                    parsedRequestId,
                    quote.quote_id,
                    rejectionReason
                ]);
            }
        }

        // Update the current request status and save the explanation.
        await connection.execute(
            `UPDATE ProjectRequests
             SET status = 'rejected',
                 rejection_reason = ?
             WHERE request_id = ?`,
            [rejectionReason, parsedRequestId]
        );

        // Preserve Anna's explanation in the conversation.
        await connection.execute(`
            INSERT INTO NegotiationMessages (
                request_id,
                quote_id,
                sender,
                message_text
            )
            VALUES (?, NULL, 'contractor', ?)
        `, [parsedRequestId, rejectionReason]);

        await connection.commit();

        return {
            request_id: parsedRequestId,
            status: 'rejected',
            rejection_reason: rejectionReason
        };

    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    
}




// =====================================================================
// ISSUE #8: APPEND-ONLY QUOTE NEGOTIATION & HISTORY
// =====================================================================

// Create a new quote version.
// This method is used for both Anna's initial quote and revised quotes.

       
// Retrieve every quote version and its line items for a request.
async getQuoteHistory(requestId) {
    const parsedRequestId = Number(requestId);

    if (!Number.isInteger(parsedRequestId) || parsedRequestId <= 0) {
        throw new Error('Invalid project request ID.');
    }

    const [quotes] = await pool.execute(`
        SELECT
            q.*,
            COALESCE(
                (
                    SELECT qe.event_type
                    FROM QuoteEvents qe
                    WHERE qe.quote_id = q.quote_id
                    ORDER BY qe.event_id DESC
                    LIMIT 1
                ),
                q.status
            ) AS current_status
        FROM Quotes q
        WHERE q.request_id = ?
        ORDER BY q.version_number ASC
    `, [parsedRequestId]);

    for (const quote of quotes) {
        const [items] = await pool.execute(`
            SELECT
                qi.*,
                rr.room_name,
                fp.product_name
            FROM QuoteItems qi
            LEFT JOIN RequestRooms rr
                ON qi.room_id = rr.room_id
            LEFT JOIN FlooringProducts fp
                ON qi.product_id = fp.product_id
            WHERE qi.quote_id = ?
            ORDER BY qi.item_id
        `, [quote.quote_id]);

        const [events] = await pool.execute(`
            SELECT
                event_id,
                actor,
                event_type,
                event_note,
                created_at
            FROM QuoteEvents
            WHERE quote_id = ?
            ORDER BY event_id ASC
        `, [quote.quote_id]);

        quote.items = items;
        quote.events = events;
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


async getNegotiationTimeline(requestId) {
    const parsedRequestId = Number(requestId);

    if (!Number.isInteger(parsedRequestId) || parsedRequestId <= 0) {
        throw new Error('Invalid project request ID.');
    }

    const [rows] = await pool.execute(`
        SELECT *
        FROM (
            SELECT
                qe.event_id AS entry_id,
                'quote_event' AS entry_type,
                qe.request_id,
                qe.quote_id,
                q.version_number,
                qe.actor AS sender,
                qe.event_type AS action,
                qe.event_note AS message_text,
                q.total_quoted_price AS proposed_price,
                qe.created_at,

                CASE
                    WHEN qe.event_type = 'countered' THEN 2
                    ELSE 0
                END AS sort_priority

            FROM QuoteEvents qe

            JOIN Quotes q
                ON qe.quote_id = q.quote_id

            WHERE qe.request_id = ?

            UNION ALL

            SELECT
                nm.message_id AS entry_id,
                'message' AS entry_type,
                nm.request_id,
                nm.quote_id,
                q.version_number,
                nm.sender,
                'message' AS action,
                nm.message_text,
                nm.proposed_price,
                nm.created_at,

                1 AS sort_priority

            FROM NegotiationMessages nm

            LEFT JOIN Quotes q
                ON nm.quote_id = q.quote_id

            WHERE nm.request_id = ?

        ) AS negotiation_timeline

        ORDER BY
            created_at ASC,
            sort_priority ASC,
            entry_id ASC
    `, [parsedRequestId, parsedRequestId]);

    return rows;
}




// Add a client counteroffer/question or Anna's response.
async addNegotiationMessage(data) {
    const requestId = Number(data.request_id);

    const quoteId =
        data.quote_id === null ||
        data.quote_id === undefined ||
        data.quote_id === ''
            ? null
            : Number(data.quote_id);

    const sender = String(data.sender || '').trim();
    const messageText = String(data.message_text || '').trim();

    const proposedPrice =
        data.proposed_price === '' ||
        data.proposed_price === null ||
        data.proposed_price === undefined
            ? null
            : Number(data.proposed_price);

    if (!Number.isInteger(requestId) || requestId <= 0) {
        throw new Error('A valid project request ID is required.');
    }

    if (!messageText) {
        throw new Error('A negotiation message is required.');
    }

    if (!['client', 'contractor'].includes(sender)) {
        throw new Error('Sender must be client or contractor.');
    }

    if (
        quoteId !== null &&
        (!Number.isInteger(quoteId) || quoteId <= 0)
    ) {
        throw new Error('Invalid quote ID.');
    }

    if (
        proposedPrice !== null &&
        (!Number.isFinite(proposedPrice) || proposedPrice < 0)
    ) {
        throw new Error('Proposed price must be a valid non-negative amount.');
    }

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [requests] = await conn.execute(`
            SELECT request_id, status
            FROM ProjectRequests
            WHERE request_id = ?
            FOR UPDATE
        `, [requestId]);

        if (!requests.length) {
            throw new Error('Project request not found.');
        }

        if (!['pending', 'quoted'].includes(requests[0].status)) {
            throw new Error('This negotiation is already closed.');
        }

        let currentQuote = null;

        if (quoteId !== null) {
            const [quotes] = await conn.execute(`
                SELECT
                    q.quote_id,
                    q.version_number,
                    COALESCE(
                        (
                            SELECT qe.event_type
                            FROM QuoteEvents qe
                            WHERE qe.quote_id = q.quote_id
                            ORDER BY qe.event_id DESC
                            LIMIT 1
                        ),
                        q.status
                    ) AS current_status
                FROM Quotes q
                WHERE q.quote_id = ?
                  AND q.request_id = ?
            `, [quoteId, requestId]);

            if (!quotes.length) {
                throw new Error(
                    'The selected quote does not belong to this request.'
                );
            }

            currentQuote = quotes[0];

            // A client can only counter a quote that is still active.
            if (
                sender === 'client' &&
                !['sent', 'countered'].includes(currentQuote.current_status)
            ) {
                throw new Error(
                    'This quote is no longer available for negotiation.'
                );
            }
        }

        // Append the actual conversation message.
        const [result] = await conn.execute(`
            INSERT INTO NegotiationMessages (
                request_id,
                quote_id,
                sender,
                message_text,
                proposed_price
            )
            VALUES (?, ?, ?, ?, ?)
        `, [
            requestId,
            quoteId,
            sender,
            messageText,
            proposedPrice
        ]);

        // A client response associated with a quote records a countered event.
        // The original Quotes row is never updated.
        if (sender === 'client' && currentQuote && proposedPrice !== null) {
            await conn.execute(`
                INSERT INTO QuoteEvents (
                    request_id,
                    quote_id,
                    actor,
                    event_type,
                    event_note
                )
                VALUES (?, ?, 'client', 'countered', ?)
            `, [
                requestId,
                quoteId,
                messageText
            ]);
        }

        await conn.commit();

        return {
            message_id: result.insertId,
            request_id: requestId,
            quote_id: quoteId
        };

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

    if (
        !Number.isInteger(quoteId) ||
        quoteId <= 0 ||
        !['accepted', 'rejected'].includes(decision)
    ) {
        throw new Error('A valid quote ID and decision are required.');
    }

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        // ---------------------------------------------------------
        // Find the request associated with this quote.
        // ---------------------------------------------------------

        const [quoteLookup] = await conn.execute(`
            SELECT request_id
            FROM Quotes
            WHERE quote_id = ?
        `, [quoteId]);

        if (!quoteLookup.length) {
            throw new Error('Quote not found.');
        }

        const requestId = quoteLookup[0].request_id;

        // ---------------------------------------------------------
        // Lock the request to prevent simultaneous decisions.
        // ---------------------------------------------------------

        const [requestRows] = await conn.execute(`
            SELECT request_id, status
            FROM ProjectRequests
            WHERE request_id = ?
            FOR UPDATE
        `, [requestId]);

        if (!requestRows.length) {
            throw new Error('Project request not found.');
        }

        const request = requestRows[0];

        // ---------------------------------------------------------
        // Retrieve the quote, client snapshot, and installation dates.
        // ---------------------------------------------------------

        const [quoteRows] = await conn.execute(`
            SELECT
                q.quote_id,
                q.request_id,
                q.version_number,
                q.total_quoted_price,
                q.proposed_install_date,
                q.proposed_install_end_date,

                COALESCE(
                    (
                        SELECT qe.event_type
                        FROM QuoteEvents qe
                        WHERE qe.quote_id = q.quote_id
                        ORDER BY qe.event_id DESC
                        LIMIT 1
                    ),
                    q.status
                ) AS current_status,

                pr.client_id,
                pr.service_address,

                c.first_name AS client_first_name_snapshot,
                c.last_name AS client_last_name_snapshot,
                c.address AS client_address_snapshot,
                c.phone AS client_phone_snapshot,
                c.email AS client_email_snapshot

            FROM Quotes q

            JOIN ProjectRequests pr
                ON q.request_id = pr.request_id

            JOIN Clients c
                ON pr.client_id = c.client_id

            WHERE q.quote_id = ?
              AND q.request_id = ?

            FOR UPDATE
        `, [quoteId, requestId]);

        if (!quoteRows.length) {
            throw new Error('Quote not found.');
        }

        const quote = quoteRows[0];

        // ---------------------------------------------------------
        // Preserve idempotent behavior if the same quote was
        // already accepted and its order was already generated.
        // ---------------------------------------------------------

        if (decision === 'accepted') {
            const [existingOrders] = await conn.execute(`
                SELECT order_id, accepted_quote_id
                FROM Orders
                WHERE request_id = ?
            `, [requestId]);

            if (existingOrders.length > 0) {
                if (
                    Number(existingOrders[0].accepted_quote_id) === quoteId &&
                    quote.current_status === 'accepted'
                ) {
                    await conn.commit();

                    return {
                        quote_id: quoteId,
                        request_id: requestId,
                        order_id: existingOrders[0].order_id,
                        status: 'accepted',
                        message: 'This quote already has an associated order.'
                    };
                }

                throw new Error(
                    'An order already exists for this project request.'
                );
            }
        }

        // ---------------------------------------------------------
        // Confirm that the request is still open.
        // ---------------------------------------------------------

        if (!['pending', 'quoted'].includes(request.status)) {
            throw new Error(
                'This project request is already closed.'
            );
        }

        // ---------------------------------------------------------
        // Only the latest sent quote can receive a decision.
        // ---------------------------------------------------------

        const [latestVersionRows] = await conn.execute(`
            SELECT MAX(version_number) AS latest_version
            FROM Quotes
            WHERE request_id = ?
        `, [requestId]);

        const latestVersion = Number(
            latestVersionRows[0].latest_version
        );

        if (Number(quote.version_number) !== latestVersion) {
            throw new Error(
                'Only the latest quote version can receive a decision.'
            );
        }

        if (quote.current_status !== 'sent') {
            throw new Error(
                'This quote is no longer available for a decision.'
            );
        }

        // ---------------------------------------------------------
        // Find other active quote versions.
        // ---------------------------------------------------------

        const [otherQuotes] = await conn.execute(`
            SELECT
                q.quote_id,
                q.version_number,

                COALESCE(
                    (
                        SELECT qe.event_type
                        FROM QuoteEvents qe
                        WHERE qe.quote_id = q.quote_id
                        ORDER BY qe.event_id DESC
                        LIMIT 1
                    ),
                    q.status
                ) AS current_status

            FROM Quotes q

            WHERE q.request_id = ?
              AND q.quote_id <> ?
        `, [requestId, quoteId]);

        // =========================================================
        // ACCEPT QUOTE AND GENERATE SERVICE ORDER
        // =========================================================

        if (decision === 'accepted') {

            // -----------------------------------------------------
            // Validate the accepted quote's scheduled installation.
            // -----------------------------------------------------

            const scheduledDate = quote.proposed_install_date;

            if (!scheduledDate) {
                throw new Error(
                    'An installation date must be assigned before the quote is accepted.'
                );
            }

            // -----------------------------------------------------
            // Append an acceptance event for the selected quote.
            // -----------------------------------------------------

            await conn.execute(`
                INSERT INTO QuoteEvents (
                    request_id,
                    quote_id,
                    actor,
                    event_type,
                    event_note
                )
                VALUES (?, ?, 'client', 'accepted', ?)
            `, [
                requestId,
                quoteId,
                `Client accepted quote version ${quote.version_number}.`
            ]);

            // -----------------------------------------------------
            // Append superseded events for other active versions.
            // Historical Quotes rows are not modified.
            // -----------------------------------------------------

            for (const otherQuote of otherQuotes) {
                if (
                    ['sent', 'countered'].includes(
                        otherQuote.current_status
                    )
                ) {
                    await conn.execute(`
                        INSERT INTO QuoteEvents (
                            request_id,
                            quote_id,
                            actor,
                            event_type,
                            event_note
                        )
                        VALUES (?, ?, 'system', 'superseded', ?)
                    `, [
                        requestId,
                        otherQuote.quote_id,
                        `Superseded because quote version ${quote.version_number} was accepted.`
                    ]);
                }
            }

            // -----------------------------------------------------
            // Update the project request's current status.
            // -----------------------------------------------------

            await conn.execute(`
                UPDATE ProjectRequests
                SET status = 'accepted'
                WHERE request_id = ?
            `, [requestId]);

            // -----------------------------------------------------
            // Generate the service order.
            // Preserve client details and the accepted quote snapshot.
            // -----------------------------------------------------

            const [orderResult] = await conn.execute(`
                INSERT INTO Orders (
                    request_id,
                    accepted_quote_id,
                    accepted_quote_version,

                    client_id,
                    client_first_name_snapshot,
                    client_last_name_snapshot,
                    client_address_snapshot,
                    client_phone_snapshot,
                    client_email_snapshot,

                    service_address,
                    agreed_price,

                    scheduled_install_date,
                    scheduled_install_end_date,

                    status
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled')
            `, [
                requestId,
                quoteId,
                quote.version_number,

                quote.client_id,
                quote.client_first_name_snapshot,
                quote.client_last_name_snapshot,
                quote.client_address_snapshot,
                quote.client_phone_snapshot,
                quote.client_email_snapshot,

                quote.service_address,
                quote.total_quoted_price,

                scheduledDate,
                quote.proposed_install_end_date
            ]);

            const orderId = orderResult.insertId;

            
            // -----------------------------------------------------
            // Copy the accepted quote's material line items.
            // Preserve each quote item's room, product, quantity,
            // and unit price separately.
            // -----------------------------------------------------

            await conn.execute(`
                INSERT INTO OrderMaterials (
                    order_id,
                    quote_item_id,
                    room_id,
                    product_id,
                    estimated_quantity,
                    actual_quantity_used,
                    unit_price
                )
                SELECT
                    ?,
                    qi.item_id,
                    qi.room_id,
                    qi.product_id,
                    qi.quantity,
                    NULL,
                    qi.unit_cost

                FROM QuoteItems qi

                WHERE qi.quote_id = ?
                  AND qi.item_type = 'material'
                  AND qi.product_id IS NOT NULL
            `, [orderId, quoteId]);

            // -----------------------------------------------------
            // Fill in any request rooms that do not already have
            // a copied material row in the generated order.
            //
            // Existing accepted quote materials are preserved.
            // Only missing rooms receive fallback materials.
            // -----------------------------------------------------

            await conn.execute(`
                INSERT INTO OrderMaterials (
                    order_id,
                    quote_item_id,
                    room_id,
                    product_id,
                    estimated_quantity,
                    actual_quantity_used,
                    unit_price
                )
                SELECT
                    ?,
                    NULL,
                    rr.room_id,
                    rr.product_id,

                    CASE
                        WHEN fp.pricing_unit = 'sq. ft.' THEN
                            ROUND(
                                rr.square_footage *
                                (1 + q.waste_percentage / 100),
                                2
                            )

                        WHEN fp.pricing_unit = 'box' THEN
                            CEIL(
                                (
                                    rr.square_footage *
                                    (1 + q.waste_percentage / 100)
                                ) / NULLIF(fp.sqft_per_box, 0)
                            )

                        WHEN fp.pricing_unit = 'piece' THEN
                            CEIL(
                                (
                                    rr.square_footage *
                                    (1 + q.waste_percentage / 100)
                                ) / NULLIF(fp.sqft_per_piece, 0)
                            )
                    END,

                    NULL,
                    fp.unit_price

                FROM RequestRooms rr

                JOIN FlooringProducts fp
                    ON rr.product_id = fp.product_id

                JOIN Quotes q
                    ON q.quote_id = ?

                WHERE rr.request_id = ?
                  AND rr.product_id IS NOT NULL

                  AND NOT EXISTS (
                      SELECT 1
                      FROM OrderMaterials om
                      WHERE om.order_id = ?
                        AND om.room_id = rr.room_id
                  )

            `, [orderId, quoteId, requestId, orderId]);


            // -----------------------------------------------------
            // Preserve the client's acceptance in negotiation history.
            // -----------------------------------------------------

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
                requestId,
                quoteId,
                `Client accepted quote version ${quote.version_number}. Order #${orderId} was generated.`
            ]);

            await conn.commit();

            return {
                quote_id: quoteId,
                request_id: requestId,
                order_id: orderId,
                status: 'accepted',
                message: 'Quote accepted and flooring order generated.'
            };
        }

        // =========================================================
        // REJECT QUOTE / PROJECT REQUEST
        // =========================================================

        await conn.execute(`
            INSERT INTO QuoteEvents (
                request_id,
                quote_id,
                actor,
                event_type,
                event_note
            )
            VALUES (?, ?, 'client', 'rejected', ?)
        `, [
            requestId,
            quoteId,
            `Client rejected quote version ${quote.version_number}.`
        ]);

        // ---------------------------------------------------------
        // Append superseded events for any other active versions.
        // ---------------------------------------------------------

        for (const otherQuote of otherQuotes) {
            if (
                ['sent', 'countered'].includes(
                    otherQuote.current_status
                )
            ) {
                await conn.execute(`
                    INSERT INTO QuoteEvents (
                        request_id,
                        quote_id,
                        actor,
                        event_type,
                        event_note
                    )
                    VALUES (?, ?, 'system', 'superseded', ?)
                `, [
                    requestId,
                    otherQuote.quote_id,
                    'Superseded because the project request was rejected.'
                ]);
            }
        }

        // ---------------------------------------------------------
        // Update the current project request status.
        // ---------------------------------------------------------

        await conn.execute(`
            UPDATE ProjectRequests
            SET status = 'rejected'
            WHERE request_id = ?
        `, [requestId]);

        // ---------------------------------------------------------
        // Preserve the client's rejection in negotiation history.
        // ---------------------------------------------------------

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
            requestId,
            quoteId,
            `Client rejected quote version ${quote.version_number}.`
        ]);

        await conn.commit();

        return {
            quote_id: quoteId,
            request_id: requestId,
            status: 'rejected',
            message: 'Quote rejected and project request closed.'
        };

    } catch (err) {
        await conn.rollback();
        throw err;

    } finally {
        conn.release();
    }
}

// Cancel a project request and retain the existing quote/message history.
async cancelNegotiation(requestId, cancellationNote = '') {
    const parsedRequestId = Number(requestId);

    if (!Number.isInteger(parsedRequestId) || parsedRequestId <= 0) {
        throw new Error('Invalid project request ID.');
    }

    const note = String(cancellationNote || '').trim();

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [requests] = await conn.execute(`
            SELECT request_id, status
            FROM ProjectRequests
            WHERE request_id = ?
            FOR UPDATE
        `, [parsedRequestId]);

        if (!requests.length) {
            throw new Error('Project request not found.');
        }

        if (!['pending', 'quoted'].includes(requests[0].status)) {
            throw new Error(
                'This project request has already been finalized.'
            );
        }

        const [quotes] = await conn.execute(`
            SELECT
                q.quote_id,
                q.version_number,
                COALESCE(
                    (
                        SELECT qe.event_type
                        FROM QuoteEvents qe
                        WHERE qe.quote_id = q.quote_id
                        ORDER BY qe.event_id DESC
                        LIMIT 1
                    ),
                    q.status
                ) AS current_status
            FROM Quotes q
            WHERE q.request_id = ?
        `, [parsedRequestId]);

        // Append cancellation events for active quote versions.
        for (const quote of quotes) {
            if (['sent', 'countered'].includes(quote.current_status)) {
                await conn.execute(`
                    INSERT INTO QuoteEvents (
                        request_id,
                        quote_id,
                        actor,
                        event_type,
                        event_note
                    )
                    VALUES (?, ?, 'client', 'canceled', ?)
                `, [
                    parsedRequestId,
                    quote.quote_id,
                    note || 'The client canceled the project request.'
                ]);
            }
        }

        // Update only the current request status.
        await conn.execute(`
            UPDATE ProjectRequests
            SET status = 'canceled'
            WHERE request_id = ?
        `, [parsedRequestId]);

        // Preserve the cancellation in the negotiation conversation.
        await conn.execute(`
            INSERT INTO NegotiationMessages (
                request_id,
                quote_id,
                sender,
                message_text
            )
            VALUES (?, NULL, 'client', ?)
        `, [
            parsedRequestId,
            note || 'The client canceled the project request.'
        ]);

        await conn.commit();

        return {
            request_id: parsedRequestId,
            status: 'canceled',
            message: 'Project request canceled.'
        };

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
            o.accepted_quote_version,

            o.client_id,
            o.client_first_name_snapshot,
            o.client_last_name_snapshot,
            CONCAT(
                o.client_first_name_snapshot,
                ' ',
                o.client_last_name_snapshot
            ) AS client_name,

            o.client_address_snapshot,
            o.client_phone_snapshot,
            o.client_email_snapshot AS email,

            o.service_address,
            o.agreed_price,

            o.scheduled_install_date,
            o.scheduled_install_end_date,

            o.actual_install_date,
            o.completion_date,
            o.completion_notes,
            o.status,

            COALESCE(r.room_count, 0) AS room_count,
            COALESCE(r.total_sqft, 0) AS total_requested_sqft

        FROM Orders o

        LEFT JOIN (
            SELECT
                request_id,
                COUNT(*) AS room_count,
                SUM(square_footage) AS total_sqft
            FROM RequestRooms
            GROUP BY request_id
        ) r
            ON o.request_id = r.request_id

        ORDER BY o.order_id DESC
    `);

    return rows;
}



async getOrderDetails(orderId) {
    const parsedOrderId = Number(orderId);

    if (!Number.isInteger(parsedOrderId) || parsedOrderId <= 0) {
        throw new Error('Invalid order ID.');
    }

    // Retrieve the order and accepted quote information.
    const [orderRows] = await pool.execute(`
        SELECT
            o.*,

            q.waste_percentage,
            q.estimated_material_cost,
            q.estimated_labor_cost,
            q.other_charges_discounts,
            q.total_quoted_price,
            q.proposed_install_date,
            q.proposed_install_end_date,
            q.note AS quote_note

        FROM Orders o

        JOIN Quotes q
            ON o.accepted_quote_id = q.quote_id

        WHERE o.order_id = ?
    `, [parsedOrderId]);

    if (orderRows.length === 0) {
        return null;
    }

    const order = orderRows[0];

    // Retrieve every room/area from the original project request.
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
            fp.product_name,
            fp.pricing_unit

        FROM RequestRooms rr

        LEFT JOIN FlooringProducts fp
            ON rr.product_id = fp.product_id

        WHERE rr.request_id = ?

        ORDER BY rr.room_id
    `, [order.request_id]);

    // Retrieve the complete accepted quote snapshot.
    const [quoteItems] = await pool.execute(`
        SELECT
            qi.*,
            rr.room_name,
            fp.product_name,
            fp.pricing_unit

        FROM QuoteItems qi

        LEFT JOIN RequestRooms rr
            ON qi.room_id = rr.room_id

        LEFT JOIN FlooringProducts fp
            ON qi.product_id = fp.product_id

        WHERE qi.quote_id = ?

        ORDER BY qi.item_id
    `, [order.accepted_quote_id]);

    // Retrieve expected and actual material quantities,
    // preserving their individual room associations.
    const [materials] = await pool.execute(`
        SELECT
            om.order_material_id,
            om.order_id,
            om.quote_item_id,
            om.room_id,
            rr.room_name,

            om.product_id,
            fp.product_name,
            fp.category,
            fp.pricing_unit,

            qi.description,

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

        LEFT JOIN RequestRooms rr
            ON om.room_id = rr.room_id

        LEFT JOIN QuoteItems qi
            ON om.quote_item_id = qi.item_id

        WHERE om.order_id = ?

        ORDER BY om.room_id, fp.product_name
    `, [parsedOrderId]);

    return {
        order,

        acceptedQuote: {
            quote_id: order.accepted_quote_id,
            version_number: order.accepted_quote_version,
            waste_percentage: order.waste_percentage,
            estimated_material_cost: order.estimated_material_cost,
            estimated_labor_cost: order.estimated_labor_cost,
            other_charges_discounts: order.other_charges_discounts,
            total_quoted_price: order.total_quoted_price,
            proposed_install_date: order.proposed_install_date,
            proposed_install_end_date: order.proposed_install_end_date,
            note: order.quote_note,
            items: quoteItems
        },

        rooms,
        materials
    };
}



async updateOrderInstallation(orderId, data) {
    const parsedOrderId = Number(orderId);

    if (!Number.isInteger(parsedOrderId) || parsedOrderId <= 0) {
        throw new Error('Invalid order ID.');
    }

    const allowedStatuses = [
        'scheduled',
        'in progress',
        'completed',
        'canceled'
    ];

    // Convert a JavaScript Date or date string to YYYY-MM-DD.
    const toSqlDate = (value, fieldName) => {
        if (value === null || value === undefined || value === '') {
            return null;
        }

        let dateString;

        if (value instanceof Date) {
            if (Number.isNaN(value.getTime())) {
                throw new Error(`${fieldName} is invalid.`);
            }

            const year = value.getFullYear();
            const month = String(value.getMonth() + 1).padStart(2, '0');
            const day = String(value.getDate()).padStart(2, '0');

            dateString = `${year}-${month}-${day}`;
        } else {
            dateString = String(value).trim().slice(0, 10);
        }

        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
            throw new Error(`${fieldName} must be a valid YYYY-MM-DD date.`);
        }

        const [year, month, day] = dateString.split('-').map(Number);
        const parsed = new Date(year, month - 1, day);

        if (
            parsed.getFullYear() !== year ||
            parsed.getMonth() !== month - 1 ||
            parsed.getDate() !== day
        ) {
            throw new Error(`${fieldName} is not a valid calendar date.`);
        }

        return dateString;
    };

    const hasOwn = (object, property) =>
        Object.prototype.hasOwnProperty.call(object, property);

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        // Lock the order while its installation information is updated.
        const [orderRows] = await conn.execute(`
            SELECT *
            FROM Orders
            WHERE order_id = ?
            FOR UPDATE
        `, [parsedOrderId]);

        if (orderRows.length === 0) {
            throw new Error('Order not found.');
        }

        const existingOrder = orderRows[0];

        // Normalize the status to match the database ENUM values.
        const incomingStatus = hasOwn(data, 'status')
            ? String(data.status).trim().toLowerCase().replace(/_/g, ' ')
            : existingOrder.status;

        if (!allowedStatuses.includes(incomingStatus)) {
            throw new Error('Invalid order status.');
        }

        // Preserve existing dates unless replacements are provided.
        const actualInstallDate = toSqlDate(
            hasOwn(data, 'actual_install_date')
                ? data.actual_install_date
                : existingOrder.actual_install_date,
            'Actual installation date'
        );

        const completionDate = toSqlDate(
            hasOwn(data, 'completion_date')
                ? data.completion_date
                : existingOrder.completion_date,
            'Completion date'
        );

        const completionNotes = hasOwn(data, 'completion_notes')
            ? (
                data.completion_notes === null
                    ? null
                    : String(data.completion_notes).trim() || null
            )
            : existingOrder.completion_notes;

        if (
            actualInstallDate &&
            completionDate &&
            completionDate < actualInstallDate
        ) {
            throw new Error(
                'Completion date cannot be before the actual installation date.'
            );
        }

        if (incomingStatus === 'completed') {
            if (!actualInstallDate || !completionDate) {
                throw new Error(
                    'Actual installation date and completion date are required to complete an order.'
                );
            }
        }

        // Update submitted actual material quantities.
        if (hasOwn(data, 'materials')) {
            if (!Array.isArray(data.materials)) {
                throw new Error('Materials must be provided as an array.');
            }

            const processedMaterialIds = new Set();

            for (const material of data.materials) {
                const orderMaterialId = Number(
                    material.order_material_id
                );

                const quantity = Number(
                    material.actual_quantity_used
                );

                if (
                    !Number.isInteger(orderMaterialId) ||
                    orderMaterialId <= 0
                ) {
                    throw new Error(
                        'Every material entry requires a valid order_material_id.'
                    );
                }

                if (
                    material.actual_quantity_used === null ||
                    material.actual_quantity_used === undefined ||
                    material.actual_quantity_used === ''
                ) {
                    continue;
                }

                if (
                    !Number.isFinite(quantity) ||
                    quantity < 0
                ) {
                    throw new Error(
                        'Actual material quantities must be valid non-negative numbers.'
                    );
                }

                if (processedMaterialIds.has(orderMaterialId)) {
                    throw new Error(
                        'The same order material cannot be submitted more than once.'
                    );
                }

                processedMaterialIds.add(orderMaterialId);

                // Confirm that this material belongs to this order.
                const [materialRows] = await conn.execute(`
                    SELECT order_material_id
                    FROM OrderMaterials
                    WHERE order_material_id = ?
                      AND order_id = ?
                    FOR UPDATE
                `, [orderMaterialId, parsedOrderId]);

                if (materialRows.length === 0) {
                    throw new Error(
                        `Order material ${orderMaterialId} was not found on this order.`
                    );
                }

                await conn.execute(`
                    UPDATE OrderMaterials
                    SET actual_quantity_used = ?
                    WHERE order_material_id = ?
                      AND order_id = ?
                `, [
                    quantity,
                    orderMaterialId,
                    parsedOrderId
                ]);
            }
        }

        // Do not allow completion while any expected material
        // is missing its actual quantity.
        if (incomingStatus === 'completed') {
            const [missingMaterials] = await conn.execute(`
                SELECT COUNT(*) AS missing_count
                FROM OrderMaterials
                WHERE order_id = ?
                  AND actual_quantity_used IS NULL
            `, [parsedOrderId]);

            if (Number(missingMaterials[0].missing_count) > 0) {
                throw new Error(
                    'Record the actual quantity used for every order material before completing the order.'
                );
            }
        }

        // Save the order's latest installation information.
        await conn.execute(`
            UPDATE Orders
            SET
                status = ?,
                actual_install_date = ?,
                completion_date = ?,
                completion_notes = ?
            WHERE order_id = ?
        `, [
            incomingStatus,
            actualInstallDate,
            completionDate,
            completionNotes,
            parsedOrderId
        ]);

        await conn.commit();

        return {
            order_id: parsedOrderId,
            status: incomingStatus,
            actual_install_date: actualInstallDate,
            completion_date: completionDate,
            completion_notes: completionNotes,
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
// ISSUE #10: APPEND-ONLY BILLING, DISPUTES & SIMULATED PAYMENTS
// =====================================================================

// ------------------------------------------------------------
// Normalize and validate adjustment line items.
// Discounts and credits are stored as negative amounts.
// ------------------------------------------------------------

normalizeBillAdjustmentItems(items) {
    if (!Array.isArray(items)) {
        throw new Error('Bill adjustments must be provided as an array.');
    }

    if (items.length > 100) {
        throw new Error('A bill cannot contain more than 100 adjustments.');
    }

    const allowedTypes = [
        'extra_material',
        'subfloor_repair',
        'extra_labor',
        'upgrade',
        'discount',
        'credit',
        'other'
    ];

    return items.map(item => {
        const itemType = String(item.item_type || '').trim();
        const description = String(item.description || '').trim();

        const quantity = Number(item.quantity ?? 1);
        let unitPrice = Number(item.unit_price ?? item.amount);

        if (!allowedTypes.includes(itemType)) {
            throw new Error(`Invalid bill adjustment type: ${itemType}`);
        }

        if (!description || description.length > 255) {
            throw new Error(
                'Every bill adjustment needs a description of 1-255 characters.'
            );
        }

        if (!Number.isFinite(quantity) || quantity <= 0) {
            throw new Error(`Invalid quantity for "${description}".`);
        }

        if (!Number.isFinite(unitPrice)) {
            throw new Error(`Invalid unit price for "${description}".`);
        }

        // Discounts and credits reduce the bill.
        if (['discount', 'credit'].includes(itemType)) {
            unitPrice = -Math.abs(unitPrice);
        } else if (unitPrice < 0) {
            throw new Error(
                'Only discounts and credits can have negative unit prices.'
            );
        }

        return {
            item_type: itemType,
            description,
            quantity,
            unit_price: roundMoney(unitPrice),
            line_total: roundMoney(quantity * unitPrice)
        };
    });
}


// ------------------------------------------------------------
// Insert one complete bill version and its line items.
// This method does not modify any previous bill.
// ------------------------------------------------------------

async insertBillVersion(conn, data) {
    const orderId = Number(data.order_id);
    const baseAmount = roundMoney(Number(data.base_amount));

    if (!Number.isFinite(baseAmount) || baseAmount < 0) {
        throw new Error('Invalid bill base amount.');
    }

    const adjustments = this.normalizeBillAdjustmentItems(
        data.adjustment_items || []
    );

    const adjustmentsAmount = roundMoney(
        adjustments.reduce((sum, item) => sum + item.line_total, 0)
    );

    const totalAmount = roundMoney(baseAmount + adjustmentsAmount);

    if (totalAmount < 0) {
        throw new Error('The final bill cannot be negative.');
    }

    const adjustmentReason =
        String(data.adjustment_reason || '').trim() || null;

    const [billResult] = await conn.execute(`
        INSERT INTO Bills (
            order_id,
            version_number,
            base_amount,
            adjustments_amount,
            total_amount,
            adjustment_reason
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `, [
        orderId,
        data.version_number,
        baseAmount,
        adjustmentsAmount,
        totalAmount,
        adjustmentReason
    ]);

    const billId = billResult.insertId;

    // Insert the original agreed project price.
    await conn.execute(`
        INSERT INTO BillItems (
            bill_id,
            item_type,
            description,
            quantity,
            unit_price,
            line_total
        )
        VALUES (?, 'base', ?, 1, ?, ?)
    `, [
        billId,
        'Agreed project price',
        baseAmount,
        baseAmount
    ]);

    // Insert each adjustment as its own permanent line item.
    for (const item of adjustments) {
        await conn.execute(`
            INSERT INTO BillItems (
                bill_id,
                item_type,
                description,
                quantity,
                unit_price,
                line_total
            )
            VALUES (?, ?, ?, ?, ?, ?)
        `, [
            billId,
            item.item_type,
            item.description,
            item.quantity,
            item.unit_price,
            item.line_total
        ]);
    }

    return {
        bill_id: billId,
        order_id: orderId,
        version_number: Number(data.version_number),
        base_amount: baseAmount,
        adjustments_amount: adjustmentsAmount,
        total_amount: totalAmount,
        adjustment_reason: adjustmentReason
    };
}


// ------------------------------------------------------------
// Append an event to the billing audit trail.
// ------------------------------------------------------------

async insertBillEvent(conn, billId, actor, eventType, note = null) {
    await conn.execute(`
        INSERT INTO BillEvents (
            bill_id,
            actor,
            event_type,
            event_note
        )
        VALUES (?, ?, ?, ?)
    `, [
        billId,
        actor,
        eventType,
        note
    ]);
}


// ------------------------------------------------------------
// Calculate a bill's current status from events and payments.
// Bills themselves are never updated.
// ------------------------------------------------------------

async getBillStatus(billId, executor = pool) {
    const [rows] = await executor.execute(`
        SELECT ${BILL_STATUS_SQL} AS status
        FROM Bills b
        WHERE b.bill_id = ?
    `, [billId]);

    return rows[0]?.status || null;
}


// ------------------------------------------------------------
// Generate the first bill for a completed order.
// ------------------------------------------------------------

async createBill(orderId, data = {}) {
    const parsedOrderId = Number(orderId);

    if (!Number.isInteger(parsedOrderId) || parsedOrderId <= 0) {
        throw new Error('Invalid order ID.');
    }

    const adjustmentItems = this.normalizeBillAdjustmentItems(
        data.adjustment_items || data.line_items || []
    );

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [orders] = await conn.execute(`
            SELECT *
            FROM Orders
            WHERE order_id = ?
            FOR UPDATE
        `, [parsedOrderId]);

        if (!orders.length) {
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
        `, [parsedOrderId]);

        if (existingBills.length) {
            throw new Error(
                'A bill already exists. Use the revised bill operation instead.'
            );
        }

        // The base price comes from the accepted order.
        // Do not trust a browser-supplied base amount.
        const baseAmount = Number(order.agreed_price);

        const bill = await this.insertBillVersion(conn, {
            order_id: parsedOrderId,
            version_number: 1,
            base_amount: baseAmount,
            adjustment_items: adjustmentItems,
            adjustment_reason: data.adjustment_reason || data.notes
        });

        await this.insertBillEvent(
            conn,
            bill.bill_id,
            'contractor',
            'issued',
            'Initial final bill issued.'
        );

        await conn.commit();

        return {
            ...bill,
            status: 'unpaid'
        };

    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}


// ------------------------------------------------------------
// Retrieve the latest bill version for each order.
// ------------------------------------------------------------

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

            ${BILL_STATUS_SQL} AS status,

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


// ------------------------------------------------------------
// Retrieve every version of every bill for one order,
// including its items, events, disputes, responses, and payments.
// ------------------------------------------------------------

async getBillHistory(orderId) {
    const parsedOrderId = Number(orderId);

    if (!Number.isInteger(parsedOrderId) || parsedOrderId <= 0) {
        throw new Error('Invalid order ID.');
    }

    const [bills] = await pool.execute(`
        SELECT
            b.*,
            ${BILL_STATUS_SQL} AS status
        FROM Bills b
        WHERE b.order_id = ?
        ORDER BY b.version_number ASC
    `, [parsedOrderId]);

    for (const bill of bills) {
        const [items] = await pool.execute(`
            SELECT *
            FROM BillItems
            WHERE bill_id = ?
            ORDER BY bill_item_id ASC
        `, [bill.bill_id]);

        const [events] = await pool.execute(`
            SELECT *
            FROM BillEvents
            WHERE bill_id = ?
            ORDER BY event_id ASC
        `, [bill.bill_id]);

        const [payments] = await pool.execute(`
            SELECT *
            FROM Payments
            WHERE bill_id = ?
            ORDER BY created_at ASC, payment_id ASC
        `, [bill.bill_id]);

        const [disputes] = await pool.execute(`
            SELECT *
            FROM BillDisputes
            WHERE bill_id = ?
            ORDER BY created_at ASC, dispute_id ASC
        `, [bill.bill_id]);

        for (const dispute of disputes) {
            const [responses] = await pool.execute(`
                SELECT *
                FROM BillDisputeResponses
                WHERE dispute_id = ?
                ORDER BY created_at ASC, response_id ASC
            `, [dispute.dispute_id]);

            dispute.responses = responses;
        }

        bill.items = items;
        bill.events = events;
        bill.payments = payments;
        bill.disputes = disputes;
    }

    return bills;
}


// ------------------------------------------------------------
// Retrieve all bill versions belonging to a client.
// ------------------------------------------------------------

async getClientBills(clientId) {
    const parsedClientId = Number(clientId);

    if (!Number.isInteger(parsedClientId) || parsedClientId <= 0) {
        throw new Error('Invalid client ID.');
    }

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

            ${BILL_STATUS_SQL} AS status

        FROM Bills b

        JOIN Orders o
            ON b.order_id = o.order_id

        WHERE o.client_id = ?

        ORDER BY b.generated_at DESC, b.version_number DESC
    `, [parsedClientId]);

    return rows;
}


// ------------------------------------------------------------
// Create a revised bill as a new version.
// Historical bill rows and line items are never modified.
// ------------------------------------------------------------

async reviseBill(billId, data = {}) {
    const parsedBillId = Number(billId);

    if (!Number.isInteger(parsedBillId) || parsedBillId <= 0) {
        throw new Error('Invalid bill ID.');
    }

    const hasNewAdjustments =
        Array.isArray(data.adjustment_items) ||
        Array.isArray(data.line_items);

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [billRows] = await conn.execute(`
            SELECT *
            FROM Bills
            WHERE bill_id = ?
            FOR UPDATE
        `, [parsedBillId]);

        if (!billRows.length) {
            throw new Error('Bill not found.');
        }

        const oldBill = billRows[0];

        const [orders] = await conn.execute(`
            SELECT order_id, status
            FROM Orders
            WHERE order_id = ?
            FOR UPDATE
        `, [oldBill.order_id]);

        if (!orders.length) {
            throw new Error('Associated order not found.');
        }

        if (orders[0].status !== 'completed') {
            throw new Error('Only completed orders can have revised bills.');
        }

        const [latestRows] = await conn.execute(`
            SELECT bill_id, version_number
            FROM Bills
            WHERE order_id = ?
            ORDER BY version_number DESC
            LIMIT 1
            FOR UPDATE
        `, [oldBill.order_id]);

        if (Number(latestRows[0].bill_id) !== parsedBillId) {
            throw new Error('Only the latest bill version can be revised.');
        }

        const currentStatus = await this.getBillStatus(parsedBillId, conn);

        if (['paid', 'revised'].includes(currentStatus)) {
            throw new Error('This bill cannot be revised.');
        }

        let adjustmentItems;

        if (hasNewAdjustments) {
            adjustmentItems = this.normalizeBillAdjustmentItems(
                data.adjustment_items || data.line_items
            );
        } else {
            // Preserve existing adjustments when no replacement list is sent.
            const [existingItems] = await conn.execute(`
                SELECT item_type, description, quantity, unit_price
                FROM BillItems
                WHERE bill_id = ?
                  AND item_type <> 'base'
                ORDER BY bill_item_id ASC
            `, [parsedBillId]);

            adjustmentItems =
                this.normalizeBillAdjustmentItems(existingItems);
        }

        const newVersion = Number(latestRows[0].version_number) + 1;

        const newBill = await this.insertBillVersion(conn, {
            order_id: oldBill.order_id,
            version_number: newVersion,
            base_amount: Number(oldBill.base_amount),
            adjustment_items: adjustmentItems,
            adjustment_reason:
                data.adjustment_reason ||
                data.notes ||
                'Revised bill.'
        });

        // Append an event to the old version instead of updating it.
        await this.insertBillEvent(
            conn,
            parsedBillId,
            'contractor',
            'revised',
            `Superseded by bill version ${newVersion}.`
        );

        await this.insertBillEvent(
            conn,
            newBill.bill_id,
            'contractor',
            'issued',
            `Revised bill version ${newVersion} issued.`
        );

        await conn.commit();

        return {
            ...newBill,
            status: 'unpaid'
        };

    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}


// ------------------------------------------------------------
// Client submits a formal dispute against the latest bill.
// ------------------------------------------------------------

async createBillDispute(data) {
    const billId = Number(data.bill_id);
    const clientId = Number(data.client_id);
    const reason = String(data.dispute_reason || '').trim();

    if (!Number.isInteger(billId) || billId <= 0) {
        throw new Error('A valid bill ID is required.');
    }

    if (!Number.isInteger(clientId) || clientId <= 0) {
        throw new Error('A valid client ID is required.');
    }

    if (!reason) {
        throw new Error('Please provide an explanation for the dispute.');
    }

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [billRows] = await conn.execute(`
            SELECT
                b.bill_id,
                b.order_id,
                b.version_number,
                o.client_id
            FROM Bills b
            JOIN Orders o
                ON b.order_id = o.order_id
            WHERE b.bill_id = ?
            FOR UPDATE
        `, [billId]);

        if (!billRows.length) {
            throw new Error('Bill not found.');
        }

        const bill = billRows[0];

        if (Number(bill.client_id) !== clientId) {
            throw new Error('This bill does not belong to this client.');
        }

        const [latestRows] = await conn.execute(`
            SELECT bill_id
            FROM Bills
            WHERE order_id = ?
            ORDER BY version_number DESC
            LIMIT 1
            FOR UPDATE
        `, [bill.order_id]);

        if (Number(latestRows[0].bill_id) !== billId) {
            throw new Error('Only the latest bill version can be disputed.');
        }

        const currentStatus = await this.getBillStatus(billId, conn);

        if (currentStatus !== 'unpaid') {
            throw new Error('Only unpaid bills can be disputed.');
        }

        const [result] = await conn.execute(`
            INSERT INTO BillDisputes (
                bill_id,
                client_id,
                dispute_reason
            )
            VALUES (?, ?, ?)
        `, [
            billId,
            clientId,
            reason
        ]);

        await this.insertBillEvent(
            conn,
            billId,
            'client',
            'disputed',
            reason
        );

        await conn.commit();

        return {
            dispute_id: result.insertId,
            bill_id: billId,
            message: 'Bill dispute submitted successfully.'
        };

    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}


// ------------------------------------------------------------
// Retrieve all disputes and their complete response histories.
// ------------------------------------------------------------

async getBillDisputes() {
    const [rows] = await pool.execute(`
        SELECT
            d.dispute_id,
            d.bill_id,
            d.client_id,
            d.dispute_reason,
            d.created_at,

            b.order_id,
            b.version_number,
            b.total_amount,

            CONCAT(c.first_name, ' ', c.last_name) AS client_name

        FROM BillDisputes d

        JOIN Bills b
            ON d.bill_id = b.bill_id

        JOIN Clients c
            ON d.client_id = c.client_id

        ORDER BY d.created_at DESC
    `);

    for (const dispute of rows) {
        const [responses] = await pool.execute(`
            SELECT *
            FROM BillDisputeResponses
            WHERE dispute_id = ?
            ORDER BY created_at ASC, response_id ASC
        `, [dispute.dispute_id]);

        dispute.responses = responses;
    }

    return rows;
}


// ------------------------------------------------------------
// Anna responds to a dispute.
//
// Supported response types:
// explanation
// discount
// credit
// revised_bill
//
// Every response gets its own BillDisputeResponses row.
// Discounts, credits, and revised bills create a new bill version.
// ------------------------------------------------------------

async respondToBillDispute(disputeId, responseData) {
    const parsedDisputeId = Number(disputeId);

    if (!Number.isInteger(parsedDisputeId) || parsedDisputeId <= 0) {
        throw new Error('Invalid dispute ID.');
    }

    const payload = typeof responseData === 'string'
        ? { response_text: responseData }
        : (responseData || {});

    const responseText = String(
        payload.response_text ??
        payload.response ??
        payload.message ??
        ''
    ).trim();

    const responseType = String(
        payload.response_type || 'explanation'
    ).trim().toLowerCase();

    if (!responseText) {
        throw new Error('A response explanation is required.');
    }

    const allowedResponseTypes = [
        'explanation',
        'discount',
        'credit',
        'revised_bill'
    ];

    if (!allowedResponseTypes.includes(responseType)) {
        throw new Error('Invalid dispute response type.');
    }

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [disputeRows] = await conn.execute(`
            SELECT
                d.dispute_id,
                d.bill_id,
                d.client_id,

                b.order_id,
                b.version_number,
                b.base_amount,

                o.status AS order_status

            FROM BillDisputes d

            JOIN Bills b
                ON d.bill_id = b.bill_id

            JOIN Orders o
                ON b.order_id = o.order_id

            WHERE d.dispute_id = ?
            FOR UPDATE
        `, [parsedDisputeId]);

        if (!disputeRows.length) {
            throw new Error('Dispute not found.');
        }

        const dispute = disputeRows[0];

        if (dispute.order_status !== 'completed') {
            throw new Error('The associated order is not completed.');
        }

        const [latestRows] = await conn.execute(`
            SELECT bill_id, version_number
            FROM Bills
            WHERE order_id = ?
            ORDER BY version_number DESC
            LIMIT 1
            FOR UPDATE
        `, [dispute.order_id]);

        if (Number(latestRows[0].bill_id) !== Number(dispute.bill_id)) {
            throw new Error(
                'This dispute belongs to an older bill version.'
            );
        }

        const currentStatus = await this.getBillStatus(
            dispute.bill_id,
            conn
        );

        if (['paid', 'revised'].includes(currentStatus)) {
            throw new Error(
                'This dispute has already been resolved or its bill was paid.'
            );
        }

        // Do not allow a second adjustment/revision to close the same
        // dispute after a revised bill has already been generated.
        const [resolvedRows] = await conn.execute(`
            SELECT response_id
            FROM BillDisputeResponses
            WHERE dispute_id = ?
              AND new_bill_id IS NOT NULL
            LIMIT 1
        `, [parsedDisputeId]);

        if (resolvedRows.length) {
            throw new Error(
                'A revised bill has already been generated for this dispute.'
            );
        }

        // An explanation does not change the bill amount.
        if (responseType === 'explanation') {
            const [result] = await conn.execute(`
                INSERT INTO BillDisputeResponses (
                    dispute_id,
                    response_type,
                    response_text
                )
                VALUES (?, 'explanation', ?)
            `, [
                parsedDisputeId,
                responseText
            ]);

            await this.insertBillEvent(
                conn,
                dispute.bill_id,
                'contractor',
                'dispute_responded',
                responseText
            );

            await conn.commit();

            return {
                response_id: result.insertId,
                dispute_id: parsedDisputeId,
                bill_id: dispute.bill_id,
                response_type: 'explanation',
                message: 'Dispute explanation recorded.'
            };
        }

        // Retrieve the current bill's adjustments.
        const [existingItems] = await conn.execute(`
            SELECT item_type, description, quantity, unit_price
            FROM BillItems
            WHERE bill_id = ?
              AND item_type <> 'base'
            ORDER BY bill_item_id ASC
        `, [dispute.bill_id]);

        let adjustmentItems;

        if (responseType === 'discount' || responseType === 'credit') {
            const adjustmentAmount = Number(payload.adjustment_amount);

            if (
                !Number.isFinite(adjustmentAmount) ||
                adjustmentAmount <= 0
            ) {
                throw new Error(
                    'A discount or credit requires a positive adjustment amount.'
                );
            }

            adjustmentItems = [
                ...existingItems,
                {
                    item_type: responseType,
                    description: String(
                        payload.adjustment_description ||
                        (responseType === 'discount'
                            ? 'Discount issued after dispute'
                            : 'Credit issued after dispute')
                    ).trim(),
                    quantity: 1,
                    unit_price: -adjustmentAmount
                }
            ];

        } else {
            const suppliedItems =
                payload.adjustment_items ?? payload.line_items;

            if (!Array.isArray(suppliedItems)) {
                throw new Error(
                    'A revised bill requires an adjustment_items array.'
                );
            }

            adjustmentItems = suppliedItems;
        }

        adjustmentItems = this.normalizeBillAdjustmentItems(
            adjustmentItems
        );

        const [versionRows] = await conn.execute(`
            SELECT MAX(version_number) AS latest_version
            FROM Bills
            WHERE order_id = ?
        `, [dispute.order_id]);

        const newVersion = Number(versionRows[0].latest_version) + 1;

        const newBill = await this.insertBillVersion(conn, {
            order_id: dispute.order_id,
            version_number: newVersion,
            base_amount: Number(dispute.base_amount),
            adjustment_items: adjustmentItems,
            adjustment_reason: `Revised following dispute #${parsedDisputeId}.`
        });

        const adjustmentAmount =
            responseType === 'discount' || responseType === 'credit'
                ? Number(payload.adjustment_amount)
                : null;

        const [responseResult] = await conn.execute(`
            INSERT INTO BillDisputeResponses (
                dispute_id,
                response_type,
                response_text,
                adjustment_amount,
                new_bill_id
            )
            VALUES (?, ?, ?, ?, ?)
        `, [
            parsedDisputeId,
            responseType,
            responseText,
            adjustmentAmount,
            newBill.bill_id
        ]);

        await this.insertBillEvent(
            conn,
            dispute.bill_id,
            'contractor',
            'dispute_responded',
            responseText
        );

        await this.insertBillEvent(
            conn,
            dispute.bill_id,
            'contractor',
            'revised',
            `Replaced by bill version ${newVersion}.`
        );

        await this.insertBillEvent(
            conn,
            newBill.bill_id,
            'contractor',
            'issued',
            `New bill version ${newVersion} generated following dispute #${parsedDisputeId}.`
        );

        await conn.commit();

        return {
            response_id: responseResult.insertId,
            dispute_id: parsedDisputeId,
            response_type: responseType,
            new_bill_id: newBill.bill_id,
            new_version_number: newVersion,
            total_amount: newBill.total_amount,
            status: 'unpaid',
            message: 'Dispute response and revised bill recorded.'
        };

    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}


// ------------------------------------------------------------
// Simulate payment using the client's registered card metadata.
//
// The simulation defaults to success. To record a simulated
// decline, send simulate_result: "failed".
// No actual card charge is made.
// ------------------------------------------------------------

async recordBillPayment(data) {
    const billId = Number(data.bill_id);
    const clientId = Number(data.client_id);

    if (!Number.isInteger(billId) || billId <= 0) {
        throw new Error('Invalid bill ID.');
    }

    if (!Number.isInteger(clientId) || clientId <= 0) {
        throw new Error('Invalid client ID.');
    }

    const conn = await pool.getConnection();

    try {
        await conn.beginTransaction();

        const [billRows] = await conn.execute(`
            SELECT
                b.*,

                o.client_id,

                c.saved_card_brand,
                c.saved_card_last_four,
                c.saved_card_expiration

            FROM Bills b

            JOIN Orders o
                ON b.order_id = o.order_id

            JOIN Clients c
                ON o.client_id = c.client_id

            WHERE b.bill_id = ?
            FOR UPDATE
        `, [billId]);

        if (!billRows.length) {
            throw new Error('Bill not found.');
        }

        const bill = billRows[0];

        if (Number(bill.client_id) !== clientId) {
            throw new Error('This bill does not belong to this client.');
        }

        const [latestRows] = await conn.execute(`
            SELECT bill_id
            FROM Bills
            WHERE order_id = ?
            ORDER BY version_number DESC
            LIMIT 1
            FOR UPDATE
        `, [bill.order_id]);

        if (Number(latestRows[0].bill_id) !== billId) {
            throw new Error('Only the latest bill version can be paid.');
        }

        const currentStatus = await this.getBillStatus(billId, conn);

        if (currentStatus !== 'unpaid') {
            throw new Error('Only unpaid bills can be paid.');
        }

        if (
            !bill.saved_card_brand ||
            !bill.saved_card_last_four ||
            !bill.saved_card_expiration
        ) {
            throw new Error(
                'This client does not have a registered simulated payment card.'
            );
        }

        // Check the saved card expiration date.
        const expirationMatch = String(
            bill.saved_card_expiration
        ).match(/^(\d{2})\/(\d{4})$/);

        if (!expirationMatch) {
            throw new Error('The saved card expiration date is invalid.');
        }

        const expirationMonth = Number(expirationMatch[1]);
        const expirationYear = Number(expirationMatch[2]);

        const now = new Date();
        const currentMonth = now.getMonth() + 1;
        const currentYear = now.getFullYear();

        if (
            expirationYear < currentYear ||
            (
                expirationYear === currentYear &&
                expirationMonth < currentMonth
            )
        ) {
            throw new Error('The registered payment card has expired.');
        }

        const [existingSuccessfulPayments] = await conn.execute(`
            SELECT payment_id
            FROM Payments
            WHERE bill_id = ?
              AND payment_status = 'succeeded'
            LIMIT 1
        `, [billId]);

        if (existingSuccessfulPayments.length) {
            throw new Error('This bill has already been paid.');
        }

        const simulationResult = String(
            data.simulate_result || 'succeeded'
        ).toLowerCase();

        const paymentStatus = (
            data.simulate_failure === true ||
            simulationResult === 'failed'
        )
            ? 'failed'
            : 'succeeded';

        const amount = Number(bill.total_amount);

        const transactionReference =
            `SIM-${crypto.randomBytes(16).toString('hex')}`;

        const [paymentResult] = await conn.execute(`
            INSERT INTO Payments (
                bill_id,
                client_id,
                transaction_reference,
                amount_paid,
                currency,
                payment_status,
                paid_at
            )
            VALUES (
                ?, ?, ?, ?, 'usd', ?,
                CASE
                    WHEN ? = 'succeeded' THEN CURRENT_TIMESTAMP(6)
                    ELSE NULL
                END
            )
        `, [
            billId,
            clientId,
            transactionReference,
            amount,
            paymentStatus,
            paymentStatus
        ]);

        if (paymentStatus === 'succeeded') {
            await this.insertBillEvent(
                conn,
                billId,
                'client',
                'paid',
                `Simulated card payment succeeded. Reference: ${transactionReference}.`
            );
        }

        await conn.commit();

        return {
            payment_id: paymentResult.insertId,
            transaction_reference: transactionReference,
            bill_id: billId,
            amount_paid: amount,
            payment_status: paymentStatus,
            card_brand: bill.saved_card_brand,
            card_last_four: bill.saved_card_last_four,
            message: paymentStatus === 'succeeded'
                ? 'Simulated payment completed successfully.'
                : 'Simulated payment was declined. The bill remains unpaid.'
        };

    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}


// ------------------------------------------------------------
// Retrieve an individual bill and its complete audit history.
// ------------------------------------------------------------

async getBillDetails(billId) {
    const parsedBillId = Number(billId);

    if (!Number.isInteger(parsedBillId) || parsedBillId <= 0) {
        throw new Error('Invalid bill ID.');
    }

    const [billRows] = await pool.execute(`
        SELECT
            b.*,
            b.generated_at AS bill_date,
            b.base_amount AS subtotal,
            b.adjustments_amount AS adjustments,
            b.adjustment_reason AS notes,

            ${BILL_STATUS_SQL} AS status,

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
    `, [parsedBillId]);

    if (!billRows.length) {
        return null;
    }

    const bill = billRows[0];

    const history = await this.getBillHistory(bill.order_id);

    const matchingVersion = history.find(
        version => Number(version.bill_id) === parsedBillId
    );

    return {
        bill,
        items: matchingVersion?.items || [],
        disputes: matchingVersion?.disputes || [],
        payments: matchingVersion?.payments || [],
        events: matchingVersion?.events || [],
        history
    };
}

}

module.exports = DbService;