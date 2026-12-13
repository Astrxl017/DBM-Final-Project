USE flooring_db;

-- Clients (active payers, window shoppers, overdue payers, fast payers, and an inactive client)
INSERT INTO Clients (first_name, last_name, address, phone, email, password_hash, credit_card_number, credit_card_expiration, credit_card_cvv, registered_at) VALUES
('Alice', 'Miller', '101 Maple St, Detroit, MI', '313-555-0101', 'alice@example.com', 'pass123', '4111222233334444', '08/28', '123', '2026-01-10 10:00:00'),
('Bob', 'Davis', '202 Oak Ave, Dearborn, MI', '313-555-0102', 'bob@example.com', 'pass123', '4222333344445555', '09/28', '456', '2026-01-15 11:30:00'),
('Charlie', 'Wilson', '303 Pine Rd, Livonia, MI', '734-555-0103', 'charlie@example.com', 'pass123', '4333444455556666', '10/28', '789', '2026-02-01 09:15:00'),
('Diana', 'Lopez', '404 Cedar Ln, Canton, MI', '734-555-0104', 'diana@example.com', 'pass123', '4444555566667777', '11/28', '321', '2026-02-10 14:20:00'),
('Evan', 'Taylor', '505 Birch Ct, Troy, MI', '248-555-0105', 'evan@example.com', 'pass123', '4555666677778888', '12/28', '654', '2026-03-01 16:45:00'); -- Registered but inactive (Query 4)

-- Flooring Products (Includes unused product 'Bamboo Classic' for Query 6)
INSERT INTO FlooringProducts (product_name, category, brand, material_style, color, unit_price, pricing_unit, dimensions, sqft_per_box, description) VALUES
('Solid Oak Hardwood', 'hardwood', 'Bruce', 'Natural Plank', 'Honey Oak', 7.50, 'sq. ft.', '3/4" x 3.25"', 20.00, 'Classic solid oak hardwood flooring'),
('Luxury Vinyl Plank', 'vinyl plank', 'COREtec', 'Waterproof LVP', 'Weathered Gray', 4.25, 'sq. ft.', '7" x 48"', 24.00, '100% waterproof rigid core vinyl'),
('Porcelain Tile 12x24', 'porcelain tile', 'Daltile', 'Matte Stone', 'Carrara White', 3.95, 'sq. ft.', '12" x 24"', 16.00, 'Large format porcelain floor tile'),
('Ceramic Tile 12x12', 'ceramic tile', 'Mohawk', 'Glazed Ceramic', 'Sandstone', 2.75, 'sq. ft.', '12" x 12"', 15.00, 'Durable standard ceramic tile'),
('Plush Berber Carpet', 'carpet', 'Shaw', 'Loop Pile', 'Warm Beige', 3.25, 'sq. ft.', NULL, NULL, 'Soft stain-resistant residential carpet'),
('Bamboo Classic', 'other', 'Teragren', 'Strand Woven', 'Caramel', 6.10, 'sq. ft.', '3/8" x 5"', 22.00, 'Eco-friendly bamboo flooring');

-- Project Requests (Bob has 3 unaccepted requests -> Query 2 Window Shopper)
INSERT INTO ProjectRequests (client_id, service_address, preferred_start_date, proposed_budget, total_requested_sqft, notes, status) VALUES
(1, '101 Maple St, Detroit, MI', '2026-03-10', 5000.00, 500.00, 'Remove old carpet in living room', 'accepted'),
(2, '202 Oak Ave, Dearborn, MI', '2026-03-15', 3000.00, 400.00, 'Basement waterproof flooring', 'quoted'),
(2, '202 Oak Ave, Dearborn, MI', '2026-04-01', 2500.00, 300.00, 'Kitchen tile estimate', 'rejected'),
(2, '202 Oak Ave, Dearborn, MI', '2026-04-15', 4000.00, 450.00, 'Upstairs bedrooms', 'pending'),
(3, '303 Pine Rd, Livonia, MI', '2026-03-18', 7000.00, 800.00, 'Full main floor hardwood', 'accepted'),
(4, '404 Cedar Ln, Canton, MI', '2026-03-20', 4500.00, 600.00, 'Hallway and stairs', 'accepted');

-- Request Rooms
INSERT INTO RequestRooms (request_id, room_name, length_ft, width_ft, square_footage, product_id, current_flooring_type, removal_required, installation_preference) VALUES
(1, 'Living Room', 25.00, 20.00, 500.00, 1, 'Carpet', TRUE, 'straight installation'),
(2, 'Basement', 20.00, 20.00, 400.00, 2, 'Concrete', FALSE, 'straight installation'),
(5, 'Living Room & Dining', 40.00, 20.00, 800.00, 1, 'Laminate', TRUE, 'herringbone'),
(6, 'Hallway & Basement', 30.00, 20.00, 600.00, 2, 'Vinyl', TRUE, 'straight installation');

-- Quotes
INSERT INTO Quotes (request_id, version_number, waste_percentage, estimated_material_cost, estimated_labor_cost, other_charges_discounts, total_quoted_price, proposed_install_date, status) VALUES
(1, 1, 10.00, 4125.00, 1200.00, 150.00, 5475.00, '2026-03-12', 'accepted'),
(2, 1, 10.00, 1870.00, 900.00, 0.00, 2770.00, '2026-03-16', 'sent'),
(5, 1, 10.00, 6600.00, 2000.00, 200.00, 8800.00, '2026-03-20', 'accepted'),
(6, 1, 10.00, 2805.00, 1300.00, 100.00, 4205.00, '2026-03-22', 'accepted');

-- Orders (Order 1 has >10% material overage for Query 7: estimated 550, actual 620)
INSERT INTO Orders (request_id, accepted_quote_id, client_id, service_address, agreed_price, scheduled_install_date, actual_install_date, completion_date, status) VALUES
(1, 1, 1, '101 Maple St, Detroit, MI', 5475.00, '2026-03-12', '2026-03-12', '2026-03-14', 'completed'),
(5, 3, 3, '303 Pine Rd, Livonia, MI', 8800.00, '2026-03-20', '2026-03-20', '2026-03-23', 'completed'),
(6, 4, 4, '404 Cedar Ln, Canton, MI', 4205.00, '2026-03-22', '2026-03-22', '2026-03-24', 'completed');

-- Order Materials
INSERT INTO OrderMaterials (order_id, product_id, estimated_quantity, actual_quantity_used, unit_price) VALUES
(1, 1, 550.00, 620.00, 7.50), -- +12.7% overage -> triggers Query 7
(2, 1, 880.00, 890.00, 7.50), -- Largest project (890 sq ft) -> triggers Query 5
(3, 2, 660.00, 665.00, 4.25);

-- Bills & Payments
-- Alice (client 1) paid within 2 hours (Query 10 Excellent Customer)
INSERT INTO Bills (order_id, version_number, base_amount, adjustments_amount, total_amount, status, generated_at) VALUES
(1, 1, 5475.00, 525.00, 6000.00, 'paid', '2026-03-14 10:00:00'),
(2, 1, 8800.00, 0.00, 8800.00, 'unpaid', DATE_SUB(NOW(), INTERVAL 12 DAY)), -- Overdue >7 days Query 8
(3, 1, 4205.00, 0.00, 4205.00, 'unpaid', DATE_SUB(NOW(), INTERVAL 10 DAY)); -- Overdue >7 days Query 8

INSERT INTO Payments (bill_id, client_id, amount_paid, paid_at) VALUES
(1, 1, 6000.00, '2026-03-14 12:00:00');