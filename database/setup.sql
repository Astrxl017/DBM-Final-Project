-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Dec 11, 2026 at 10:01 PM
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

-- --------------------------------------------------------

--
-- Table structure for table `billrevisions`
--

CREATE TABLE `billrevisions` (
  `revision_id` int(11) NOT NULL,
  `bill_id` int(11) NOT NULL,
  `actor_role` enum('client','contractor') NOT NULL,
  `action_type` enum('dispute','explanation','discount','revised_bill') NOT NULL,
  `note` text NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `bills`
--

CREATE TABLE `bills` (
  `bill_id` int(11) NOT NULL,
  `order_id` int(11) NOT NULL,
  `version_number` int(11) NOT NULL DEFAULT 1,
  `total_amount` decimal(10,2) NOT NULL,
  `adjustment_notes` text DEFAULT NULL,
  `status` enum('unpaid','disputed','paid','superseded') NOT NULL DEFAULT 'unpaid',
  `generated_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `clients`
--

CREATE TABLE `clients` (
  `client_id` int(11) NOT NULL,
  `first_name` varchar(50) NOT NULL,
  `last_name` varchar(50) NOT NULL,
  `address` varchar(255) NOT NULL,
  `phone` varchar(50) NOT NULL,
  `email` varchar(100) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `card_last4` char(4) NOT NULL,
  `card_expiration` varchar(7) NOT NULL,
  `registered_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `flooringproducts`
--

CREATE TABLE `flooringproducts` (
  `product_id` int(11) NOT NULL,
  `product_name` varchar(50) NOT NULL,
  `category` enum('hardwood','engineered wood','laminate','vinyl plank','ceramic tile','porcelain tile','carpet','other') NOT NULL,
  `manufacturer` varchar(100) NOT NULL,
  `material_style` varchar(100) DEFAULT NULL,
  `color` varchar(50) DEFAULT NULL,
  `unit_price` decimal(10,2) NOT NULL CHECK (`unit_price` >= 0),
  `pricing_unit` enum('sq. ft.','box','piece') NOT NULL DEFAULT 'sq. ft.',
  `dimensions` varchar(50) DEFAULT NULL,
  `sqft_per_box` decimal(8,2) DEFAULT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `negotiationmessages`
--

CREATE TABLE `negotiationmessages` (
  `message_id` int(11) NOT NULL,
  `quote_id` int(11) NOT NULL,
  `sender` enum('client','contractor') NOT NULL,
  `counter_price` decimal(10,2) DEFAULT NULL,
  `message_text` text NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `orderactuals`
--

CREATE TABLE `orderactuals` (
  `actual_id` int(11) NOT NULL,
  `order_id` int(11) NOT NULL,
  `product_id` int(11) NOT NULL,
  `estimated_qty` decimal(10,2) NOT NULL,
  `actual_qty_used` decimal(10,2) NOT NULL,
  `actual_install_date` date DEFAULT NULL,
  `completion_date` date DEFAULT NULL,
  `completion_notes` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `orders`
--

CREATE TABLE `orders` (
  `order_id` int(11) NOT NULL,
  `request_id` int(11) NOT NULL,
  `accepted_quote_id` int(11) NOT NULL,
  `client_id` int(11) NOT NULL,
  `service_address` varchar(255) NOT NULL,
  `agreed_price` decimal(10,2) NOT NULL,
  `scheduled_install_date` date DEFAULT NULL,
  `status` enum('scheduled','in progress','completed','canceled') NOT NULL DEFAULT 'scheduled',
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `payments`
--

CREATE TABLE `payments` (
  `payment_id` int(11) NOT NULL,
  `bill_id` int(11) NOT NULL,
  `client_id` int(11) NOT NULL,
  `amount_paid` decimal(10,2) NOT NULL,
  `paid_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `projectrequests`
--

CREATE TABLE `projectrequests` (
  `request_id` int(11) NOT NULL,
  `client_id` int(11) NOT NULL,
  `service_address` varchar(255) NOT NULL,
  `preferred_start_date` date DEFAULT NULL,
  `preferred_end_date` date DEFAULT NULL,
  `proposed_budget` decimal(10,2) DEFAULT NULL,
  `total_sqft` decimal(10,2) NOT NULL DEFAULT 0.00,
  `notes` text DEFAULT NULL,
  `status` enum('pending','quoted','accepted','rejected','canceled') NOT NULL DEFAULT 'pending',
  `rejection_reason` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `quoteitems`
--

CREATE TABLE `quoteitems` (
  `item_id` int(11) NOT NULL,
  `quote_id` int(11) NOT NULL,
  `product_id` int(11) DEFAULT NULL,
  `item_type` enum('material','removal','labor','underlayment','trim','stairs','delivery','other') NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `quantity` decimal(10,2) NOT NULL,
  `unit_cost` decimal(10,2) NOT NULL,
  `subtotal` decimal(10,2) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `quotes`
--

CREATE TABLE `quotes` (
  `quote_id` int(11) NOT NULL,
  `request_id` int(11) NOT NULL,
  `version_number` int(11) NOT NULL DEFAULT 1,
  `waste_percentage` decimal(5,2) NOT NULL DEFAULT 10.00,
  `est_material_cost` decimal(10,2) NOT NULL,
  `est_labor_cost` decimal(10,2) NOT NULL,
  `other_charges` decimal(10,2) NOT NULL DEFAULT 0.00,
  `total_price` decimal(10,2) NOT NULL,
  `proposed_install_window` varchar(100) DEFAULT NULL,
  `note` text DEFAULT NULL,
  `status` enum('sent','countered','accepted','rejected','canceled') NOT NULL DEFAULT 'sent',
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `requestphotos`
--

CREATE TABLE `requestphotos` (
  `photo_id` int(11) NOT NULL,
  `request_id` int(11) NOT NULL,
  `photo_url` varchar(500) NOT NULL,
  `uploaded_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `requestrooms`
--

CREATE TABLE `requestrooms` (
  `room_id` int(11) NOT NULL,
  `request_id` int(11) NOT NULL,
  `room_name` varchar(50) NOT NULL,
  `total_sqft` decimal(10,2) NOT NULL CHECK (`total_sqft` > 0),
  `product_id` int(11) NOT NULL,
  `current_flooring` varchar(50) DEFAULT NULL,
  `removal_required` tinyint(1) NOT NULL DEFAULT 0,
  `install_preference` varchar(50) DEFAULT 'straight installation'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `billrevisions`
--
ALTER TABLE `billrevisions`
  ADD PRIMARY KEY (`revision_id`),
  ADD KEY `bill_id` (`bill_id`);

--
-- Indexes for table `bills`
--
ALTER TABLE `bills`
  ADD PRIMARY KEY (`bill_id`),
  ADD KEY `order_id` (`order_id`);

--
-- Indexes for table `clients`
--
ALTER TABLE `clients`
  ADD PRIMARY KEY (`client_id`);

--
-- Indexes for table `flooringproducts`
--
ALTER TABLE `flooringproducts`
  ADD PRIMARY KEY (`product_id`);

--
-- Indexes for table `negotiationmessages`
--
ALTER TABLE `negotiationmessages`
  ADD PRIMARY KEY (`message_id`),
  ADD KEY `quote_id` (`quote_id`);

--
-- Indexes for table `orderactuals`
--
ALTER TABLE `orderactuals`
  ADD PRIMARY KEY (`actual_id`),
  ADD KEY `order_id` (`order_id`),
  ADD KEY `product_id` (`product_id`);

--
-- Indexes for table `orders`
--
ALTER TABLE `orders`
  ADD PRIMARY KEY (`order_id`),
  ADD UNIQUE KEY `accepted_quote_id` (`accepted_quote_id`),
  ADD KEY `request_id` (`request_id`),
  ADD KEY `client_id` (`client_id`);

--
-- Indexes for table `payments`
--
ALTER TABLE `payments`
  ADD PRIMARY KEY (`payment_id`),
  ADD KEY `bill_id` (`bill_id`),
  ADD KEY `client_id` (`client_id`);

--
-- Indexes for table `projectrequests`
--
ALTER TABLE `projectrequests`
  ADD PRIMARY KEY (`request_id`),
  ADD KEY `client_id` (`client_id`);

--
-- Indexes for table `quoteitems`
--
ALTER TABLE `quoteitems`
  ADD PRIMARY KEY (`item_id`),
  ADD KEY `quote_id` (`quote_id`),
  ADD KEY `product_id` (`product_id`);

--
-- Indexes for table `quotes`
--
ALTER TABLE `quotes`
  ADD PRIMARY KEY (`quote_id`),
  ADD KEY `request_id` (`request_id`);

--
-- Indexes for table `requestphotos`
--
ALTER TABLE `requestphotos`
  ADD PRIMARY KEY (`photo_id`),
  ADD KEY `request_id` (`request_id`);

--
-- Indexes for table `requestrooms`
--
ALTER TABLE `requestrooms`
  ADD PRIMARY KEY (`room_id`),
  ADD KEY `request_id` (`request_id`),
  ADD KEY `product_id` (`product_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `billrevisions`
--
ALTER TABLE `billrevisions`
  MODIFY `revision_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `bills`
--
ALTER TABLE `bills`
  MODIFY `bill_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `clients`
--
ALTER TABLE `clients`
  MODIFY `client_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `flooringproducts`
--
ALTER TABLE `flooringproducts`
  MODIFY `product_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `negotiationmessages`
--
ALTER TABLE `negotiationmessages`
  MODIFY `message_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `orderactuals`
--
ALTER TABLE `orderactuals`
  MODIFY `actual_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `orders`
--
ALTER TABLE `orders`
  MODIFY `order_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payments`
--
ALTER TABLE `payments`
  MODIFY `payment_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `projectrequests`
--
ALTER TABLE `projectrequests`
  MODIFY `request_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `quoteitems`
--
ALTER TABLE `quoteitems`
  MODIFY `item_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `quotes`
--
ALTER TABLE `quotes`
  MODIFY `quote_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `requestphotos`
--
ALTER TABLE `requestphotos`
  MODIFY `photo_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `requestrooms`
--
ALTER TABLE `requestrooms`
  MODIFY `room_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `billrevisions`
--
ALTER TABLE `billrevisions`
  ADD CONSTRAINT `billrevisions_ibfk_1` FOREIGN KEY (`bill_id`) REFERENCES `bills` (`bill_id`) ON DELETE CASCADE;

--
-- Constraints for table `bills`
--
ALTER TABLE `bills`
  ADD CONSTRAINT `bills_ibfk_1` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE;

--
-- Constraints for table `negotiationmessages`
--
ALTER TABLE `negotiationmessages`
  ADD CONSTRAINT `negotiationmessages_ibfk_1` FOREIGN KEY (`quote_id`) REFERENCES `quotes` (`quote_id`) ON DELETE CASCADE;

--
-- Constraints for table `orderactuals`
--
ALTER TABLE `orderactuals`
  ADD CONSTRAINT `orderactuals_ibfk_1` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `orderactuals_ibfk_2` FOREIGN KEY (`product_id`) REFERENCES `flooringproducts` (`product_id`);

--
-- Constraints for table `orders`
--
ALTER TABLE `orders`
  ADD CONSTRAINT `orders_ibfk_1` FOREIGN KEY (`request_id`) REFERENCES `projectrequests` (`request_id`),
  ADD CONSTRAINT `orders_ibfk_2` FOREIGN KEY (`accepted_quote_id`) REFERENCES `quotes` (`quote_id`),
  ADD CONSTRAINT `orders_ibfk_3` FOREIGN KEY (`client_id`) REFERENCES `clients` (`client_id`);

--
-- Constraints for table `payments`
--
ALTER TABLE `payments`
  ADD CONSTRAINT `payments_ibfk_1` FOREIGN KEY (`bill_id`) REFERENCES `bills` (`bill_id`),
  ADD CONSTRAINT `payments_ibfk_2` FOREIGN KEY (`client_id`) REFERENCES `clients` (`client_id`);

--
-- Constraints for table `projectrequests`
--
ALTER TABLE `projectrequests`
  ADD CONSTRAINT `projectrequests_ibfk_1` FOREIGN KEY (`client_id`) REFERENCES `clients` (`client_id`) ON DELETE CASCADE;

--
-- Constraints for table `quoteitems`
--
ALTER TABLE `quoteitems`
  ADD CONSTRAINT `quoteitems_ibfk_1` FOREIGN KEY (`quote_id`) REFERENCES `quotes` (`quote_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `quoteitems_ibfk_2` FOREIGN KEY (`product_id`) REFERENCES `flooringproducts` (`product_id`);

--
-- Constraints for table `quotes`
--
ALTER TABLE `quotes`
  ADD CONSTRAINT `quotes_ibfk_1` FOREIGN KEY (`request_id`) REFERENCES `projectrequests` (`request_id`) ON DELETE CASCADE;

--
-- Constraints for table `requestphotos`
--
ALTER TABLE `requestphotos`
  ADD CONSTRAINT `requestphotos_ibfk_1` FOREIGN KEY (`request_id`) REFERENCES `projectrequests` (`request_id`) ON DELETE CASCADE;

--
-- Constraints for table `requestrooms`
--
ALTER TABLE `requestrooms`
  ADD CONSTRAINT `requestrooms_ibfk_1` FOREIGN KEY (`request_id`) REFERENCES `projectrequests` (`request_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `requestrooms_ibfk_2` FOREIGN KEY (`product_id`) REFERENCES `flooringproducts` (`product_id`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
