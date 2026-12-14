CREATE DATABASE IF NOT EXISTS flooring_db;
USE flooring_db;

-- 1. Clients Table
CREATE TABLE Clients (
    client_id INT AUTO_INCREMENT PRIMARY KEY,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    address VARCHAR(255) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    stripe_customer_id VARCHAR(255) NULL UNIQUE,
    stripe_payment_method_id VARCHAR(255) NULL,
    registered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- 2. Flooring Product Catalog (Maintained by Anna Johnson)
CREATE TABLE FlooringProducts (
    product_id INT AUTO_INCREMENT PRIMARY KEY,
    product_name VARCHAR(100) NOT NULL,
    category ENUM('hardwood', 'engineered wood', 'laminate', 'vinyl plank', 'ceramic tile', 'porcelain tile', 'carpet', 'other') NOT NULL,
    brand VARCHAR(100) NOT NULL,
    material_style VARCHAR(100) NOT NULL,
    color VARCHAR(50) NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL CHECK (unit_price >= 0),
    pricing_unit ENUM('sq. ft.', 'box', 'piece') NOT NULL,
    dimensions VARCHAR(50) NULL,
    sqft_per_box DECIMAL(10, 2) NULL,
    sqft_per_piece DECIMAL(10, 2) NULL,
    description TEXT NULL
);

-- 3. Flooring Project Requests
CREATE TABLE ProjectRequests (
    request_id INT AUTO_INCREMENT PRIMARY KEY,
    client_id INT NOT NULL,
    service_address VARCHAR(255) NOT NULL,
    preferred_start_date DATE NOT NULL,
    preferred_end_date DATE NULL,
    proposed_budget DECIMAL(10, 2) NULL,
    total_requested_sqft DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    notes TEXT NULL,
    status ENUM('pending', 'quoted', 'accepted', 'rejected', 'canceled') NOT NULL DEFAULT 'pending',
    rejection_reason TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (client_id) REFERENCES Clients(client_id) ON DELETE CASCADE
);

-- 4. Rooms / Areas within a Project Request
CREATE TABLE RequestRooms (
    room_id INT AUTO_INCREMENT PRIMARY KEY,
    request_id INT NOT NULL,
    room_name VARCHAR(50) NOT NULL,
    length_ft DECIMAL(8, 2) NULL,
    width_ft DECIMAL(8, 2) NULL,
    square_footage DECIMAL(10, 2) NOT NULL CHECK (square_footage > 0),
    product_id INT NOT NULL,
    current_flooring_type VARCHAR(50) NULL,
    removal_required BOOLEAN NOT NULL DEFAULT FALSE,
    installation_preference ENUM('straight installation', 'diagonal tile', 'herringbone', 'other') NOT NULL DEFAULT 'straight installation',
    FOREIGN KEY (request_id) REFERENCES ProjectRequests(request_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES FlooringProducts(product_id)
);

-- 5. Request Photos (Up to 5 per request)
CREATE TABLE RequestPhotos (
    photo_id INT AUTO_INCREMENT PRIMARY KEY,
    request_id INT NOT NULL,
    photo_url VARCHAR(255) NOT NULL,
    uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (request_id) REFERENCES ProjectRequests(request_id) ON DELETE CASCADE
);


-- 6. Versioned Quotes (Append-only)
CREATE TABLE Quotes (
    quote_id INT AUTO_INCREMENT PRIMARY KEY,
    request_id INT NOT NULL,
    version_number INT NOT NULL DEFAULT 1,
    waste_percentage DECIMAL(5, 2) NOT NULL DEFAULT 10.00,
    estimated_material_cost DECIMAL(10, 2) NOT NULL,
    estimated_labor_cost DECIMAL(10, 2) NOT NULL,
    other_charges_discounts DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    total_quoted_price DECIMAL(10, 2) NOT NULL,
    proposed_install_date DATE NOT NULL,
    proposed_install_end_date DATE NULL,
    note TEXT,
    status ENUM('sent', 'accepted', 'rejected', 'countered', 'superseded') NOT NULL DEFAULT 'sent',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (request_id, version_number),

    FOREIGN KEY (request_id)
        REFERENCES ProjectRequests(request_id)
        ON DELETE CASCADE
);


-- 7. Quote Line Items
CREATE TABLE QuoteItems (
    item_id INT AUTO_INCREMENT PRIMARY KEY,
    quote_id INT NOT NULL,
    room_id INT NULL,
    product_id INT NULL,
    item_type ENUM('material', 'removal', 'labor', 'underlayment', 'trim', 'stairs', 'delivery', 'other') NOT NULL,
    description VARCHAR(255) NOT NULL,
    quantity DECIMAL(10, 2) NOT NULL,
    unit_cost DECIMAL(10, 2) NOT NULL,
    subtotal DECIMAL(10, 2) NOT NULL,
    FOREIGN KEY (quote_id) REFERENCES Quotes(quote_id) ON DELETE CASCADE,
    FOREIGN KEY (room_id) REFERENCES RequestRooms(room_id),
    FOREIGN KEY (product_id) REFERENCES FlooringProducts(product_id)
);

-- 8. Quote Negotiation History (Append-only counterproposals & responses)
CREATE TABLE NegotiationMessages (
    message_id INT AUTO_INCREMENT PRIMARY KEY,
    request_id INT NOT NULL,
    quote_id INT NULL,
    sender ENUM('client', 'contractor') NOT NULL,
    message_text TEXT NOT NULL,
    proposed_price DECIMAL(10, 2) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY (request_id) REFERENCES ProjectRequests(request_id) ON DELETE CASCADE,
    FOREIGN KEY (quote_id) REFERENCES Quotes(quote_id)
);

-- 9. Flooring Orders (Generated when a quote is accepted)
CREATE TABLE Orders (
    order_id INT AUTO_INCREMENT PRIMARY KEY,
    request_id INT NOT NULL UNIQUE,
    accepted_quote_id INT NOT NULL UNIQUE,
    accepted_quote_version INT NOT NULL,

    client_id INT NOT NULL,
    client_first_name_snapshot VARCHAR(50) NOT NULL,
    client_last_name_snapshot VARCHAR(50) NOT NULL,
    client_address_snapshot VARCHAR(255) NOT NULL,
    client_phone_snapshot VARCHAR(20) NOT NULL,
    client_email_snapshot VARCHAR(100) NOT NULL,

    service_address VARCHAR(255) NOT NULL,
    agreed_price DECIMAL(10, 2) NOT NULL,

    scheduled_install_date DATE NOT NULL,
    scheduled_install_end_date DATE NULL,

    actual_install_date DATE NULL,
    completion_date DATE NULL,
    completion_notes TEXT NULL,

    status ENUM(
        'scheduled',
        'in progress',
        'completed',
        'canceled'
    ) NOT NULL DEFAULT 'scheduled',

    FOREIGN KEY (request_id) REFERENCES ProjectRequests(request_id),
    FOREIGN KEY (accepted_quote_id) REFERENCES Quotes(quote_id),
    FOREIGN KEY (client_id) REFERENCES Clients(client_id)
);

-- 10. Order Materials (Tracks expected vs. actual material usage)
CREATE TABLE OrderMaterials (
    order_material_id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    quote_item_id INT NULL,
    room_id INT NULL,
    product_id INT NOT NULL,

    estimated_quantity DECIMAL(10, 2) NOT NULL,
    actual_quantity_used DECIMAL(10, 2) NULL,
    unit_price DECIMAL(10, 2) NOT NULL,

    UNIQUE (order_id, quote_item_id),

    FOREIGN KEY (order_id)
        REFERENCES Orders(order_id)
        ON DELETE CASCADE,

    FOREIGN KEY (quote_item_id)
        REFERENCES QuoteItems(item_id),

    FOREIGN KEY (room_id)
        REFERENCES RequestRooms(room_id),

    FOREIGN KEY (product_id)
        REFERENCES FlooringProducts(product_id)
);

-- 11. Versioned Bills (Append-only: stores every revised bill)
CREATE TABLE Bills (
    bill_id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    version_number INT NOT NULL DEFAULT 1,
    base_amount DECIMAL(10, 2) NOT NULL,
    adjustments_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    total_amount DECIMAL(10, 2) NOT NULL,
    adjustment_reason TEXT NULL,
    generated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    FOREIGN KEY (order_id)
        REFERENCES Orders(order_id)
        ON DELETE CASCADE,

    UNIQUE (order_id, version_number)
);


-- 12. Bill Dispute & Contractor Response Log (Append-only)
DROP TABLE IF EXISTS BillDisputes;

CREATE TABLE BillDisputes (
    dispute_id INT AUTO_INCREMENT PRIMARY KEY,
    bill_id INT NOT NULL,
    client_id INT NOT NULL,
    dispute_reason TEXT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    FOREIGN KEY (bill_id)
        REFERENCES Bills(bill_id),

    FOREIGN KEY (client_id)
        REFERENCES Clients(client_id)
);


-- 13. Payments
CREATE TABLE Payments (
    payment_id INT AUTO_INCREMENT PRIMARY KEY,
    bill_id INT NOT NULL,
    client_id INT NOT NULL,

    stripe_payment_intent_id VARCHAR(255) NOT NULL UNIQUE,

    amount_paid DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'usd',

    payment_status ENUM(
        'pending',
        'succeeded',
        'failed',
        'canceled'
    ) NOT NULL DEFAULT 'pending',

    paid_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    FOREIGN KEY (bill_id)
        REFERENCES Bills(bill_id),

    FOREIGN KEY (client_id)
        REFERENCES Clients(client_id)
);




CREATE TABLE QuoteEvents (
    event_id INT AUTO_INCREMENT PRIMARY KEY,
    request_id INT NOT NULL,
    quote_id INT NOT NULL,
    actor ENUM('client', 'contractor', 'system') NOT NULL,
    event_type ENUM('sent','accepted','rejected','countered','superseded', 'canceled') NOT NULL,
    event_note TEXT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY (request_id)
        REFERENCES ProjectRequests(request_id),
    FOREIGN KEY (quote_id)
        REFERENCES Quotes(quote_id)
);


CREATE TABLE BillItems (
    bill_item_id INT AUTO_INCREMENT PRIMARY KEY,
    bill_id INT NOT NULL,

    item_type ENUM(
        'base',
        'extra_material',
        'subfloor_repair',
        'extra_labor',
        'upgrade',
        'discount',
        'credit',
        'other'
    ) NOT NULL,

    description VARCHAR(255) NOT NULL,
    quantity DECIMAL(10, 2) NOT NULL DEFAULT 1.00,
    unit_price DECIMAL(10, 2) NOT NULL,
    line_total DECIMAL(10, 2) NOT NULL,

    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    FOREIGN KEY (bill_id)
        REFERENCES Bills(bill_id)
        ON DELETE CASCADE
);



CREATE TABLE BillDisputeResponses (
    response_id INT AUTO_INCREMENT PRIMARY KEY,
    dispute_id INT NOT NULL,

    response_type ENUM(
        'explanation',
        'discount',
        'credit',
        'revised_bill'
    ) NOT NULL,

    response_text TEXT NOT NULL,
    adjustment_amount DECIMAL(10, 2) NULL,
    new_bill_id INT NULL,

    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    FOREIGN KEY (dispute_id)
        REFERENCES BillDisputes(dispute_id),

    FOREIGN KEY (new_bill_id)
        REFERENCES Bills(bill_id)
);



CREATE TABLE BillEvents (
    event_id INT AUTO_INCREMENT PRIMARY KEY,
    bill_id INT NOT NULL,

    actor ENUM(
        'client',
        'contractor',
        'system'
    ) NOT NULL,

    event_type ENUM(
        'issued',
        'disputed',
        'dispute_responded',
        'revised',
        'paid'
    ) NOT NULL,

    event_note TEXT NULL,

    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    FOREIGN KEY (bill_id)
        REFERENCES Bills(bill_id)
);

