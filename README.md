Web App Installation and Use Guide

1. Required Software
    - XAMPP with Apache and MySQL Activated
    - Node.js and npm package manager installed
    - Access to web browser

2. Database Configuration
    - Open XAMPP MySQL localhost web
    - Under database, click the import button on the top menu
    - Import setup.sql followed by seed.sql then run the imported statements to set up the SQL tables and their respective tuples

3. Project Installation Guide
    - Place or clone the project folder into your XAMPP htdocs directory
    - Open PowerShell or Command Prompt and navigate to the Backend folder
    - Install the required Node.js packages (express, mysql2, cors, dotenv, multer) npm install
    - Verify or create the .env file inside the backend.
    PORT=5050
    HOST=localhost
    DB_USER=root
    PASSWORD=
    DATABASE=flooring_db
    DB_PORT=3306


4. Initializing the Database
    - Ensure database/setup.sql has been executed first in phpMyAdmin to create flooring_db and all tables
    - Select flooring_db in phpMyAdmin and execute database/seed.sql to populate sample clients, flooring catalog products, project requests, quotes, orders, bills, and payments for testing all application workflows and dashboard queries


5. Starting the Application
    - in your terminal inside the backend start the express server. node app.js
    - Keep this terminal window open while using the website


6. Accessing the Website
    - With Apache, MySQL, and node app.js running, open your browser and go to:
http://localhost/proj2/Frontend/index.html


7. Partner Contributions
    - Dylan Crawford:
    - Designed the E-R diagram, database (database/setup.sql), and dataset (database/seed.sql)
    - Implemented Client Registration and Client Sign-In authentication
    - Built CRUD management for Anna Johnson's Flooring Product Catalog
    - Implemented Multi-Room Flooring Project Requests with automatic square-footage calculation and photo uploads
    - Implemented and integrated Anna Johnson's Dashboard Queries #1, #2, #4, #6, and #7
    - Mahim:
    - Built Anna Johnson's Itemized Quote Builder with automatic room material generation, waste-percentage calculations, and custom line items
    - Implemented Append-Only Quote Negotiation & History
    - Built Flooring Orders & Installation Tracking
    - Implemented Billing, Bill Revisions, Client Bill Disputes, Contractor Responses, and Payment Recording
    - Implemented and integrated Anna Johnson's Dashboard Queries #3, #5, #8, #9, and #10
Hours spent working together: Approximately 18–20 hours
