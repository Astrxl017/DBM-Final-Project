-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Dec 11, 2026 at 10:03 PM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `flooring_db`
--

--
-- Dumping data for table `bills`
--

INSERT INTO `bills` (`bill_id`, `order_id`, `version_number`, `total_amount`, `adjustment_notes`, `status`, `generated_at`) VALUES
(1, 1, 1, 4855.00, 'Standard final bill', 'paid', '2026-03-14 16:00:00'),
(2, 2, 1, 12250.00, 'Includes extra 155 sq ft solid oak material', 'paid', '2026-03-24 17:00:00'),
(3, 3, 1, 2887.50, 'Completed bedroom carpet', 'unpaid', '2026-02-04 12:00:00'),
(4, 4, 1, 4189.75, 'Completed kitchen porcelain tile', 'unpaid', '2026-02-19 12:00:00');

--
-- Dumping data for table `clients`
--

INSERT INTO `clients` (`client_id`, `first_name`, `last_name`, `address`, `phone`, `email`, `password_hash`, `card_last4`, `card_expiration`, `registered_at`) VALUES
(1, 'Alice', 'Walker', '101 Maple St, Detroit, MI', '313-555-0101', 'alice@example.com', 'hashed_pw_1', '4242', '08/28', '2026-12-11 14:19:08'),
(2, 'Bob', 'Miller', '202 Oak Ave, Dearborn, MI', '313-555-0102', 'bob@example.com', 'hashed_pw_2', '1111', '05/27', '2026-12-11 14:19:08'),
(3, 'Charlie', 'Davis', '303 Pine Rd, Troy, MI', '248-555-0103', 'charlie@example.com', 'hashed_pw_3', '9999', '11/29', '2026-12-11 14:19:08'),
(4, 'Diana', 'Prince', '404 Elm St, Royal Oak, MI', '248-555-0104', 'diana@example.com', 'hashed_pw_4', '5555', '03/28', '2026-12-11 14:19:08'),
(5, 'Evan', 'Wright', '505 Birch Ln, Novi, MI', '248-555-0105', 'evan@example.com', 'hashed_pw_5', '7777', '09/27', '2026-12-11 14:19:08');

--
-- Dumping data for table `flooringproducts`
--

INSERT INTO `flooringproducts` (`product_id`, `product_name`, `category`, `manufacturer`, `material_style`, `color`, `unit_price`, `pricing_unit`, `dimensions`, `sqft_per_box`, `description`) VALUES
(1, 'Solid Oak Hardwood', 'hardwood', 'Bruce', 'Traditional Plank', 'Natural Honey', 7.50, 'sq. ft.', '3/4\" x 3.25\"', 22.00, '3/4 inch solid red oak flooring'),
(2, 'Luxury Vinyl Plank', 'vinyl plank', 'Shaw', 'Rigid Core', 'Weathered Gray', 4.25, 'sq. ft.', '7\" x 48\"', 24.00, '100% waterproof luxury vinyl'),
(3, 'Porcelain Tile 12x24', 'porcelain tile', 'Daltile', 'Matte Stone', 'Carrara White', 3.95, 'sq. ft.', '12\" x 24\"', 16.00, 'Large format rectified porcelain'),
(4, 'Ceramic Tile 12x12', 'ceramic tile', 'Mohawk', 'Glazed', 'Sandstone', 2.75, 'sq. ft.', '12\" x 12\"', 15.00, 'Classic durable ceramic tile'),
(5, 'Plush Berber Carpet', 'carpet', 'Karastan', 'Loop Pile', 'Warm Taupe', 3.25, 'sq. ft.', NULL, NULL, 'Stain-resistant residential carpet'),
(6, 'Bamboo Strand Woven', 'other', 'Cali Bamboo', 'Distressed', 'Java', 6.10, 'sq. ft.', '9/16\" x 5.5\"', 23.00, 'Eco-friendly high density bamboo');

--
-- Dumping data for table `orderactuals`
--

INSERT INTO `orderactuals` (`actual_id`, `order_id`, `product_id`, `estimated_qty`, `actual_qty_used`, `actual_install_date`, `completion_date`, `completion_notes`) VALUES
(1, 1, 2, 660.00, 650.00, '2026-03-12', '2026-03-14', 'Smooth basement install'),
(2, 2, 1, 1045.00, 1200.00, '2026-03-20', '2026-03-24', 'Extra hardwood needed due to herringbone waste'),
(3, 3, 5, 550.00, 550.00, '2026-02-02', '2026-02-03', 'Completed on schedule'),
(4, 4, 3, 605.00, 610.00, '2026-02-16', '2026-02-18', 'Completed');

--
-- Dumping data for table `orders`
--

INSERT INTO `orders` (`order_id`, `request_id`, `accepted_quote_id`, `client_id`, `service_address`, `agreed_price`, `scheduled_install_date`, `status`, `created_at`) VALUES
(1, 1, 1, 1, '101 Maple St, Detroit, MI', 4855.00, '2026-03-12', 'completed', '2026-12-11 14:19:08'),
(2, 2, 2, 2, '202 Oak Ave, Dearborn, MI', 11087.50, '2026-03-20', 'completed', '2026-12-11 14:19:08'),
(3, 6, 3, 5, '505 Birch Ln, Novi, MI', 2887.50, '2026-02-02', 'completed', '2026-12-11 14:19:08'),
(4, 7, 4, 5, '505 Birch Ln, Novi, MI', 4189.75, '2026-02-16', 'completed', '2026-12-11 14:19:08');

--
-- Dumping data for table `payments`
--

INSERT INTO `payments` (`payment_id`, `bill_id`, `client_id`, `amount_paid`, `paid_at`) VALUES
(1, 1, 1, 4855.00, '2026-03-14 20:30:00'),
(2, 2, 2, 12250.00, '2026-03-27 10:00:00');

--
-- Dumping data for table `projectrequests`
--

INSERT INTO `projectrequests` (`request_id`, `client_id`, `service_address`, `preferred_start_date`, `preferred_end_date`, `proposed_budget`, `total_sqft`, `notes`, `status`, `rejection_reason`, `created_at`) VALUES
(1, 1, '101 Maple St, Detroit, MI', '2026-03-10', '2026-03-15', 6000.00, 600.00, 'Need waterproof flooring in basement', 'accepted', NULL, '2026-12-11 14:19:08'),
(2, 2, '202 Oak Ave, Dearborn, MI', '2026-03-18', '2026-03-22', 9000.00, 950.00, 'Match existing hallway oak', 'accepted', NULL, '2026-12-11 14:19:08'),
(3, 4, '404 Elm St, Royal Oak, MI', '2026-04-01', '2026-04-05', 3000.00, 400.00, 'Request 1', 'rejected', NULL, '2026-12-11 14:19:08'),
(4, 4, '404 Elm St, Royal Oak, MI', '2026-04-10', '2026-04-15', 3200.00, 420.00, 'Request 2', 'canceled', NULL, '2026-12-11 14:19:08'),
(5, 4, '404 Elm St, Royal Oak, MI', '2026-05-01', '2026-05-05', 3500.00, 450.00, 'Request 3', 'pending', NULL, '2026-12-11 14:19:08'),
(6, 5, '505 Birch Ln, Novi, MI', '2026-02-01', '2026-02-05', 4000.00, 500.00, 'Rental property flip 1', 'accepted', NULL, '2026-12-11 14:19:08'),
(7, 5, '505 Birch Ln, Novi, MI', '2026-02-15', '2026-02-20', 4500.00, 550.00, 'Rental property flip 2', 'accepted', NULL, '2026-12-11 14:19:08');

--
-- Dumping data for table `quotes`
--

INSERT INTO `quotes` (`quote_id`, `request_id`, `version_number`, `waste_percentage`, `est_material_cost`, `est_labor_cost`, `other_charges`, `total_price`, `proposed_install_window`, `note`, `status`, `created_at`) VALUES
(1, 1, 1, 10.00, 2805.00, 1800.00, 250.00, 4855.00, '2026-03-12 to 2026-03-14', NULL, 'accepted', '2026-03-02 10:00:00'),
(2, 2, 1, 10.00, 7837.50, 2850.00, 400.00, 11087.50, '2026-03-20 to 2026-03-24', NULL, 'accepted', '2026-03-05 14:30:00'),
(3, 6, 1, 10.00, 1787.50, 1000.00, 100.00, 2887.50, '2026-02-02 to 2026-02-03', NULL, 'accepted', '2026-01-25 09:00:00'),
(4, 7, 1, 10.00, 2389.75, 1650.00, 150.00, 4189.75, '2026-02-16 to 2026-02-18', NULL, 'accepted', '2026-02-10 11:00:00');

--
-- Dumping data for table `requestrooms`
--

INSERT INTO `requestrooms` (`room_id`, `request_id`, `room_name`, `total_sqft`, `product_id`, `current_flooring`, `removal_required`, `install_preference`) VALUES
(1, 1, 'basement', 600.00, 2, 'carpet', 1, 'straight installation'),
(2, 2, 'living room', 550.00, 1, 'vinyl', 1, 'herringbone'),
(3, 2, 'hallway', 400.00, 1, 'carpet', 1, 'straight installation'),
(4, 6, 'bedroom', 500.00, 5, 'none', 0, 'straight installation'),
(5, 7, 'kitchen', 550.00, 3, 'linoleum', 1, 'diagonal tile');
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
