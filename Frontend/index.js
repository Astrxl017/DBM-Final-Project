const API = 'http://localhost:5050';
let catalogProducts = [];

document.addEventListener('DOMContentLoaded', () => {
    loadCatalog().then(() => {
        addRoomRow(); 
    });
});

// =====================================================================
// HELPER: Dynamic Results Table 
// =====================================================================
function renderDynamicTable(title, rows) {
    document.querySelector('#result-title').textContent = title;
    const thead = document.querySelector('#result-table-head');
    const tbody = document.querySelector('#result-table-body');
    thead.innerHTML = '';
    tbody.innerHTML = '';

    if (!rows || rows.length === 0) {
        tbody.innerHTML = '<tr><td style="text-align:center;">No matching records found.</td></tr>';
        return;
    }

    const cols = Object.keys(rows[0]);
    thead.innerHTML = `<tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr>`;

    rows.forEach(row => {
        const tr = document.createElement('tr');
        tr.innerHTML = cols.map(c => {
            let val = row[c] ?? '';
            if (c === 'photos' && val) {
                return `<td>${val.split(', ').map(url => `<a href="${API}${url}" target="_blank">View Photo</a>`).join(' | ')}</td>`;
            }
            return `<td>${val}</td>`;
        }).join('');
        tbody.appendChild(tr);
    });
}

// =====================================================================
// 1. CLIENT REGISTRATION & SIGN-IN
// =====================================================================
document.querySelector('#btn-register').addEventListener('click', async () => {
    const payload = {
        first_name: document.querySelector('#reg-first-name').value.trim(),
        last_name: document.querySelector('#reg-last-name').value.trim(),
        address: document.querySelector('#reg-address').value.trim(),
        phone: document.querySelector('#reg-phone').value.trim(),
        email: document.querySelector('#reg-email').value.trim(),
        password: document.querySelector('#reg-password').value,
        credit_card_number: document.querySelector('#reg-cc-num').value.trim(),
        credit_card_expiry: document.querySelector('#reg-cc-exp').value.trim(),
        credit_card_cvv: document.querySelector('#reg-cc-cvv').value.trim()
    };

    const res = await fetch(`${API}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const json = await res.json();

    if (json.success) {
        alert(`Client registered! Generated Client ID: ${json.data.client_id}`);
        document.querySelector('#req-client-id').value = json.data.client_id;
    } else {
        alert(`Registration failed: ${json.error}`);
    }
});

document.querySelector('#btn-signin').addEventListener('click', async () => {
    const email = document.querySelector('#login-email').value.trim();
    const password = document.querySelector('#login-password').value;

    const res = await fetch(`${API}/signin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
    });
    const json = await res.json();
    const statusEl = document.querySelector('#signin-status');

    if (json.success) {
        statusEl.style.color = 'green';
        statusEl.textContent = `Signed in as ${json.user.first_name} ${json.user.last_name} (ID: ${json.user.client_id})`;
        document.querySelector('#req-client-id').value = json.user.client_id;
        document.querySelector('#req-address').value = json.user.address;
    } else {
        statusEl.style.color = 'red';
        statusEl.textContent = json.message || 'Sign-in failed.';
    }
});

// =====================================================================
// 2. FLOORING PRODUCT CATALOG CRUD
// =====================================================================
async function loadCatalog() {
    const res = await fetch(`${API}/products`);
    const json = await res.json();
    catalogProducts = json.data || [];

    const tbody = document.querySelector('#catalog-table-body');
    tbody.innerHTML = '';

    if (catalogProducts.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;">No products in catalog.</td></tr>';
        return;
    }

    catalogProducts.forEach(p => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${p.product_id}</td>
            <td>${p.product_name}</td>
            <td>${p.category}</td>
            <td>${p.brand}</td>
            <td>${p.color ?? ''}</td>
            <td>$${Number(p.unit_price).toFixed(2)} / ${p.pricing_unit}</td>
            <td>${p.dimensions ?? ''}</td>
            <td>
                <button onclick="editProduct(${p.product_id})">Edit</button>
                <button onclick="deleteProduct(${p.product_id})">Delete</button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    refreshRoomProductDropdowns();
}

document.querySelector('#btn-save-product').addEventListener('click', async () => {
    const editId = document.querySelector('#prod-edit-id').value;
    const payload = {
        product_name: document.querySelector('#prod-name').value.trim(),
        category: document.querySelector('#prod-category').value,
        brand: document.querySelector('#prod-brand').value.trim(),
        material_style: document.querySelector('#prod-style').value.trim(),
        color: document.querySelector('#prod-color').value.trim(),
        unit_price: parseFloat(document.querySelector('#prod-price').value),
        pricing_unit: document.querySelector('#prod-unit').value,
        dimensions: document.querySelector('#prod-dimensions').value.trim(),
        sqft_per_box: document.querySelector('#prod-sqft-box').value ? parseFloat(document.querySelector('#prod-sqft-box').value) : null,
        description: document.querySelector('#prod-desc').value.trim()
    };

    const url = editId ? `${API}/products/${editId}` : `${API}/products`;
    const method = editId ? 'PUT' : 'POST';

    const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const json = await res.json();

    if (json.success) {
        alert(editId ? 'Product updated!' : 'Product added!');
        resetProductForm();
        loadCatalog();
    } else {
        alert(`Error saving product: ${json.error}`);
    }
});

window.editProduct = function (id) {
    const p = catalogProducts.find(item => item.product_id === id);
    if (!p) return;

    document.querySelector('#prod-edit-id').value = p.product_id;
    document.querySelector('#prod-name').value = p.product_name;
    document.querySelector('#prod-category').value = p.category;
    document.querySelector('#prod-brand').value = p.brand;
    document.querySelector('#prod-style').value = p.material_style || '';
    document.querySelector('#prod-color').value = p.color || '';
    document.querySelector('#prod-price').value = p.unit_price;
    document.querySelector('#prod-unit').value = p.pricing_unit;
    document.querySelector('#prod-dimensions').value = p.dimensions || '';
    document.querySelector('#prod-sqft-box').value = p.sqft_per_box || '';
    document.querySelector('#prod-desc').value = p.description || '';

    document.querySelector('#btn-save-product').textContent = 'Update Product';
    document.querySelector('#btn-cancel-edit').style.display = 'inline-block';
};

window.deleteProduct = async function (id) {
    if (!confirm('Delete this product?')) return;
    const res = await fetch(`${API}/products/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
        loadCatalog();
    } else {
        alert(`Cannot delete product (it may be referenced by existing requests/orders): ${json.error}`);
    }
};

document.querySelector('#btn-cancel-edit').addEventListener('click', resetProductForm);

function resetProductForm() {
    document.querySelector('#prod-edit-id').value = '';
    ['#prod-name', '#prod-brand', '#prod-style', '#prod-color', '#prod-price', '#prod-dimensions', '#prod-sqft-box', '#prod-desc']
        .forEach(sel => document.querySelector(sel).value = '');
    document.querySelector('#btn-save-product').textContent = 'Add Product';
    document.querySelector('#btn-cancel-edit').style.display = 'none';
}

// =====================================================================
// 3. MULTI-ROOM FLOORING PROJECT REQUEST + PHOTO UPLOAD
// =====================================================================
function getProductOptionsHtml() {
    return catalogProducts
        .map(p => `<option value="${p.product_id}">${p.product_name} ($${Number(p.unit_price).toFixed(2)}/${p.pricing_unit})</option>`)
        .join('');
}

function refreshRoomProductDropdowns() {
    const html = getProductOptionsHtml();
    document.querySelectorAll('.room-product').forEach(select => {
        const prev = select.value;
        select.innerHTML = html;
        if (prev) select.value = prev;
    });
}

function addRoomRow() {
    const container = document.querySelector('#rooms-container');
    const div = document.createElement('div');
    div.className = 'room-row';
    div.innerHTML = `
        <select class="room-name">
            <option value="Living Room">Living Room</option>
            <option value="Kitchen">Kitchen</option>
            <option value="Bedroom">Bedroom</option>
            <option value="Bathroom">Bathroom</option>
            <option value="Hallway">Hallway</option>
            <option value="Basement">Basement</option>
            <option value="Stairs">Stairs</option>
            <option value="Other">Other</option>
        </select>
        <input type="number" class="room-length" placeholder="Length (ft)" step="0.1" oninput="recalcTotalSqft()" />
        <input type="number" class="room-width" placeholder="Width (ft)" step="0.1" oninput="recalcTotalSqft()" />
        <input type="number" class="room-sqft" placeholder="OR Total Sq. Ft." step="0.1" oninput="recalcTotalSqft()" />
        <select class="room-product">${getProductOptionsHtml()}</select>
        <input type="text" class="room-current-floor" placeholder="Current Flooring (optional)" />
        <label><input type="checkbox" class="room-removal" /> Remove Old Floor</label>
        <select class="room-pattern">
            <option value="straight installation">Straight Installation</option>
            <option value="diagonal tile">Diagonal Tile</option>
            <option value="herringbone">Herringbone</option>
            <option value="other">Other</option>
        </select>
        <button type="button" onclick="this.parentElement.remove(); recalcTotalSqft();">Remove</button>
    `;
    container.appendChild(div);
}

window.recalcTotalSqft = function () {
    let total = 0;
    document.querySelectorAll('.room-row').forEach(row => {
        const sqftVal = parseFloat(row.querySelector('.room-sqft').value);
        const lenVal = parseFloat(row.querySelector('.room-length').value);
        const widVal = parseFloat(row.querySelector('.room-width').value);
        if (sqftVal > 0) total += sqftVal;
        else if (lenVal > 0 && widVal > 0) total += (lenVal * widVal);
    });
    document.querySelector('#total-sqft-display').textContent = `Total Requested Sq. Ft.: ${total.toFixed(2)}`;
};

document.querySelector('#btn-add-room').addEventListener('click', addRoomRow);

document.querySelector('#btn-submit-request').addEventListener('click', async () => {
    const photoInput = document.querySelector('#req-photos');
    if (photoInput.files.length > 5) {
        alert('You can upload a maximum of 5 photos per project request.');
        return;
    }

    const rooms = [];
    document.querySelectorAll('.room-row').forEach(row => {
        rooms.push({
            room_name: row.querySelector('.room-name').value,
            length_ft: row.querySelector('.room-length').value || null,
            width_ft: row.querySelector('.room-width').value || null,
            square_footage: row.querySelector('.room-sqft').value || null,
            product_id: parseInt(row.querySelector('.room-product').value, 10),
            current_flooring_type: row.querySelector('.room-current-floor').value.trim(),
            removal_required: row.querySelector('.room-removal').checked,
            installation_preference: row.querySelector('.room-pattern').value
        });
    });

    const formData = new FormData();
    formData.append('client_id', document.querySelector('#req-client-id').value);
    formData.append('service_address', document.querySelector('#req-address').value.trim());
    formData.append('preferred_start_date', document.querySelector('#req-start-date').value);
    formData.append('preferred_end_date', document.querySelector('#req-end-date').value);
    formData.append('proposed_budget', document.querySelector('#req-budget').value);
    formData.append('notes', document.querySelector('#req-notes').value.trim());
    formData.append('rooms', JSON.stringify(rooms));

    for (const file of photoInput.files) {
        formData.append('photos', file);
    }

    const res = await fetch(`${API}/requests`, {
        method: 'POST',
        body: formData
    });
    const json = await res.json();

    if (json.success) {
        alert(`Project request #${json.data.request_id} submitted! Total Sq. Ft.: ${json.data.total_requested_sqft}`);
    } else {
        alert(`Request failed: ${json.error}`);
    }

    await loadQuoteRequests();
    await loadNegotiationRequests();
});

document.querySelector('#btn-view-requests').addEventListener('click', async () => {
    const res = await fetch(`${API}/requests`);
    const json = await res.json();
    renderDynamicTable('All Submitted Project Requests', json.data);
});

// =====================================================================
// 4. Dylan DASHBOARD QUERIES (#1, #2, #4, #6, #7)
// =====================================================================
document.querySelector('#btn-q1').addEventListener('click', async () => {
    const json = await (await fetch(`${API}/dashboard/q1`)).json();
    renderDynamicTable('Q1: Best Customers', json.data);
});

document.querySelector('#btn-q2').addEventListener('click', async () => {
    const json = await (await fetch(`${API}/dashboard/q2`)).json();
    renderDynamicTable('Q2: Window Shoppers (3+ Requests, Never Accepted)', json.data);
});

document.querySelector('#btn-q4').addEventListener('click', async () => {
    const json = await (await fetch(`${API}/dashboard/q4`)).json();
    renderDynamicTable('Q4: Registered but Inactive Clients', json.data);
});

document.querySelector('#btn-q6').addEventListener('click', async () => {
    const json = await (await fetch(`${API}/dashboard/q6`)).json();
    renderDynamicTable('Q6: Most Popular Flooring Materials', json.data);
});

document.querySelector('#btn-q7').addEventListener('click', async () => {
    const json = await (await fetch(`${API}/dashboard/q7`)).json();
    renderDynamicTable('Q7: Material Cost Analysis (Actual >= 110% of Estimate)', json.data);
});

// =====================================================================
// Mahim FRONTEND LOGIC (Quotes, Orders, Billing, Q3,5,8,9,10)
// =====================================================================

// Set Query #3's default values to the current month and year.
const annaToday = new Date();

document.querySelector('#anna-q3-month').value =
    String(annaToday.getMonth() + 1);

document.querySelector('#anna-q3-year').value =
    annaToday.getFullYear();

function renderAnnaAnalyticsTable(title, rows) {
    document.querySelector('#anna-analytics-result-title').textContent =
        title;

    const thead = document.querySelector('#anna-analytics-result-head');
    const tbody = document.querySelector('#anna-analytics-result-body');

    thead.innerHTML = '';
    tbody.innerHTML = '';

    if (!Array.isArray(rows) || rows.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');

        td.textContent = 'No matching records found.';
        td.colSpan = 1;

        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
    }

    const columns = Object.keys(rows[0]);

    const headerRow = document.createElement('tr');

    columns.forEach(column => {
        const th = document.createElement('th');
        th.textContent = column;
        headerRow.appendChild(th);
    });

    thead.appendChild(headerRow);

    rows.forEach(record => {
        const tr = document.createElement('tr');

        columns.forEach(column => {
            const td = document.createElement('td');
            const value = record[column];

            if (value === null || value === undefined) {
                td.textContent = '';
            } else if (
                /amount|price|paid/i.test(column) &&
                Number.isFinite(Number(value))
            ) {
                td.textContent = `$${Number(value).toFixed(2)}`;
            } else {
                td.textContent = String(value);
            }

            tr.appendChild(td);
        });

        tbody.appendChild(tr);
    });
}


// Common function for running Queries #3, #5, #8, #9, and #10.
async function runAnnaAnalyticsQuery(endpoint, title) {
    try {
        const res = await fetch(`${API}${endpoint}`);
        const json = await res.json();

        if (!res.ok || !json.success) {
            throw new Error(json.error || 'Dashboard query failed.');
        }

        renderAnnaAnalyticsTable(title, json.data);

    } catch (err) {
        console.error(err);

        document.querySelector('#anna-analytics-result-title').textContent =
            `${title} — Error`;

        const thead =
            document.querySelector('#anna-analytics-result-head');

        const tbody =
            document.querySelector('#anna-analytics-result-body');

        thead.innerHTML = '';
        tbody.innerHTML = '';

        const tr = document.createElement('tr');
        const td = document.createElement('td');

        td.textContent = err.message;

        tr.appendChild(td);
        tbody.appendChild(tr);
    }
}


// Query #3: This Month's Flooring Sales.
document.querySelector('#btn-anna-q3')
    .addEventListener('click', async () => {

        const month =
            document.querySelector('#anna-q3-month').value;

        const year =
            document.querySelector('#anna-q3-year').value.trim();

        if (!month || !year) {
            alert('Please select a month and enter a year.');
            return;
        }

        const params = new URLSearchParams({
            month,
            year
        });

        await runAnnaAnalyticsQuery(
            `/dashboard/q3?${params.toString()}`,
            `Query #3: Flooring Sales for ${month}/${year}`
        );
    });


// Query #5: Largest Flooring Project.
document.querySelector('#btn-anna-q5')
    .addEventListener('click', async () => {
        await runAnnaAnalyticsQuery(
            '/dashboard/q5',
            'Query #5: Largest Flooring Project'
        );
    });


// Query #8: Overdue Bills.
document.querySelector('#btn-anna-q8')
    .addEventListener('click', async () => {
        await runAnnaAnalyticsQuery(
            '/dashboard/q8',
            'Query #8: Overdue Bills'
        );
    });


// Query #9: Problem Customers.
document.querySelector('#btn-anna-q9')
    .addEventListener('click', async () => {
        await runAnnaAnalyticsQuery(
            '/dashboard/q9',
            'Query #9: Problem Customers'
        );
    });


// Query #10: Excellent Customers.
document.querySelector('#btn-anna-q10')
    .addEventListener('click', async () => {
        await runAnnaAnalyticsQuery(
            '/dashboard/q10',
            'Query #10: Excellent Customers'
        );
    });


// ============================================================
// ITEMIZED QUOTE BUILDER - REQUEST MANAGEMENT
// ============================================================

let quoteRequestDetails = null;

// Retrieve requests that are eligible for quoting.
async function loadQuoteRequests() {
    const select = document.querySelector('#quote-request-select');

    try {
        const res = await fetch(`${API}/requests`);
        const json = await res.json();

        if (!res.ok || !json.success) {
            throw new Error(json.error || 'Could not load requests.');
        }

        const eligibleRequests = (json.data || []).filter(request =>
            ['pending', 'quoted'].includes(request.status)
        );

        select.innerHTML = '';

        const defaultOption = document.createElement('option');
        defaultOption.value = '';
        defaultOption.textContent = 'Select a project request';
        select.appendChild(defaultOption);

        eligibleRequests.forEach(request => {
            const option = document.createElement('option');

            option.value = request.request_id;
            option.textContent =
                `Request #${request.request_id} - ${request.client_name} (${request.status})`;

            select.appendChild(option);
        });

    } catch (err) {
        setQuoteStatus(`Error loading requests: ${err.message}`, true);
    }
}


// Display information about the selected request.
function renderQuoteRequestDetails(details) {
    const request = details.request;
    const summary = document.querySelector('#quote-request-summary');

    summary.innerHTML = '';

    const information = [
        `Request ID: ${request.request_id}`,
        `Client: ${request.client_name}`,
        `Email: ${request.client_email}`,
        `Phone: ${request.client_phone}`,
        `Service Address: ${request.service_address}`,
        `Preferred Start Date: ${request.preferred_start_date}`,
        `Preferred End Date: ${request.preferred_end_date || 'Not specified'}`,
        `Proposed Budget: $${Number(request.proposed_budget || 0).toFixed(2)}`,
        `Total Requested Area: ${Number(request.total_requested_sqft).toFixed(2)} sq. ft.`,
        `Notes: ${request.notes || 'None'}`
    ];

    information.forEach(value => {
        const paragraph = document.createElement('p');
        paragraph.textContent = value;
        summary.appendChild(paragraph);
    });

    // Display the individual rooms.
    const tbody = document.querySelector('#quote-request-rooms-body');

    tbody.innerHTML = '';

    details.rooms.forEach(room => {
        const row = document.createElement('tr');

        const dimensions =
            room.length_ft && room.width_ft
                ? `${room.length_ft} ft x ${room.width_ft} ft`
                : 'Not provided';

        const cells = [
            room.room_name,
            dimensions,
            `${Number(room.square_footage).toFixed(2)} sq. ft.`,
            `${room.product_name} (${room.brand})`,
            `$${Number(room.unit_price).toFixed(2)} / ${room.pricing_unit}`
        ];

        cells.forEach(value => {
            const td = document.createElement('td');
            td.textContent = value;
            row.appendChild(td);
        });

        tbody.appendChild(row);
    });

    document.querySelector('#quote-request-details').style.display = 'block';

    // Use the preferred installation date as the initial suggestion.
    const installDate = String(
        request.preferred_start_date || ''
    ).slice(0, 10);

    document.querySelector('#quote-install-date').value = installDate;

    // Reset previous line items when a new request is loaded.
    document.querySelector('#quote-line-items-container').innerHTML = '';

    calculateQuoteTotals();
}


// Load the selected request from the backend.
async function loadSelectedQuoteRequest() {
    const requestId =
        document.querySelector('#quote-request-select').value;

    if (!requestId) {
        setQuoteStatus('Please select a project request.', true);
        return;
    }

    try {
        const res = await fetch(`${API}/requests/${requestId}`);
        const json = await res.json();

        if (!res.ok || !json.success) {
            throw new Error(json.error || 'Unable to load request.');
        }

        // Ensure the product catalog is available.
        if (catalogProducts.length === 0) {
            await loadCatalog();
        }

        quoteRequestDetails = json.data;

        renderQuoteRequestDetails(quoteRequestDetails);

        setQuoteStatus('Project request loaded successfully.');

    } catch (err) {
        setQuoteStatus(err.message, true);
    }
}


// Display quote-builder messages.
function setQuoteStatus(message, isError = false) {
    const status = document.querySelector('#quote-status');

    if (!status) return;

    status.textContent = message;
    status.style.color = isError ? 'red' : 'green';
}


// Initialize quote request functionality.
document.addEventListener('DOMContentLoaded', () => {
    loadQuoteRequests();
});

document.querySelector('#btn-refresh-quote-requests')
    .addEventListener('click', loadQuoteRequests);

document.querySelector('#btn-load-quote-request')
    .addEventListener('click', loadSelectedQuoteRequest);




// ============================================================
// ITEMIZED QUOTE BUILDER - DYNAMIC LINE ITEMS
// ============================================================

function createQuoteLineItemRow(item = {}) {
    const row = document.createElement('div');

    row.className = 'quote-line-item';

    row.innerHTML = `
        <label>
            Item Type
            <select class="quote-item-type">
                <option value="material">Material</option>
                <option value="removal">Removal</option>
                <option value="labor">Labor</option>
                <option value="underlayment">Underlayment</option>
                <option value="trim">Trim / Baseboard</option>
                <option value="stairs">Stairs</option>
                <option value="delivery">Delivery</option>
                <option value="other">Other / Discount</option>
            </select>
        </label>

        <label>
            Description
            <input
                type="text"
                class="quote-item-description"
                placeholder="Description"
            >
        </label>

        <label>
            Room
            <select class="quote-item-room"></select>
        </label>

        <label>
            Flooring Product
            <select class="quote-item-product"></select>
        </label>

        <label>
            Quantity
            <input
                type="number"
                class="quote-item-quantity"
                min="0.01"
                step="0.01"
                value="1"
            >
        </label>

        <label>
            Unit Cost ($)
            <input
                type="number"
                class="quote-item-unit-cost"
                step="0.01"
                value="0"
            >
        </label>

        <div>
            <span>Subtotal:</span>
            <div class="quote-item-subtotal">$0.00</div>

            <button type="button" class="btn-remove-quote-item">
                Remove
            </button>
        </div>
    `;

    const typeSelect = row.querySelector('.quote-item-type');
    const roomSelect = row.querySelector('.quote-item-room');
    const productSelect = row.querySelector('.quote-item-product');

    const quantityInput =
        row.querySelector('.quote-item-quantity');

    const unitCostInput =
        row.querySelector('.quote-item-unit-cost');

    const descriptionInput =
        row.querySelector('.quote-item-description');

    // Populate room choices.
    const emptyRoom = document.createElement('option');
    emptyRoom.value = '';
    emptyRoom.textContent = 'Select room';
    roomSelect.appendChild(emptyRoom);

    if (quoteRequestDetails) {
        quoteRequestDetails.rooms.forEach(room => {
            const option = document.createElement('option');

            option.value = room.room_id;
            option.textContent = room.room_name;

            roomSelect.appendChild(option);
        });
    }

    // Populate product choices using the existing catalog.
    const emptyProduct = document.createElement('option');
    emptyProduct.value = '';
    emptyProduct.textContent = 'Select product';
    productSelect.appendChild(emptyProduct);

    catalogProducts.forEach(product => {
        const option = document.createElement('option');

        option.value = product.product_id;

        option.textContent =
            `${product.product_name} - $${Number(product.unit_price).toFixed(2)} / ${product.pricing_unit}`;

        productSelect.appendChild(option);
    });

    // Apply initial values.
    typeSelect.value = item.item_type || 'labor';
    descriptionInput.value = item.description || '';

    roomSelect.value = item.room_id || '';
    productSelect.value = item.product_id || '';

    quantityInput.value = item.quantity ?? 1;
    unitCostInput.value = item.unit_cost ?? 0;

    // Identify automatically generated material rows.
    row.dataset.generated = item.generated
        ? 'room-material'
        : 'manual';

    if (item.generated) {
        row.dataset.baseSqft = item.base_sqft;
        row.dataset.pricingUnit = item.pricing_unit;
        row.dataset.sqftPerBox = item.sqft_per_box || '';

        // A generated material row must remain linked to its room.
        typeSelect.disabled = true;
        roomSelect.disabled = true;
    }

    // Update price and description when Anna selects a product.
    productSelect.addEventListener('change', () => {
        const product = catalogProducts.find(
            p => String(p.product_id) === productSelect.value
        );

        if (!product) {
            calculateQuoteTotals();
            return;
        }

        unitCostInput.value =
            Number(product.unit_price).toFixed(2);

        if (!descriptionInput.value.trim()) {
            descriptionInput.value = product.product_name;
        }

        if (row.dataset.generated === 'room-material') {
            row.dataset.pricingUnit = product.pricing_unit;
            row.dataset.sqftPerBox = product.sqft_per_box || '';
        }

        applyWasteFactorToGeneratedMaterials();
        calculateQuoteTotals();
    });

    quantityInput.addEventListener('input', calculateQuoteTotals);
    unitCostInput.addEventListener('input', calculateQuoteTotals);
    typeSelect.addEventListener('change', calculateQuoteTotals);
    roomSelect.addEventListener('change', calculateQuoteTotals);

    // Remove line item.
    row.querySelector('.btn-remove-quote-item')
        .addEventListener('click', () => {
            row.remove();
            calculateQuoteTotals();
        });

    calculateSingleQuoteLine(row);

    return row;
}


// Add a manually entered line item.
function addQuoteLineItemRow(item = {}) {
    if (!quoteRequestDetails) {
        setQuoteStatus('Load a project request first.', true);
        return;
    }

    const row = createQuoteLineItemRow(item);

    document.querySelector('#quote-line-items-container')
        .appendChild(row);

    calculateQuoteTotals();
}


document.querySelector('#btn-add-quote-line')
    .addEventListener('click', () => {
        addQuoteLineItemRow({
            item_type: 'labor',
            description: 'Installation labor',
            quantity: 1,
            unit_cost: 0
        });
    });




// ============================================================
// ITEMIZED QUOTE BUILDER - WASTE FACTOR CALCULATOR
// ============================================================

// Calculate one line item's subtotal.
function calculateSingleQuoteLine(row) {
    const quantity = Number(
        row.querySelector('.quote-item-quantity').value
    );

    const unitCost = Number(
        row.querySelector('.quote-item-unit-cost').value
    );

    const subtotal =
        Number.isFinite(quantity) && Number.isFinite(unitCost)
            ? quantity * unitCost
            : 0;

    row.querySelector('.quote-item-subtotal').textContent =
        `$${subtotal.toFixed(2)}`;

    return subtotal;
}


// Apply waste percentage to generated material rows.
function applyWasteFactorToGeneratedMaterials() {
    const wastePercentage = Number(
        document.querySelector('#quote-waste-percentage').value
    );

    if (
        !Number.isFinite(wastePercentage) ||
        wastePercentage < 0 ||
        wastePercentage > 100
    ) {
        setQuoteStatus(
            'Waste percentage must be between 0 and 100.',
            true
        );
        return;
    }

    const rows = document.querySelectorAll(
        '#quote-line-items-container [data-generated="room-material"]'
    );

    rows.forEach(row => {
        const baseSqft = Number(row.dataset.baseSqft);
        const pricingUnit = row.dataset.pricingUnit;
        const sqftPerBox = Number(row.dataset.sqftPerBox);

        const requiredSqft =
            baseSqft * (1 + wastePercentage / 100);

        let quantity;

        if (pricingUnit === 'sq. ft.') {
            quantity = Math.round(
                (requiredSqft + Number.EPSILON) * 100
            ) / 100;

        } else if (pricingUnit === 'box') {
            if (!Number.isFinite(sqftPerBox) || sqftPerBox <= 0) {
                setQuoteStatus(
                    'The flooring product has invalid box coverage.',
                    true
                );
                return;
            }

            quantity = Math.ceil(requiredSqft / sqftPerBox);

        } else {
            return;
        }

        row.querySelector('.quote-item-quantity').value = quantity;
    });

    calculateQuoteTotals();
}


// Calculate all quote totals.
function calculateQuoteTotals() {
    let materialTotal = 0;
    let laborTotal = 0;
    let otherTotal = 0;

    const rows = document.querySelectorAll(
        '#quote-line-items-container .quote-line-item'
    );

    rows.forEach(row => {
        const subtotal = calculateSingleQuoteLine(row);

        const type =
            row.querySelector('.quote-item-type').value;

        if (type === 'material') {
            materialTotal += subtotal;
        } else if (type === 'labor') {
            laborTotal += subtotal;
        } else {
            otherTotal += subtotal;
        }
    });

    const grandTotal =
        materialTotal + laborTotal + otherTotal;

    document.querySelector('#quote-material-total').textContent =
        `$${materialTotal.toFixed(2)}`;

    document.querySelector('#quote-labor-total').textContent =
        `$${laborTotal.toFixed(2)}`;

    document.querySelector('#quote-other-total').textContent =
        `$${otherTotal.toFixed(2)}`;

    document.querySelector('#quote-grand-total').textContent =
        `$${grandTotal.toFixed(2)}`;
}


// Recalculate when waste percentage changes.
document.querySelector('#quote-waste-percentage')
    .addEventListener('input', () => {
        applyWasteFactorToGeneratedMaterials();
    });





// ============================================================
// ITEMIZED QUOTE BUILDER - AUTOMATIC MATERIAL GENERATION
// ============================================================

function generateMaterialLinesFromRooms() {
    if (!quoteRequestDetails) {
        setQuoteStatus('Load a project request first.', true);
        return;
    }

    const wastePercentage = Number(
        document.querySelector('#quote-waste-percentage').value
    );

    if (
        !Number.isFinite(wastePercentage) ||
        wastePercentage < 0 ||
        wastePercentage > 100
    ) {
        setQuoteStatus('Enter a valid waste percentage.', true);
        return;
    }

    const container = document.querySelector(
        '#quote-line-items-container'
    );

    // Remove previous automatically generated materials.
    container.querySelectorAll(
        '[data-generated="room-material"]'
    ).forEach(row => row.remove());

    let generatedCount = 0;
    let skippedCount = 0;

    quoteRequestDetails.rooms.forEach(room => {
        const product = catalogProducts.find(
            p => Number(p.product_id) === Number(room.product_id)
        );

        if (!product) {
            skippedCount++;
            return;
        }

        const baseSqft = Number(room.square_footage);

        if (!Number.isFinite(baseSqft) || baseSqft <= 0) {
            skippedCount++;
            return;
        }

        const requiredSqft =
            baseSqft * (1 + wastePercentage / 100);

        let quantity;

        if (product.pricing_unit === 'sq. ft.') {
            quantity = Math.round(
                (requiredSqft + Number.EPSILON) * 100
            ) / 100;

        } else if (product.pricing_unit === 'box') {
            const sqftPerBox = Number(product.sqft_per_box);

            if (!Number.isFinite(sqftPerBox) || sqftPerBox <= 0) {
                skippedCount++;
                return;
            }

            quantity = Math.ceil(requiredSqft / sqftPerBox);

        } else {
            // Piece-priced products require manual quantities.
            skippedCount++;
            return;
        }

        const description =
            `Flooring material - ${room.room_name} (${product.product_name})`;

        const row = createQuoteLineItemRow({
            item_type: 'material',
            description,
            room_id: room.room_id,
            product_id: product.product_id,
            quantity,
            unit_cost: Number(product.unit_price),
            generated: true,
            base_sqft: baseSqft,
            pricing_unit: product.pricing_unit,
            sqft_per_box: product.sqft_per_box
        });

        container.appendChild(row);

        generatedCount++;
    });

    applyWasteFactorToGeneratedMaterials();
    calculateQuoteTotals();

    let message =
        `${generatedCount} material line item(s) generated.`;

    if (skippedCount > 0) {
        message +=
            ` ${skippedCount} room(s) require manual material entry.`;
    }

    setQuoteStatus(message);
}


document.querySelector('#btn-generate-material-lines')
    .addEventListener('click', generateMaterialLinesFromRooms);





// ============================================================
// ITEMIZED QUOTE BUILDER - SAVE QUOTE
// ============================================================

async function submitQuote() {
    if (!quoteRequestDetails) {
        setQuoteStatus('Select and load a project request first.', true);
        return;
    }

    const requestId =
        quoteRequestDetails.request.request_id;

    const wastePercentage = Number(
        document.querySelector('#quote-waste-percentage').value
    );

    const installDate =
        document.querySelector('#quote-install-date').value;

    const note =
        document.querySelector('#quote-note').value.trim();

    if (
        !Number.isFinite(wastePercentage) ||
        wastePercentage < 0 ||
        wastePercentage > 100
    ) {
        setQuoteStatus('Enter a valid waste percentage.', true);
        return;
    }

    if (!installDate) {
        setQuoteStatus(
            'Please specify a proposed installation date.',
            true
        );
        return;
    }

    const rows = document.querySelectorAll(
        '#quote-line-items-container .quote-line-item'
    );

    if (rows.length === 0) {
        setQuoteStatus('Add at least one quote line item.', true);
        return;
    }

    const lineItems = [];

    for (const row of rows) {
        const itemType =
            row.querySelector('.quote-item-type').value;

        const description =
            row.querySelector('.quote-item-description').value.trim();

        const roomId =
            row.querySelector('.quote-item-room').value;

        const productId =
            row.querySelector('.quote-item-product').value;

        const quantity = Number(
            row.querySelector('.quote-item-quantity').value
        );

        const unitCost = Number(
            row.querySelector('.quote-item-unit-cost').value
        );

        if (!description) {
            setQuoteStatus(
                'Every line item must have a description.',
                true
            );
            return;
        }

        if (!Number.isFinite(quantity) || quantity <= 0) {
            setQuoteStatus(
                `Enter a valid quantity for "${description}".`,
                true
            );
            return;
        }

        if (!Number.isFinite(unitCost)) {
            setQuoteStatus(
                `Enter a valid unit cost for "${description}".`,
                true
            );
            return;
        }

        if (itemType === 'material' && (!roomId || !productId)) {
            setQuoteStatus(
                'Material items must have a room and product selected.',
                true
            );
            return;
        }

        lineItems.push({
            item_type: itemType,
            description,
            room_id: roomId || null,
            product_id: productId || null,
            quantity,
            unit_cost: unitCost
        });
    }

    const payload = {
        request_id: requestId,
        waste_percentage: wastePercentage,
        proposed_install_date: installDate,
        note,
        line_items: lineItems
    };

    const submitButton =
        document.querySelector('#btn-create-quote');

    submitButton.disabled = true;

    try {
        const res = await fetch(`${API}/quotes`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const json = await res.json();

        if (!res.ok || !json.success) {
            throw new Error(
                json.error || 'Quote creation failed.'
            );
        }

        const quote = json.data;

        setQuoteStatus(
            `Quote #${quote.quote_id}, Version ${quote.version_number}, ` +
            `saved successfully. Total: $${Number(quote.total_quoted_price).toFixed(2)}`
        );

        // Refresh requests after successfully saving the quote.
        await loadQuoteRequests();

        document.querySelector('#quote-request-select').value =
            requestId;

    } catch (err) {
        setQuoteStatus(
            `Quote creation failed: ${err.message}`,
            true
        );

    } finally {
        submitButton.disabled = false;
    }
}


document.querySelector('#btn-create-quote')
    .addEventListener('click', submitQuote);






    // =====================================================================
// ISSUE #8: APPEND-ONLY QUOTE NEGOTIATION & HISTORY
// =====================================================================

let negotiationQuotes = [];
let selectedNegotiationRequestId = null;

// Load project requests into the negotiation dropdown.
async function loadNegotiationRequests() {
    const select = document.querySelector('#negotiation-request-select');

    try {
        const res = await fetch(`${API}/requests`);
        const json = await res.json();

        if (!json.success) {
            throw new Error(json.error || 'Could not load requests.');
        }

        select.innerHTML = '<option value="">Select a project request</option>';

        (json.data || []).forEach(request => {
            const option = document.createElement('option');
            option.value = request.request_id;
            option.textContent =
                `Request #${request.request_id} - ${request.client_name} (${request.status})`;

            select.appendChild(option);
        });
    } catch (err) {
        console.error(err);
        document.querySelector('#negotiation-status').textContent = err.message;
    }
}

// Load quote versions and negotiation messages for the selected request.
async function loadNegotiationHistory() {
    const requestId = document.querySelector('#negotiation-request-select').value;

    if (!requestId) {
        alert('Please select a project request.');
        return;
    }

    selectedNegotiationRequestId = Number(requestId);

    try {
        const [historyRes, messagesRes] = await Promise.all([
            fetch(`${API}/requests/${requestId}/quote-history`),
            fetch(`${API}/requests/${requestId}/negotiation`)
        ]);

        const historyJson = await historyRes.json();
        const messagesJson = await messagesRes.json();

        if (!historyJson.success) {
            throw new Error(historyJson.error || 'Could not load quote history.');
        }

        if (!messagesJson.success) {
            throw new Error(messagesJson.error || 'Could not load messages.');
        }

        negotiationQuotes = historyJson.data || [];

        renderQuoteHistory(negotiationQuotes);
        renderNegotiationMessages(messagesJson.data || []);
        populateNegotiationQuoteDropdown(negotiationQuotes);

        document.querySelector('#negotiation-status').textContent =
            `Loaded negotiation history for request #${requestId}.`;

    } catch (err) {
        console.error(err);
        document.querySelector('#negotiation-status').textContent = err.message;
    }
}

// Display all quote versions without hiding older versions.
function renderQuoteHistory(quotes) {
    const container = document.querySelector('#quote-history');
    container.innerHTML = '';

    if (!quotes.length) {
        container.innerHTML = '<p>No quotes have been created for this request.</p>';
        return;
    }

    quotes.forEach(quote => {
        const card = document.createElement('div');
        card.className = 'quote-history-card';

        const heading = document.createElement('h4');
        heading.textContent = `Quote Version ${quote.version_number}`;

        const details = document.createElement('p');
        details.textContent =
            `Quote #${quote.quote_id} | Status: ${quote.status} | ` +
            `Total: $${Number(quote.total_quoted_price).toFixed(2)} | ` +
            `Installation: ${formatNegotiationDate(quote.proposed_install_date)}`;

        const note = document.createElement('p');
        note.textContent = quote.note || 'No quote note.';

        const itemsHeading = document.createElement('strong');
        itemsHeading.textContent = 'Line Items';

        const itemsList = document.createElement('ul');

        (quote.items || []).forEach(item => {
            const li = document.createElement('li');
            li.textContent =
                `${item.description} — ${item.quantity} × ` +
                `$${Number(item.unit_cost).toFixed(2)} = ` +
                `$${Number(item.subtotal).toFixed(2)}`;
            itemsList.appendChild(li);
        });

        card.append(heading, details, note, itemsHeading, itemsList);
        container.appendChild(card);
    });
}

// Display every message in chronological order.
function renderNegotiationMessages(messages) {
    const container = document.querySelector('#negotiation-messages');
    container.innerHTML = '';

    if (!messages.length) {
        container.innerHTML = '<p>No negotiation messages yet.</p>';
        return;
    }

    messages.forEach(message => {
        const card = document.createElement('div');
        card.className = 'negotiation-message';

        const heading = document.createElement('strong');
        heading.textContent =
            `${message.sender === 'contractor' ? 'Anna / Contractor' : 'Client'} ` +
            `— ${formatNegotiationDate(message.created_at)}`;

        const body = document.createElement('p');
        body.textContent = message.message_text;

        const quoteInfo = document.createElement('p');

        if (message.version_number) {
            quoteInfo.textContent = `Related quote: Version ${message.version_number}`;
        } else {
            quoteInfo.textContent = 'General project message';
        }

        if (message.proposed_price !== null &&
            message.proposed_price !== undefined) {
            const price = document.createElement('p');
            price.textContent =
                `Proposed Price: $${Number(message.proposed_price).toFixed(2)}`;
            card.append(heading, body, quoteInfo, price);
        } else {
            card.append(heading, body, quoteInfo);
        }

        container.appendChild(card);
    });
}

// Fill the quote dropdown with the quote versions.
function populateNegotiationQuoteDropdown(quotes) {
    const select = document.querySelector('#negotiation-quote-select');
    select.innerHTML = '<option value="">No specific quote</option>';

    quotes.forEach(quote => {
        const option = document.createElement('option');
        option.value = quote.quote_id;
        option.textContent =
            `Version ${quote.version_number} - ${quote.status} - ` +
            `$${Number(quote.total_quoted_price).toFixed(2)}`;

        select.appendChild(option);
    });
}

// Send a client message/counteroffer or contractor response.
document.querySelector('#btn-send-negotiation')
    .addEventListener('click', async () => {
        if (!selectedNegotiationRequestId) {
            alert('Load a project request first.');
            return;
        }

        const sender = document.querySelector('#negotiation-sender').value;
        const quoteId = document.querySelector('#negotiation-quote-select').value;
        const messageText =
            document.querySelector('#negotiation-message-text').value.trim();

        const priceInput =
            document.querySelector('#negotiation-proposed-price').value;

        if (!messageText) {
            alert('Please enter a message.');
            return;
        }

        const payload = {
            request_id: selectedNegotiationRequestId,
            quote_id: quoteId || null,
            sender,
            message_text: messageText,
            proposed_price: priceInput === '' ? null : Number(priceInput)
        };

        try {
            const res = await fetch(`${API}/negotiation/messages`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const json = await res.json();

            if (!json.success) {
                throw new Error(json.error || 'Message could not be sent.');
            }

            document.querySelector('#negotiation-message-text').value = '';
            document.querySelector('#negotiation-proposed-price').value = '';

            document.querySelector('#negotiation-status').textContent =
                'Message saved successfully.';

            await loadNegotiationHistory();

        } catch (err) {
            alert(err.message);
        }
    });

// Accept or reject the selected current quote.
async function submitQuoteDecision(decision) {
    if (!selectedNegotiationRequestId) {
        alert('Load a project request first.');
        return;
    }

    const quoteSelect = document.querySelector('#negotiation-quote-select');
    const quoteId = Number(quoteSelect.value);

    if (!quoteId) {
        alert('Select the current quote first.');
        return;
    }

    const confirmation = decision === 'accepted'
        ? 'Accept this quote?'
        : 'Reject this quote?';

    if (!confirm(confirmation)) return;

    try {
        const res = await fetch(`${API}/quotes/decision`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                request_id: selectedNegotiationRequestId,
                quote_id: quoteId,
                decision
            })
        });

        const json = await res.json();

        if (!json.success) {
            throw new Error(json.error || 'Could not update quote status.');
        }

        alert(`Quote ${decision}.`);
        await loadNegotiationHistory();
        await loadNegotiationRequests();

    } catch (err) {
        alert(err.message);
    }
}

document.querySelector('#btn-accept-quote')
    .addEventListener('click', () => submitQuoteDecision('accepted'));

document.querySelector('#btn-reject-quote')
    .addEventListener('click', () => submitQuoteDecision('rejected'));

// Cancel the selected project request.
document.querySelector('#btn-cancel-negotiation')
    .addEventListener('click', async () => {
        if (!selectedNegotiationRequestId) {
            alert('Load a project request first.');
            return;
        }

        if (!confirm('Cancel this project request?')) return;

        try {
            const res = await fetch(
                `${API}/requests/${selectedNegotiationRequestId}/cancel`,
                { method: 'POST' }
            );

            const json = await res.json();

            if (!json.success) {
                throw new Error(json.error || 'Could not cancel request.');
            }

            alert('Project request canceled.');
            await loadNegotiationHistory();
            await loadNegotiationRequests();

        } catch (err) {
            alert(err.message);
        }
    });

// Load the negotiation when the user selects a request.
document.querySelector('#btn-load-negotiation')
    .addEventListener('click', loadNegotiationHistory);

// Format date values for display.
function formatNegotiationDate(value) {
    if (!value) return '';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value).slice(0, 10);
    }

    return date.toLocaleString();
}

// Populate the request dropdown when the page loads.
document.addEventListener('DOMContentLoaded', loadNegotiationRequests);







// =====================================================================
// ISSUE #9: FLOORING ORDERS & INSTALLATION TRACKING
// =====================================================================

function escapeOrderValue(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function formatOrderDate(value) {
    if (!value) return '';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value).slice(0, 10);
    }

    return date.toISOString().slice(0, 10);
}

function formatOrderMoney(value) {
    return `$${Number(value || 0).toFixed(2)}`;
}


// ---------------------------------------------------------------------
// Load all flooring orders into the order dropdown.
// ---------------------------------------------------------------------

async function loadOrders() {
    try {
        const res = await fetch(`${API}/orders`);
        const json = await res.json();

        if (!json.success) {
            throw new Error(json.error || 'Unable to retrieve orders.');
        }

        const select = document.querySelector('#order-select');
        const previousValue = select.value;

        select.innerHTML = '<option value="">Select an order</option>';

        json.data.forEach(order => {
            const option = document.createElement('option');

            option.value = order.order_id;

            option.textContent =
                `Order #${order.order_id} - ${order.client_name} - ${order.status}`;

            select.appendChild(option);
        });

        if (previousValue) {
            select.value = previousValue;
        }

        if (!json.data.length) {
            document.querySelector('#order-summary').textContent =
                'No flooring orders have been generated yet.';
        }

    } catch (err) {
        alert(`Unable to load orders: ${err.message}`);
    }
}


// ---------------------------------------------------------------------
// Display the order information, rooms, and flooring materials.
// ---------------------------------------------------------------------

async function loadOrderDetails() {
    const orderId = document.querySelector('#order-select').value;

    if (!orderId) {
        alert('Please select an order.');
        return;
    }

    try {
        const res = await fetch(`${API}/orders/${orderId}`);
        const json = await res.json();

        if (!json.success) {
            throw new Error(json.error || 'Unable to retrieve order.');
        }

        const { order, rooms, materials } = json.data;

        // Order summary.
        document.querySelector('#order-summary').innerHTML = `
            <p><strong>Order ID:</strong> ${escapeOrderValue(order.order_id)}</p>
            <p><strong>Client:</strong> ${escapeOrderValue(order.client_name)}</p>
            <p><strong>Email:</strong> ${escapeOrderValue(order.email)}</p>
            <p><strong>Service Address:</strong> ${escapeOrderValue(order.service_address)}</p>
            <p><strong>Request ID:</strong> ${escapeOrderValue(order.request_id)}</p>
            <p><strong>Accepted Quote:</strong> #${escapeOrderValue(order.accepted_quote_id)}</p>
            <p><strong>Quote Version:</strong> ${escapeOrderValue(order.version_number)}</p>
            <p><strong>Agreed Price:</strong> ${formatOrderMoney(order.agreed_price)}</p>
            <p><strong>Scheduled Installation:</strong> ${formatOrderDate(order.scheduled_install_date)}</p>
            <p><strong>Current Status:</strong> ${escapeOrderValue(order.status)}</p>
        `;

        // Installation tracking fields.
        document.querySelector('#order-status').value = order.status;

        document.querySelector('#actual-install-date').value =
            formatOrderDate(order.actual_install_date);

        document.querySelector('#completion-date').value =
            formatOrderDate(order.completion_date);

        document.querySelector('#completion-notes').value =
            order.completion_notes || '';

        // Rooms and areas.
        const roomBody = document.querySelector('#order-rooms-body');

        roomBody.innerHTML = '';

        if (!rooms.length) {
            roomBody.innerHTML = `
                <tr>
                    <td colspan="7">No room information available.</td>
                </tr>
            `;
        }

        rooms.forEach(room => {
            const tr = document.createElement('tr');

            tr.innerHTML = `
                <td>${escapeOrderValue(room.room_name)}</td>
                <td>${escapeOrderValue(room.length_ft ?? '')}</td>
                <td>${escapeOrderValue(room.width_ft ?? '')}</td>
                <td>${escapeOrderValue(room.square_footage ?? '')}</td>
                <td>${escapeOrderValue(room.product_name ?? '')}</td>
                <td>${room.removal_required ? 'Yes' : 'No'}</td>
                <td>${escapeOrderValue(room.installation_preference ?? '')}</td>
            `;

            roomBody.appendChild(tr);
        });

        // Materials and actual quantities.
        const materialBody =
            document.querySelector('#order-materials-body');

        materialBody.innerHTML = '';

        if (!materials.length) {
            materialBody.innerHTML = `
                <tr>
                    <td colspan="4">No flooring materials available.</td>
                </tr>
            `;
        }

        materials.forEach(material => {
            const tr = document.createElement('tr');

            const actualQuantity =
                material.actual_quantity_used ?? '';

            tr.innerHTML = `
                <td>${escapeOrderValue(material.product_name)}</td>

                <td>
                    ${escapeOrderValue(material.estimated_quantity)}
                </td>

                <td>
                    ${formatOrderMoney(material.unit_price)}
                </td>

                <td>
                    <input
                        type="number"
                        class="actual-material-quantity"
                        data-product-id="${escapeOrderValue(material.product_id)}"
                        min="0"
                        step="0.01"
                        value="${escapeOrderValue(actualQuantity)}"
                        placeholder="Enter actual quantity"
                    >
                </td>
            `;

            materialBody.appendChild(tr);
        });

        document.querySelector('#order-status-message').textContent =
            `Order #${orderId} loaded.`;

    } catch (err) {
        alert(`Unable to load order details: ${err.message}`);
    }
}


// ---------------------------------------------------------------------
// Save installation progress and completion information.
// ---------------------------------------------------------------------

async function saveOrderInstallation() {
    const orderId = document.querySelector('#order-select').value;

    if (!orderId) {
        alert('Please select an order first.');
        return;
    }

    const materials = [];

    document.querySelectorAll('.actual-material-quantity')
        .forEach(input => {
            materials.push({
                product_id: Number(input.dataset.productId),

                actual_quantity_used:
                    input.value.trim() === ''
                        ? null
                        : Number(input.value)
            });
        });

    const payload = {
        status: document.querySelector('#order-status').value,

        actual_install_date:
            document.querySelector('#actual-install-date').value || null,

        completion_date:
            document.querySelector('#completion-date').value || null,

        completion_notes:
            document.querySelector('#completion-notes').value.trim(),

        materials
    };

    try {
        const res = await fetch(
            `${API}/orders/${orderId}/installation`,
            {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            }
        );

        const json = await res.json();

        if (!json.success) {
            throw new Error(json.error || 'Unable to update order.');
        }

        document.querySelector('#order-status-message').textContent =
            `Order #${orderId} installation information saved successfully.`;

        await loadOrders();
        await loadOrderDetails();

    } catch (err) {
        alert(`Unable to save installation information: ${err.message}`);
    }
}


// ---------------------------------------------------------------------
// Connect the interface buttons.
// ---------------------------------------------------------------------

document.querySelector('#btn-load-orders')
    .addEventListener('click', loadOrders);

document.querySelector('#btn-view-order')
    .addEventListener('click', loadOrderDetails);

document.querySelector('#btn-save-order-progress')
    .addEventListener('click', saveOrderInstallation);


// Load existing orders when the page initializes.
loadOrders();



// =====================================================================
// ISSUE #10: BILLING & PAYMENT FRONTEND
// =====================================================================

function escapeBillingText(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function formatBillMoney(value) {
    return `$${Number(value || 0).toFixed(2)}`;
}

function formatBillDate(value) {
    if (!value) return '';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value).slice(0, 10);
    }

    return date.toISOString().slice(0, 10);
}

function getCurrentClientId() {
    return document.querySelector('#req-client-id').value.trim();
}


// ---------------------------------------------------------------------
// ANNA: GENERATE A BILL
// ---------------------------------------------------------------------

document.querySelector('#btn-generate-bill')
    .addEventListener('click', async () => {

        const orderId =
            document.querySelector('#bill-order-id').value;

        if (!orderId) {
            alert('Please enter a completed order ID.');
            return;
        }

        const subtotalInput =
            document.querySelector('#bill-subtotal').value;

        const payload = {
            subtotal:
                subtotalInput === ''
                    ? null
                    : Number(subtotalInput),

            adjustments: Number(
                document.querySelector('#bill-adjustments').value || 0
            ),

            notes:
                document.querySelector('#bill-notes').value.trim()
        };

        try {
            const res = await fetch(`${API}/orders/${orderId}/bills`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            const json = await res.json();

            if (!json.success) {
                throw new Error(json.error);
            }

            document.querySelector('#bill-generation-message').textContent =
                `Bill #${json.data.bill_id} generated successfully. ` +
                `Total: ${formatBillMoney(json.data.total_amount)}`;

            document.querySelector('#bill-order-id').value = '';
            document.querySelector('#bill-subtotal').value = '';
            document.querySelector('#bill-adjustments').value = '0';
            document.querySelector('#bill-notes').value = '';

            loadAnnaBills();

        } catch (err) {
            alert(`Unable to generate bill: ${err.message}`);
        }
    });


// ---------------------------------------------------------------------
// ANNA: VIEW CURRENT BILLS
// ---------------------------------------------------------------------

async function loadAnnaBills() {
    try {
        const res = await fetch(`${API}/bills`);
        const json = await res.json();

        if (!json.success) {
            throw new Error(json.error);
        }

        const tbody = document.querySelector('#anna-bills-body');

        tbody.innerHTML = '';

        if (!json.data.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7">No bills have been generated.</td>
                </tr>
            `;
            return;
        }

        json.data.forEach(bill => {
            const tr = document.createElement('tr');

            tr.innerHTML = `
                <td>${escapeBillingText(bill.bill_id)}</td>
                <td>${escapeBillingText(bill.order_id)}</td>
                <td>${escapeBillingText(bill.version_number)}</td>
                <td>${escapeBillingText(bill.client_name)}</td>
                <td>${formatBillDate(bill.bill_date)}</td>
                <td>${formatBillMoney(bill.total_amount)}</td>
                <td>${escapeBillingText(bill.status)}</td>
            `;

            tbody.appendChild(tr);
        });

    } catch (err) {
        alert(`Unable to retrieve bills: ${err.message}`);
    }
}

document.querySelector('#btn-load-bills')
    .addEventListener('click', loadAnnaBills);


// ---------------------------------------------------------------------
// ANNA: CREATE A REVISED BILL VERSION
// ---------------------------------------------------------------------

document.querySelector('#btn-revise-bill')
    .addEventListener('click', async () => {

        const billId =
            document.querySelector('#revision-bill-id').value;

        if (!billId) {
            alert('Please enter the bill ID to revise.');
            return;
        }

        const subtotalInput =
            document.querySelector('#revision-subtotal').value;

        const payload = {
            subtotal:
                subtotalInput === ''
                    ? null
                    : Number(subtotalInput),

            adjustments: Number(
                document.querySelector('#revision-adjustments').value || 0
            ),

            notes:
                document.querySelector('#revision-notes').value.trim()
        };

        try {
            const res = await fetch(
                `${API}/bills/${billId}/revise`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(payload)
                }
            );

            const json = await res.json();

            if (!json.success) {
                throw new Error(json.error);
            }

            document.querySelector('#bill-revision-message').textContent =
                `Revised Bill #${json.data.bill_id} created. ` +
                `Version ${json.data.version_number}. ` +
                `New total: ${formatBillMoney(json.data.total_amount)}`;

            document.querySelector('#revision-bill-id').value = '';
            document.querySelector('#revision-subtotal').value = '';
            document.querySelector('#revision-adjustments').value = '0';
            document.querySelector('#revision-notes').value = '';

            loadAnnaBills();

        } catch (err) {
            alert(`Unable to revise bill: ${err.message}`);
        }
    });


// ---------------------------------------------------------------------
// ANNA: VIEW BILL DISPUTES
// ---------------------------------------------------------------------

async function loadBillDisputes() {
    try {
        const res = await fetch(`${API}/bill-disputes`);
        const json = await res.json();

        if (!json.success) {
            throw new Error(json.error);
        }

        const tbody =
            document.querySelector('#anna-disputes-body');

        tbody.innerHTML = '';

        if (!json.data.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="6">No bill disputes have been submitted.</td>
                </tr>
            `;
            return;
        }

        json.data.forEach(dispute => {
            const tr = document.createElement('tr');

            tr.innerHTML = `
                <td>${escapeBillingText(dispute.dispute_id)}</td>

                <td>${escapeBillingText(dispute.bill_id)}</td>

                <td>${escapeBillingText(dispute.client_name)}</td>

                <td>${escapeBillingText(dispute.dispute_reason)}</td>

                <td>
                    ${escapeBillingText(dispute.contractor_response || 'No response yet')}
                </td>

                <td>
                    <textarea
                        id="dispute-response-${Number(dispute.dispute_id)}"
                        rows="3"
                        placeholder="Enter response..."
                    ></textarea>

                    <button
                        type="button"
                        data-respond-dispute="${Number(dispute.dispute_id)}"
                    >
                        Submit Response
                    </button>
                </td>
            `;

            tbody.appendChild(tr);
        });

    } catch (err) {
        alert(`Unable to load disputes: ${err.message}`);
    }
}

document.querySelector('#btn-load-bill-disputes')
    .addEventListener('click', loadBillDisputes);


// Anna submits a response to a dispute.
document.querySelector('#anna-disputes-body')
    .addEventListener('click', async event => {

        const button = event.target.closest('[data-respond-dispute]');

        if (!button) return;

        const disputeId = button.dataset.respondDispute;

        const response = document.querySelector(
            `#dispute-response-${disputeId}`
        ).value.trim();

        if (!response) {
            alert('Please enter a response.');
            return;
        }

        try {
            const res = await fetch(
                `${API}/bill-disputes/${disputeId}/respond`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ response })
                }
            );

            const json = await res.json();

            if (!json.success) {
                throw new Error(json.error);
            }

            alert('Dispute response saved.');

            await loadBillDisputes();
            await loadAnnaBills();

        } catch (err) {
            alert(`Unable to submit response: ${err.message}`);
        }
    });


// ---------------------------------------------------------------------
// CLIENT: VIEW ALL BILL VERSIONS
// ---------------------------------------------------------------------

async function loadClientBills() {
    const clientId = getCurrentClientId();

    if (!clientId) {
        alert('Please sign in before viewing your bills.');
        return;
    }

    try {
        const res = await fetch(
            `${API}/clients/${clientId}/bills`
        );

        const json = await res.json();

        if (!json.success) {
            throw new Error(json.error);
        }

        const tbody =
            document.querySelector('#client-bills-body');

        const disputeSelect =
            document.querySelector('#client-dispute-bill-select');

        tbody.innerHTML = '';

        disputeSelect.innerHTML =
            '<option value="">Select an unpaid bill</option>';

        if (!json.data.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7">No bills are associated with your account.</td>
                </tr>
            `;
            return;
        }

        // Determine the newest bill version for each order.
        const latestVersions = {};

        json.data.forEach(bill => {
            const orderId = bill.order_id;

            latestVersions[orderId] = Math.max(
                latestVersions[orderId] || 0,
                Number(bill.version_number)
            );
        });

        json.data.forEach(bill => {
            const isLatest =
                Number(bill.version_number) ===
                latestVersions[bill.order_id];

            const tr = document.createElement('tr');

            let actionHtml = 'Historical Version';

            if (isLatest && bill.status === 'unpaid') {
                actionHtml = `
                    <button
                        type="button"
                        data-pay-bill="${Number(bill.bill_id)}"
                    >
                        Pay Bill
                    </button>
                `;

                const option = document.createElement('option');

                option.value = bill.bill_id;

                option.textContent =
                    `Bill #${bill.bill_id} - ${formatBillMoney(bill.total_amount)}`;

                disputeSelect.appendChild(option);
            } else if (isLatest) {
                actionHtml = escapeBillingText(bill.status);
            }

            tr.innerHTML = `
                <td>${escapeBillingText(bill.bill_id)}</td>
                <td>${escapeBillingText(bill.order_id)}</td>
                <td>${escapeBillingText(bill.version_number)}</td>
                <td>${formatBillDate(bill.bill_date)}</td>
                <td>${formatBillMoney(bill.total_amount)}</td>
                <td>${escapeBillingText(bill.status)}</td>
                <td>${actionHtml}</td>
            `;

            tbody.appendChild(tr);
        });

    } catch (err) {
        alert(`Unable to retrieve your bills: ${err.message}`);
    }
}

document.querySelector('#btn-load-client-bills')
    .addEventListener('click', loadClientBills);


// ---------------------------------------------------------------------
// CLIENT: MAKE A PAYMENT
// ---------------------------------------------------------------------

document.querySelector('#client-bills-body')
    .addEventListener('click', async event => {

        const button = event.target.closest('[data-pay-bill]');

        if (!button) return;

        const billId = button.dataset.payBill;
        const clientId = getCurrentClientId();

        if (!clientId) {
            alert('Please sign in before making a payment.');
            return;
        }

        const confirmed = confirm(
            `Record payment for Bill #${billId}?`
        );

        if (!confirmed) return;

        try {
            const res = await fetch(
                `${API}/bills/${billId}/pay`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        client_id: Number(clientId)
                    })
                }
            );

            const json = await res.json();

            if (!json.success) {
                throw new Error(json.error);
            }

            document.querySelector('#client-billing-message').textContent =
                `Payment recorded for Bill #${billId}. ` +
                `Amount: ${formatBillMoney(json.data.amount_paid)}`;

            await loadClientBills();
            await loadAnnaBills();

        } catch (err) {
            alert(`Unable to record payment: ${err.message}`);
        }
    });


// ---------------------------------------------------------------------
// CLIENT: SUBMIT A BILL DISPUTE
// ---------------------------------------------------------------------

document.querySelector('#btn-submit-bill-dispute')
    .addEventListener('click', async () => {

        const clientId = getCurrentClientId();

        const billId =
            document.querySelector('#client-dispute-bill-select').value;

        const reason =
            document.querySelector('#client-dispute-reason').value.trim();

        if (!clientId) {
            alert('Please sign in before submitting a dispute.');
            return;
        }

        if (!billId || !reason) {
            alert('Please select a bill and enter your explanation.');
            return;
        }

        try {
            const res = await fetch(`${API}/bills/disputes`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    bill_id: Number(billId),
                    client_id: Number(clientId),
                    dispute_reason: reason
                })
            });

            const json = await res.json();

            if (!json.success) {
                throw new Error(json.error);
            }

            document.querySelector('#client-billing-message').textContent =
                `Dispute #${json.data.dispute_id} submitted successfully.`;

            document.querySelector('#client-dispute-reason').value = '';

            await loadClientBills();

        } catch (err) {
            alert(`Unable to submit dispute: ${err.message}`);
        }
    });


// ---------------------------------------------------------------------
// CLIENT: VIEW BILL VERSION HISTORY
// ---------------------------------------------------------------------

document.querySelector('#btn-view-bill-history')
    .addEventListener('click', async () => {

        const orderId =
            document.querySelector('#bill-history-order-id').value;

        if (!orderId) {
            alert('Please enter an order ID.');
            return;
        }

        try {
            const res = await fetch(
                `${API}/orders/${orderId}/bill-history`
            );

            const json = await res.json();

            if (!json.success) {
                throw new Error(json.error);
            }

            const tbody =
                document.querySelector('#bill-history-body');

            tbody.innerHTML = '';

            if (!json.data.length) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="8">No bill history found.</td>
                    </tr>
                `;
                return;
            }

            json.data.forEach(bill => {
                const tr = document.createElement('tr');

                tr.innerHTML = `
                    <td>${escapeBillingText(bill.bill_id)}</td>
                    <td>${escapeBillingText(bill.version_number)}</td>
                    <td>${formatBillDate(bill.bill_date)}</td>
                    <td>${formatBillMoney(bill.subtotal)}</td>
                    <td>${formatBillMoney(bill.adjustments)}</td>
                    <td>${formatBillMoney(bill.total_amount)}</td>
                    <td>${escapeBillingText(bill.status)}</td>
                    <td>${escapeBillingText(bill.notes)}</td>
                `;

                tbody.appendChild(tr);
            });

        } catch (err) {
            alert(`Unable to retrieve bill history: ${err.message}`);
        }
    });