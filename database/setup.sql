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
    credit_card_number VARCHAR(20) NOT NULL,
    credit_card_expiration VARCHAR(7) NOT NULL,
    credit_card_cvv VARCHAR(4) NOT NULL,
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
    note TEXT NULL,
    status ENUM('sent', 'accepted', 'rejected', 'countered', 'superseded') NOT NULL DEFAULT 'sent',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    accepted_at DATETIME NULL,
    FOREIGN KEY (request_id) REFERENCES ProjectRequests(request_id) ON DELETE CASCADE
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
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (request_id) REFERENCES ProjectRequests(request_id) ON DELETE CASCADE,
    FOREIGN KEY (quote_id) REFERENCES Quotes(quote_id)
);

-- 9. Flooring Orders (Generated when a quote is accepted)
CREATE TABLE Orders (
    order_id INT AUTO_INCREMENT PRIMARY KEY,
    request_id INT NOT NULL UNIQUE,
    accepted_quote_id INT NOT NULL UNIQUE,
    client_id INT NOT NULL,
    service_address VARCHAR(255) NOT NULL,
    agreed_price DECIMAL(10, 2) NOT NULL,
    scheduled_install_date DATE NOT NULL,
    actual_install_date DATE NULL,
    completion_date DATE NULL,
    completion_notes TEXT NULL,
    status ENUM('scheduled', 'in progress', 'completed', 'canceled') NOT NULL DEFAULT 'scheduled',
    FOREIGN KEY (request_id) REFERENCES ProjectRequests(request_id),
    FOREIGN KEY (accepted_quote_id) REFERENCES Quotes(quote_id),
    FOREIGN KEY (client_id) REFERENCES Clients(client_id)
);

-- 10. Order Material Actuals (Tracks estimated vs. actual material, Query 7)
CREATE TABLE OrderMaterials (
    order_material_id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    product_id INT NOT NULL,
    estimated_quantity DECIMAL(10, 2) NOT NULL,
    actual_quantity_used DECIMAL(10, 2) NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES FlooringProducts(product_id)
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
    status ENUM('unpaid', 'paid', 'disputed', 'revised') NOT NULL DEFAULT 'unpaid',
    generated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE CASCADE,
    UNIQUE (order_id, version_number)
);

-- 12. Bill Dispute & Contractor Response Log (Append-only)
DROP TABLE IF EXISTS BillDisputes;

CREATE TABLE BillDisputes (
    dispute_id INT AUTO_INCREMENT PRIMARY KEY,
    bill_id INT NOT NULL,
    client_id INT NOT NULL,
    dispute_reason TEXT NOT NULL,
    contractor_response TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    responded_at DATETIME NULL,
    FOREIGN KEY (bill_id) REFERENCES Bills(bill_id) ON DELETE CASCADE,
    FOREIGN KEY (client_id) REFERENCES Clients(client_id) ON DELETE CASCADE
);

-- 13. Payments
CREATE TABLE Payments (
    payment_id INT AUTO_INCREMENT PRIMARY KEY,
    bill_id INT NOT NULL UNIQUE,
    client_id INT NOT NULL,
    amount_paid DECIMAL(10, 2) NOT NULL,
    paid_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (bill_id) REFERENCES Bills(bill_id),
    FOREIGN KEY (client_id) REFERENCES Clients(client_id)
);