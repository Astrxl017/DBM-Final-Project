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
    const lastFour = document.querySelector('#reg-card-last-four').value.trim();
    const expiration = document.querySelector('#reg-card-expiration').value.trim();

    if ((lastFour || expiration) && (!lastFour || !expiration)) {
        alert('Enter both the last four digits and expiration date for the simulated card.');
        return;
    }

    const payload = {
        first_name: document.querySelector('#reg-first-name').value.trim(),
        last_name: document.querySelector('#reg-last-name').value.trim(),
        address: document.querySelector('#reg-address').value.trim(),
        phone: document.querySelector('#reg-phone').value.trim(),
        email: document.querySelector('#reg-email').value.trim(),
        password: document.querySelector('#reg-password').value,

        card_brand: lastFour ? document.querySelector('#reg-card-brand').value : '',
        card_last_four: lastFour,
        card_expiration: expiration
    };

    try {
        const res = await fetch(`${API}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const json = await res.json();

        if (!res.ok || !json.success) {
            throw new Error(json.error || 'Registration failed.');
        }

        const clientId = json.data.client_id;

        document.querySelector('#req-client-id').value = clientId;

        alert(`Client registered! Generated Client ID: ${clientId}`);

        if (json.data.saved_card) {
            renderSavedPaymentMethod(json.data.saved_card);
        }

    } catch (err) {
        alert(`Registration failed: ${err.message}`);
    }
});

document.querySelector('#btn-signin').addEventListener('click', async () => {
    const email = document.querySelector('#login-email').value.trim();
    const password = document.querySelector('#login-password').value;

    const statusEl = document.querySelector('#signin-status');

    try {
        const res = await fetch(`${API}/signin`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        const json = await res.json();

        if (!res.ok || !json.success) {
            throw new Error(json.message || json.error || 'Sign-in failed.');
        }

        const user = json.user;

        statusEl.style.color = 'green';
        statusEl.textContent =
            `Signed in as ${user.first_name} ${user.last_name} (ID: ${user.client_id})`;

        document.querySelector('#req-client-id').value = user.client_id;
        document.querySelector('#req-address').value = user.address;

        // Load this client's saved simulated payment method and bills.
        await loadSavedPaymentMethod();
        await loadClientBills();

    } catch (err) {
        statusEl.style.color = 'red';
        statusEl.textContent = err.message;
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
        sqft_per_piece: document.querySelector('#prod-sqft-piece').value ? parseFloat(document.querySelector('#prod-sqft-piece').value) : null,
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
    document.querySelector('#prod-sqft-piece').value = p.sqft_per_piece || '';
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
    ['#prod-name', '#prod-brand', '#prod-style', '#prod-color', '#prod-price', '#prod-dimensions', '#prod-sqft-box', '#prod-sqft-piece', '#prod-desc']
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

    document.querySelector('#quote-install-end-date').value =
    String(request.preferred_end_date || '').slice(0, 10);

    document.querySelector('#request-rejection-reason').value = '';
    document.querySelector('#request-rejection-status').textContent = '';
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
    const quantityInput = row.querySelector('.quote-item-quantity');
    const unitCostInput = row.querySelector('.quote-item-unit-cost');
    const descriptionInput = row.querySelector('.quote-item-description');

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

    // Populate flooring product choices.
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

    // Identify generated and manually added rows.
    row.dataset.generated = item.generated
        ? 'room-material'
        : 'manual';

    if (item.generated) {
        row.dataset.baseSqft = item.base_sqft;
        row.dataset.pricingUnit = item.pricing_unit;
        row.dataset.sqftPerBox = item.sqft_per_box || '';
        row.dataset.sqftPerPiece = item.sqft_per_piece || '';

        // Generated rows remain linked to their original room.
        typeSelect.disabled = true;
        roomSelect.disabled = true;
    }

    // Update the unit cost field based on item type.
    function updateMaterialSettings() {
        const isMaterial = typeSelect.value === 'material';

        unitCostInput.readOnly = isMaterial;

        if (isMaterial) {
            const product = catalogProducts.find(
                p => String(p.product_id) === productSelect.value
            );

            if (product) {
                unitCostInput.value =
                    Number(product.unit_price).toFixed(2);
            }
        }

        applyWasteFactorToGeneratedMaterials();
        calculateQuoteTotals();
    }

    // Update product information and recalculate material quantity.
    productSelect.addEventListener('change', () => {
        const product = catalogProducts.find(
            p => String(p.product_id) === productSelect.value
        );

        if (!product) {
            applyWasteFactorToGeneratedMaterials();
            calculateQuoteTotals();
            return;
        }

        if (typeSelect.value === 'material') {
            unitCostInput.value =
                Number(product.unit_price).toFixed(2);
        }

        if (!descriptionInput.value.trim()) {
            descriptionInput.value = product.product_name;
        }

        // Store product coverage information for all material rows.
        row.dataset.pricingUnit = product.pricing_unit;
        row.dataset.sqftPerBox = product.sqft_per_box || '';
        row.dataset.sqftPerPiece = product.sqft_per_piece || '';

        applyWasteFactorToGeneratedMaterials();
        calculateQuoteTotals();
    });

    // Recalculate when the selected room changes.
    roomSelect.addEventListener('change', () => {
        applyWasteFactorToGeneratedMaterials();
        calculateQuoteTotals();
    });

    // Recalculate when item type changes.
    typeSelect.addEventListener('change', updateMaterialSettings);

    quantityInput.addEventListener('input', calculateQuoteTotals);
    unitCostInput.addEventListener('input', calculateQuoteTotals);

    // Remove line item.
    row.querySelector('.btn-remove-quote-item')
        .addEventListener('click', () => {
            row.remove();
            calculateQuoteTotals();
        });

    // Initialize the unit cost field.
    unitCostInput.readOnly = typeSelect.value === 'material';

    if (typeSelect.value === 'material') {
        const product = catalogProducts.find(
            p => String(p.product_id) === productSelect.value
        );

        if (product) {
            unitCostInput.value =
                Number(product.unit_price).toFixed(2);

            row.dataset.pricingUnit = product.pricing_unit;
            row.dataset.sqftPerBox = product.sqft_per_box || '';
            row.dataset.sqftPerPiece = product.sqft_per_piece || '';
        }
    }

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

    // Select every material row, including manually added rows.
    const rows = document.querySelectorAll(
        '#quote-line-items-container .quote-line-item'
    );

    for (const row of rows) {
        const typeSelect = row.querySelector('.quote-item-type');

        // Ignore non-material rows.
        if (!typeSelect || typeSelect.value !== 'material') {
            continue;
        }

        const roomSelect = row.querySelector('.quote-item-room');
        const productSelect = row.querySelector('.quote-item-product');

        // A material needs both a room and a product.
        if (!roomSelect.value || !productSelect.value) {
            continue;
        }

        // Find the selected room.
        const room = quoteRequestDetails?.rooms.find(
            r => String(r.room_id) === String(roomSelect.value)
        );

        // Find the selected flooring product.
        const product = catalogProducts.find(
            p => String(p.product_id) === String(productSelect.value)
        );

        if (!room || !product) {
            continue;
        }

        const baseSqft = Number(room.square_footage);
        const pricingUnit = product.pricing_unit;
        const sqftPerBox = Number(product.sqft_per_box);
        const sqftPerPiece = Number(product.sqft_per_piece);

        if (!Number.isFinite(baseSqft) || baseSqft <= 0) {
            setQuoteStatus(
                'The selected room has invalid square footage.',
                true
            );
            return;
        }

        // Keep the selected room and product information on the row.
        row.dataset.baseSqft = baseSqft;
        row.dataset.pricingUnit = pricingUnit;
        row.dataset.sqftPerBox = product.sqft_per_box || '';
        row.dataset.sqftPerPiece = product.sqft_per_piece || '';

        // Calculate required flooring including waste.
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
                    'The selected product has invalid box coverage.',
                    true
                );
                return;
            }

            quantity = Math.ceil(requiredSqft / sqftPerBox);

        } else if (pricingUnit === 'piece') {
            if (!Number.isFinite(sqftPerPiece) || sqftPerPiece <= 0) {
                setQuoteStatus(
                    'The selected product has invalid piece coverage.',
                    true
                );
                return;
            }

            quantity = Math.ceil(requiredSqft / sqftPerPiece);

        } else {
            setQuoteStatus(
                'Unsupported flooring pricing unit.',
                true
            );
            return;
        }

        // Apply the calculated quantity to the material row.
        row.querySelector('.quote-item-quantity').value = quantity;
    }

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

        } else if (product.pricing_unit === 'piece') {
            const sqftPerPiece = Number(product.sqft_per_piece);

            if (!Number.isFinite(sqftPerPiece) || sqftPerPiece <= 0) {
                skippedCount++;
                return;
            }

            quantity = Math.ceil(requiredSqft / sqftPerPiece);

        } else {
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
            sqft_per_box: product.sqft_per_box,
            sqft_per_piece: product.sqft_per_piece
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







async function rejectProjectRequest() {
    if (!quoteRequestDetails) {
        setQuoteStatus('Load a project request first.', true);
        return;
    }

    const requestId = quoteRequestDetails.request.request_id;

    const reason = document.querySelector(
        '#request-rejection-reason'
    ).value.trim();

    const status = document.querySelector(
        '#request-rejection-status'
    );

    if (!reason) {
        status.style.color = 'red';
        status.textContent =
            'An explanation is required to reject a request.';
        return;
    }

    const confirmed = confirm(
        `Reject project request #${requestId}?`
    );

    if (!confirmed) return;

    const button = document.querySelector(
        '#btn-reject-project-request'
    );

    button.disabled = true;

    try {
        const res = await fetch(
            `${API}/requests/${requestId}/reject`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ reason })
            }
        );

        const json = await res.json();

        if (!res.ok || !json.success) {
            throw new Error(
                json.error || 'Unable to reject project request.'
            );
        }

        status.style.color = 'green';
        status.textContent =
            `Project request #${requestId} rejected successfully.`;

        document.querySelector(
            '#request-rejection-reason'
        ).value = '';

        // Refresh request lists so the rejected request
        // is no longer available for quote creation.
        await loadQuoteRequests();
        await loadNegotiationRequests();

        document.querySelector(
            '#quote-request-details'
        ).style.display = 'none';

        quoteRequestDetails = null;

    } catch (err) {
        status.style.color = 'red';
        status.textContent = err.message;

    } finally {
        button.disabled = false;
    }
}

document.querySelector('#btn-reject-project-request')
    .addEventListener('click', rejectProjectRequest);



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

    const installEndDate =
        document.querySelector('#quote-install-end-date').value;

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

        if (unitCost < 0 && itemType !== 'other') {
            setQuoteStatus(
                'Negative unit costs are only allowed for other charges or discounts.',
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

    if (installEndDate && installEndDate < installDate) {
    setQuoteStatus(
        'Installation end date cannot be earlier than the start date.',
        true
    );
    return;
}

    const payload = {
    request_id: requestId,
    waste_percentage: wastePercentage,
    proposed_install_date: installDate,
    proposed_install_end_date: installEndDate || null,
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

        // Refresh the quote-builder request dropdown.
        await loadQuoteRequests();

        document.querySelector('#quote-request-select').value =
            String(requestId);

        // Refresh the negotiation request dropdown.
        await loadNegotiationRequests();

        // Select the same request in the negotiation section.
        document.querySelector('#negotiation-request-select').value =
            String(requestId);

        selectedNegotiationRequestId = Number(requestId);

        // Load the new quote version and updated audit trail.
        await loadNegotiationHistory();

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
let negotiationTimeline = [];
let selectedNegotiationRequestId = null;
let negotiationRequestStatuses = new Map();
let negotiationQuoteStatuses = new Map();

const NEGOTIATION_TERMINAL_STATUSES = [
    'accepted',
    'rejected',
    'canceled'
];

const NEGOTIATION_QUOTE_EVENT_TYPES = [
    'sent',
    'countered',
    'accepted',
    'rejected',
    'superseded',
    'canceled'
];


// ---------------------------------------------------------------------
// GENERAL HELPERS
// ---------------------------------------------------------------------

function setNegotiationStatus(message, isError = false) {
    const status = document.querySelector('#negotiation-status');

    status.textContent = message;
    status.style.color = isError ? 'red' : 'green';
}


function formatNegotiationDate(value) {
    if (!value) {
        return 'Date unavailable';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value).replace('T', ' ').slice(0, 19);
    }

    return date.toLocaleString();
}


function formatNegotiationMoney(value) {
    const amount = Number(value);

    if (!Number.isFinite(amount)) {
        return '$0.00';
    }

    return `$${amount.toFixed(2)}`;
}


function getNegotiationArray(data, possibleKeys = []) {
    if (Array.isArray(data)) {
        return data;
    }

    if (!data || typeof data !== 'object') {
        return [];
    }

    for (const key of possibleKeys) {
        if (Array.isArray(data[key])) {
            return data[key];
        }
    }

    return [];
}


async function fetchNegotiationEndpoint(url) {
    const response = await fetch(url);

    const json = await response.json().catch(() => ({}));

    if (!response.ok || !json.success) {
        throw new Error(
            json.error || `Request failed with status ${response.status}.`
        );
    }

    return json.data;
}


// This helper is used for the optional combined audit-trail endpoint.
// If that endpoint is unavailable, the frontend falls back to combining
// the existing quote-history and negotiation-message endpoints.
async function fetchOptionalNegotiationEndpoint(url) {
    try {
        const data = await fetchNegotiationEndpoint(url);

        return {
            available: true,
            data
        };

    } catch (error) {
        return {
            available: false,
            data: null,
            error: error.message
        };
    }
}


// ---------------------------------------------------------------------
// LOAD PROJECT REQUESTS
// ---------------------------------------------------------------------

async function loadNegotiationRequests() {
    const select = document.querySelector(
        '#negotiation-request-select'
    );

    const previousValue =
        select.value ||
        (selectedNegotiationRequestId
            ? String(selectedNegotiationRequestId)
            : '');

    try {
        const data = await fetchNegotiationEndpoint(
            `${API}/requests`
        );

        const requests = getNegotiationArray(data, ['requests']);

        negotiationRequestStatuses = new Map();

        select.innerHTML = `
            <option value="">Select a project request</option>
        `;

        requests.forEach(request => {
            const requestId = String(request.request_id);
            const requestStatus = String(
                request.status || 'unknown'
            ).toLowerCase();

            negotiationRequestStatuses.set(
                requestId,
                requestStatus
            );

            const option = document.createElement('option');

            option.value = requestId;

            option.textContent =
                `Request #${requestId} - ` +
                `${request.client_name || 'Client'} ` +
                `(${requestStatus})`;

            select.appendChild(option);
        });

        // Keep the previous request selected when refreshing.
        if (
            previousValue &&
            [...select.options].some(
                option => option.value === previousValue
            )
        ) {
            select.value = previousValue;
        } else {
            select.value = '';
        }

        selectedNegotiationRequestId =
            select.value ? Number(select.value) : null;

        updateNegotiationControls();

    } catch (error) {
        setNegotiationStatus(
            `Unable to load project requests: ${error.message}`,
            true
        );
    }
}


// ---------------------------------------------------------------------
// DETERMINE THE CURRENT STATUS OF EACH QUOTE VERSION
// ---------------------------------------------------------------------

function rebuildNegotiationQuoteStatuses(timeline) {
    negotiationQuoteStatuses = new Map();

    // The combined backend timeline is returned chronologically.
    // Later QuoteEvents entries replace earlier statuses in this map.
    timeline.forEach(entry => {
        const quoteId = entry.quote_id;

        const action = String(
            entry.action ||
            entry.event_type ||
            ''
        ).toLowerCase();

        if (
            quoteId &&
            NEGOTIATION_QUOTE_EVENT_TYPES.includes(action)
        ) {
            negotiationQuoteStatuses.set(
                String(quoteId),
                action
            );
        }
    });
}


function getNegotiationQuoteStatus(quote) {
    if (!quote) {
        return 'unknown';
    }

    const eventStatus = negotiationQuoteStatuses.get(
        String(quote.quote_id)
    );

    if (eventStatus) {
        return eventStatus;
    }

    // Fallback for installations that do not yet have the combined
    // QuoteEvents timeline endpoint.
    return String(quote.status || 'unknown').toLowerCase();
}


// Return the highest quote version for this request.
function getLatestNegotiationQuote() {
    if (!negotiationQuotes.length) {
        return null;
    }

    return [...negotiationQuotes].sort((a, b) => {
        const versionDifference =
            Number(b.version_number || 0) -
            Number(a.version_number || 0);

        if (versionDifference !== 0) {
            return versionDifference;
        }

        return Number(b.quote_id || 0) -
            Number(a.quote_id || 0);
    })[0];
}


// ---------------------------------------------------------------------
// BUILD A FALLBACK TIMELINE
// ---------------------------------------------------------------------

// Used only when GET /requests/:id/negotiation-history is unavailable.
// It combines quote creation records and saved negotiation messages.
// The combined endpoint is required to display QuoteEvents such as
// accepted, rejected, superseded, and canceled as separate audit entries.

function buildFallbackNegotiationTimeline(quotes, messages) {
    const timeline = [];

    quotes.forEach(quote => {
        timeline.push({
            entry_type: 'quote_version',
            request_id: quote.request_id,
            quote_id: quote.quote_id,
            version_number: quote.version_number,
            actor: 'contractor',
            action: 'quote_created',
            message_text: quote.note || 'Quote version submitted.',
            proposed_price: quote.total_quoted_price,
            created_at: quote.created_at || quote.quote_date || null
        });
    });

    messages.forEach(message => {
        const relatedQuote = quotes.find(
            quote =>
                Number(quote.quote_id) === Number(message.quote_id)
        );

        timeline.push({
            entry_type: 'message',
            request_id: message.request_id,
            quote_id: message.quote_id,
            version_number:
                message.version_number ||
                relatedQuote?.version_number ||
                null,
            actor: message.sender || message.actor || 'unknown',
            action: 'message',
            message_text: message.message_text || '',
            proposed_price: message.proposed_price,
            created_at: message.created_at || null
        });
    });

    timeline.sort((a, b) => {
        const dateA = Date.parse(a.created_at || '');
        const dateB = Date.parse(b.created_at || '');

        if (
            Number.isFinite(dateA) &&
            Number.isFinite(dateB) &&
            dateA !== dateB
        ) {
            return dateA - dateB;
        }

        const valueA = String(a.created_at || '');
        const valueB = String(b.created_at || '');

        return valueA.localeCompare(valueB);
    });

    return timeline;
}


// ---------------------------------------------------------------------
// LOAD QUOTE VERSIONS AND THE NEGOTIATION AUDIT TRAIL
// ---------------------------------------------------------------------

async function loadNegotiationHistory() {
    const requestId = document.querySelector(
        '#negotiation-request-select'
    ).value;

    if (!requestId) {
        setNegotiationStatus(
            'Please select a project request.',
            true
        );
        return;
    }

    selectedNegotiationRequestId = Number(requestId);

    try {
        // Load every quote version.
        const quoteData = await fetchNegotiationEndpoint(
            `${API}/requests/${requestId}/quote-history`
        );

        negotiationQuotes = getNegotiationArray(
            quoteData,
            ['quotes', 'history']
        );

        // Preferred endpoint: returns QuoteEvents and
        // NegotiationMessages together in chronological order.
        const timelineResult =
            await fetchOptionalNegotiationEndpoint(
                `${API}/requests/${requestId}/negotiation-history`
            );

        let hasCompleteAuditTrail = false;

        if (timelineResult.available) {
            negotiationTimeline = getNegotiationArray(
                timelineResult.data,
                ['timeline', 'history', 'messages']
            );

            hasCompleteAuditTrail = true;

        } else {
            // Compatibility fallback using the existing message endpoint.
            const messageResult =
                await fetchOptionalNegotiationEndpoint(
                    `${API}/requests/${requestId}/negotiation`
                );

            const messages = messageResult.available
                ? getNegotiationArray(
                    messageResult.data,
                    ['messages']
                )
                : [];

            negotiationTimeline =
                buildFallbackNegotiationTimeline(
                    negotiationQuotes,
                    messages
                );
        }

        rebuildNegotiationQuoteStatuses(
            negotiationTimeline
        );

        renderQuoteHistory(negotiationQuotes);

        renderNegotiationTimeline(
            negotiationTimeline
        );

        populateNegotiationQuoteDropdown(
            negotiationQuotes
        );

        updateNegotiationControls();

        if (hasCompleteAuditTrail) {
            setNegotiationStatus(
                `Loaded complete negotiation history for request #${requestId}.`
            );
        } else {
            setNegotiationStatus(
                `Loaded quote versions and messages for request #${requestId}. ` +
                `The combined negotiation-history endpoint is not available, ` +
                `so separate quote lifecycle events may not appear in the timeline.`,
                true
            );
        }

    } catch (error) {
        console.error(error);

        setNegotiationStatus(
            `Unable to load negotiation history: ${error.message}`,
            true
        );
    }
}


// ---------------------------------------------------------------------
// DISPLAY ALL QUOTE VERSIONS
// ---------------------------------------------------------------------

function renderQuoteHistory(quotes) {
    const container = document.querySelector('#quote-history');

    container.innerHTML = '';

    if (!quotes.length) {
        container.innerHTML = `
            <p>No quotes have been created for this project request.</p>
        `;
        return;
    }

    const sortedQuotes = [...quotes].sort((a, b) => {
        return Number(a.version_number || 0) -
            Number(b.version_number || 0);
    });

    sortedQuotes.forEach(quote => {
        const card = document.createElement('div');

        card.className = 'quote-history-card';

        card.style.border = '1px solid #ccc';
        card.style.padding = '12px';
        card.style.margin = '12px 0';
        card.style.borderRadius = '4px';

        const heading = document.createElement('h4');

        heading.textContent =
            `Quote Version ${quote.version_number}`;

        const status = getNegotiationQuoteStatus(quote);

        const details = document.createElement('p');

        details.textContent =
            `Quote #${quote.quote_id} | ` +
            `Status: ${status} | ` +
            `Total: ${formatNegotiationMoney(
                quote.total_quoted_price
            )}`;

        const installation = document.createElement('p');

        installation.textContent =
            `Proposed Installation: ` +
            `${String(quote.proposed_install_date || 'Not specified').slice(0, 10)}`;

        const created = document.createElement('p');

        created.textContent =
            `Quote Created: ${formatNegotiationDate(
                quote.created_at
            )}`;

        const note = document.createElement('p');

        note.textContent = quote.note || 'No additional quote notes.';

        const itemsHeading = document.createElement('strong');

        itemsHeading.textContent = 'Quote Line Items';

        const itemsList = document.createElement('ul');

        const items = quote.items || [];

        if (!items.length) {
            const li = document.createElement('li');

            li.textContent = 'No line items available.';

            itemsList.appendChild(li);

        } else {
            items.forEach(item => {
                const li = document.createElement('li');

                li.textContent =
                    `${item.description || item.item_type || 'Quote item'} — ` +
                    `${item.quantity} × ` +
                    `${formatNegotiationMoney(item.unit_cost)} = ` +
                    `${formatNegotiationMoney(item.subtotal)}`;

                itemsList.appendChild(li);
            });
        }

        card.append(
            heading,
            details,
            installation,
            created,
            note,
            itemsHeading,
            itemsList
        );

        container.appendChild(card);
    });
}


// ---------------------------------------------------------------------
// DISPLAY THE COMPLETE CHRONOLOGICAL AUDIT TRAIL
// ---------------------------------------------------------------------

function getNegotiationActorLabel(actor) {
    const normalized = String(actor || '').toLowerCase();

    if (normalized === 'contractor') {
        return 'Anna / Contractor';
    }

    if (normalized === 'client') {
        return 'Client';
    }

    if (normalized === 'system') {
        return 'System';
    }

    return actor || 'Unknown';
}


function getNegotiationActionLabel(action, entryType) {
    const labels = {
        sent: 'Quote Submitted',
        countered: 'Counterproposal Recorded',
        accepted: 'Quote Accepted',
        rejected: 'Quote Rejected',
        superseded: 'Quote Superseded',
        canceled: 'Quote Canceled',
        message: 'Negotiation Message',
        quote_created: 'Quote Version Created'
    };

    const normalized = String(action || '').toLowerCase();

    if (labels[normalized]) {
        return labels[normalized];
    }

    if (entryType === 'message') {
        return 'Negotiation Message';
    }

    return 'Negotiation Update';
}


function renderNegotiationTimeline(timeline) {
    const container = document.querySelector(
        '#negotiation-messages'
    );

    container.innerHTML = '';

    if (!timeline.length) {
        container.innerHTML = `
            <p>No negotiation events or messages have been recorded yet.</p>
        `;
        return;
    }

    timeline.forEach(entry => {
        const card = document.createElement('div');

        card.className = 'negotiation-message';

        card.style.border = '1px solid #ccc';
        card.style.padding = '12px';
        card.style.margin = '12px 0';
        card.style.borderRadius = '4px';

        const heading = document.createElement('h4');

        const actionLabel = getNegotiationActionLabel(
            entry.action || entry.event_type,
            entry.entry_type
        );

        const actorLabel = getNegotiationActorLabel(
            entry.actor || entry.sender
        );

        heading.textContent =
            `${actionLabel} — ${actorLabel}`;

        const date = document.createElement('p');

        date.textContent =
            `Date: ${formatNegotiationDate(entry.created_at)}`;

        card.append(heading, date);

        if (entry.version_number) {
            const version = document.createElement('p');

            version.textContent =
                `Related Quote: Version ${entry.version_number}`;

            card.appendChild(version);

        } else if (entry.quote_id) {
            const quoteId = document.createElement('p');

            quoteId.textContent =
                `Related Quote ID: ${entry.quote_id}`;

            card.appendChild(quoteId);
        }

        if (entry.message_text) {
            const message = document.createElement('p');

            message.textContent = entry.message_text;

            card.appendChild(message);
        }

        if (
            entry.proposed_price !== null &&
            entry.proposed_price !== undefined
        ) {
            const price = document.createElement('p');

            price.textContent =
                `Proposed Price: ${formatNegotiationMoney(
                    entry.proposed_price
                )}`;

            card.appendChild(price);
        }

        container.appendChild(card);
    });
}


// ---------------------------------------------------------------------
// POPULATE THE RELATED QUOTE DROPDOWN
// ---------------------------------------------------------------------

function populateNegotiationQuoteDropdown(quotes) {
    const select = document.querySelector(
        '#negotiation-quote-select'
    );

    const previousValue = select.value;

    select.innerHTML = `
        <option value="">No specific quote</option>
    `;

    const sortedQuotes = [...quotes].sort((a, b) => {
        return Number(a.version_number || 0) -
            Number(b.version_number || 0);
    });

    sortedQuotes.forEach(quote => {
        const option = document.createElement('option');

        const status = getNegotiationQuoteStatus(quote);

        option.value = quote.quote_id;

        option.textContent =
            `Version ${quote.version_number} - ` +
            `${status} - ` +
            `${formatNegotiationMoney(
                quote.total_quoted_price
            )}`;

        select.appendChild(option);
    });

    // Prefer the previously selected quote if it still exists.
    if (
        previousValue &&
        [...select.options].some(
            option => option.value === previousValue
        )
    ) {
        select.value = previousValue;

    } else {
        const latestQuote = getLatestNegotiationQuote();

        select.value = latestQuote
            ? String(latestQuote.quote_id)
            : '';
    }
}


// ---------------------------------------------------------------------
// ENABLE OR DISABLE CONTROLS BASED ON REQUEST AND QUOTE STATUS
// ---------------------------------------------------------------------

function updateNegotiationControls() {
    const requestId = selectedNegotiationRequestId;

    const requestStatus = requestId
        ? negotiationRequestStatuses.get(String(requestId))
        : null;

    const requestIsActive =
        ['pending', 'quoted'].includes(
            String(requestStatus || '').toLowerCase()
        );

    const latestQuote = getLatestNegotiationQuote();

    const latestQuoteStatus = latestQuote
        ? getNegotiationQuoteStatus(latestQuote)
        : 'unknown';

    const selectedQuoteId = document.querySelector(
        '#negotiation-quote-select'
    ).value;

    const selectedQuoteIsLatest =
        latestQuote &&
        String(latestQuote.quote_id) === String(selectedQuoteId);

    const canDecide =
        requestIsActive &&
        latestQuote &&
        latestQuoteStatus === 'sent' &&
        selectedQuoteIsLatest;

    document.querySelector(
        '#btn-accept-quote'
    ).disabled = !canDecide;

    document.querySelector(
        '#btn-reject-quote'
    ).disabled = !canDecide;

    document.querySelector(
        '#btn-cancel-negotiation'
    ).disabled = !requestIsActive;

    document.querySelector(
        '#btn-send-negotiation'
    ).disabled = !requestIsActive;

    document.querySelector(
        '#negotiation-sender'
    ).disabled = !requestIsActive;

    document.querySelector(
        '#negotiation-quote-select'
    ).disabled = !requestIsActive;

    document.querySelector(
        '#negotiation-message-text'
    ).disabled = !requestIsActive;

    document.querySelector(
        '#negotiation-proposed-price'
    ).disabled = !requestIsActive;

    document.querySelector(
        '#negotiation-cancel-note'
    ).disabled = !requestIsActive;

    const decisionStatus = document.querySelector(
        '#negotiation-status'
    );

    if (
        requestIsActive &&
        latestQuote &&
        latestQuoteStatus !== 'sent'
    ) {
        decisionStatus.dataset.quoteStatus = latestQuoteStatus;
    } else {
        decisionStatus.dataset.quoteStatus = '';
    }
}


// ---------------------------------------------------------------------
// HANDLE REQUEST SELECTION
// ---------------------------------------------------------------------

document.querySelector('#negotiation-request-select')
    .addEventListener('change', () => {
        const requestId = document.querySelector(
            '#negotiation-request-select'
        ).value;

        selectedNegotiationRequestId =
            requestId ? Number(requestId) : null;

        negotiationQuotes = [];
        negotiationTimeline = [];
        negotiationQuoteStatuses = new Map();

        document.querySelector('#quote-history').innerHTML = `
            <p>Load the selected request to view its quote versions.</p>
        `;

        document.querySelector('#negotiation-messages').innerHTML = `
            <p>Load the selected request to view its audit trail.</p>
        `;

        document.querySelector('#negotiation-quote-select').innerHTML = `
            <option value="">No specific quote</option>
        `;

        updateNegotiationControls();
    });


// ---------------------------------------------------------------------
// SEND CLIENT COUNTERPROPOSALS, NOTES, OR ANNA'S RESPONSES
// ---------------------------------------------------------------------

document.querySelector('#btn-send-negotiation')
    .addEventListener('click', async () => {

        if (!selectedNegotiationRequestId) {
            setNegotiationStatus(
                'Select and load a project request first.',
                true
            );
            return;
        }

        const sender = document.querySelector(
            '#negotiation-sender'
        ).value;

        const quoteId = document.querySelector(
            '#negotiation-quote-select'
        ).value;

        const messageText = document.querySelector(
            '#negotiation-message-text'
        ).value.trim();

        const priceInput = document.querySelector(
            '#negotiation-proposed-price'
        ).value.trim();

        if (!messageText) {
            setNegotiationStatus(
                'Enter a message or counterproposal note.',
                true
            );
            return;
        }

        let proposedPrice = null;

        if (priceInput !== '') {
            proposedPrice = Number(priceInput);

            if (
                !Number.isFinite(proposedPrice) ||
                proposedPrice < 0
            ) {
                setNegotiationStatus(
                    'Enter a valid non-negative proposed price.',
                    true
                );
                return;
            }

            if (!quoteId) {
                setNegotiationStatus(
                    'Select the quote version related to the counterproposal.',
                    true
                );
                return;
            }
        }

        const payload = {
            request_id: selectedNegotiationRequestId,
            quote_id: quoteId ? Number(quoteId) : null,
            sender,
            message_text: messageText,
            proposed_price: proposedPrice
        };

        const button = document.querySelector(
            '#btn-send-negotiation'
        );

        button.disabled = true;

        try {
            const response = await fetch(
                `${API}/negotiation/messages`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(payload)
                }
            );

            const json = await response.json();

            if (!response.ok || !json.success) {
                throw new Error(
                    json.error || 'Unable to save negotiation message.'
                );
            }

            document.querySelector(
                '#negotiation-message-text'
            ).value = '';

            document.querySelector(
                '#negotiation-proposed-price'
            ).value = '';

            setNegotiationStatus(
                'Negotiation message or counterproposal saved.'
            );

            await loadNegotiationHistory();

        } catch (error) {
            setNegotiationStatus(
                `Unable to send message: ${error.message}`,
                true
            );

        } finally {
            updateNegotiationControls();
        }
    });


// ---------------------------------------------------------------------
// ACCEPT OR REJECT THE LATEST QUOTE VERSION
// ---------------------------------------------------------------------

async function submitQuoteDecision(decision) {
    if (!selectedNegotiationRequestId) {
        setNegotiationStatus(
            'Select a project request first.',
            true
        );
        return;
    }

    const latestQuote = getLatestNegotiationQuote();

    if (!latestQuote) {
        setNegotiationStatus(
            'There is no quote available for this request.',
            true
        );
        return;
    }

    const latestStatus = getNegotiationQuoteStatus(
        latestQuote
    );

    if (latestStatus !== 'sent') {
        setNegotiationStatus(
            'Only the latest quote with a sent status can be accepted or rejected.',
            true
        );
        return;
    }

    const confirmation = decision === 'accepted'
        ? `Accept quote version ${latestQuote.version_number}?`
        : `Reject quote version ${latestQuote.version_number} and end this request?`;

    if (!confirm(confirmation)) {
        return;
    }

    const payload = {
        request_id: selectedNegotiationRequestId,
        quote_id: Number(latestQuote.quote_id),
        decision
    };

    const acceptButton = document.querySelector(
        '#btn-accept-quote'
    );

    const rejectButton = document.querySelector(
        '#btn-reject-quote'
    );

    acceptButton.disabled = true;
    rejectButton.disabled = true;

    try {
        const response = await fetch(
            `${API}/quotes/decision`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            }
        );

        const json = await response.json();

        if (!response.ok || !json.success) {
            throw new Error(
                json.error || 'Unable to save quote decision.'
            );
        }

        setNegotiationStatus(
            decision === 'accepted'
                ? 'Quote accepted successfully.'
                : 'Quote rejected. The project request has been ended.'
        );

        await loadNegotiationRequests();
        await loadNegotiationHistory();

    } catch (error) {
        setNegotiationStatus(
            `Unable to save quote decision: ${error.message}`,
            true
        );

    } finally {
        updateNegotiationControls();
    }
}


document.querySelector('#btn-accept-quote')
    .addEventListener('click', () => {
        submitQuoteDecision('accepted');
    });


document.querySelector('#btn-reject-quote')
    .addEventListener('click', () => {
        submitQuoteDecision('rejected');
    });


// ---------------------------------------------------------------------
// CANCEL THE PROJECT REQUEST
// ---------------------------------------------------------------------

document.querySelector('#btn-cancel-negotiation')
    .addEventListener('click', async () => {

        if (!selectedNegotiationRequestId) {
            setNegotiationStatus(
                'Select a project request first.',
                true
            );
            return;
        }

        const cancellationNote = document.querySelector(
            '#negotiation-cancel-note'
        ).value.trim();

        if (
            !confirm(
                'Cancel this project request and end its negotiation?'
            )
        ) {
            return;
        }

        const button = document.querySelector(
            '#btn-cancel-negotiation'
        );

        button.disabled = true;

        try {
            const response = await fetch(
                `${API}/requests/${selectedNegotiationRequestId}/cancel`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        message_text: cancellationNote,
                        reason: cancellationNote
                    })
                }
            );

            const json = await response.json();

            if (!response.ok || !json.success) {
                throw new Error(
                    json.error || 'Unable to cancel project request.'
                );
            }

            document.querySelector(
                '#negotiation-cancel-note'
            ).value = '';

            setNegotiationStatus(
                'Project request canceled successfully.'
            );

            await loadNegotiationRequests();
            await loadNegotiationHistory();

        } catch (error) {
            setNegotiationStatus(
                `Unable to cancel project request: ${error.message}`,
                true
            );

        } finally {
            updateNegotiationControls();
        }
    });


// ---------------------------------------------------------------------
// BUTTON TO LOAD THE SELECTED REQUEST'S HISTORY
// ---------------------------------------------------------------------

document.querySelector('#btn-load-negotiation').addEventListener('click', loadNegotiationHistory);

    // Recalculate decision-button availability whenever a quote changes.
document.querySelector('#negotiation-quote-select').addEventListener('change', updateNegotiationControls);

// ---------------------------------------------------------------------
// INITIALIZE ISSUE #8
// ---------------------------------------------------------------------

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

    // SQL DATE values returned as strings.
    if (typeof value === 'string') {
        return value.slice(0, 10);
    }

    // Handle JavaScript Date objects.
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return '';
    }

    return date.toISOString().slice(0, 10);
}

function formatOrderMoney(value) {
    return `$${Number(value || 0).toFixed(2)}`;
}


// ---------------------------------------------------------------------
// LOAD ALL FLOORING ORDERS
// ---------------------------------------------------------------------

async function loadOrders() {
    try {
        const res = await fetch(`${API}/orders`);
        const json = await res.json();

        if (!res.ok || !json.success) {
            throw new Error(
                json.error || 'Unable to retrieve orders.'
            );
        }

        const select = document.querySelector('#order-select');
        const previousValue = select.value;

        select.innerHTML = `
            <option value="">Select an order</option>
        `;

        (json.data || []).forEach(order => {
            const option = document.createElement('option');

            option.value = order.order_id;

            option.textContent =
                `Order #${order.order_id} - ` +
                `${order.client_name} - ${order.status}`;

            select.appendChild(option);
        });

        // Preserve the previously selected order if it still exists.
        if (previousValue) {
            select.value = previousValue;
        }

        if (!json.data || json.data.length === 0) {
            document.querySelector('#order-summary').textContent =
                'No flooring orders have been generated yet.';
        }

    } catch (err) {
        document.querySelector('#order-status-message').textContent =
            `Unable to load orders: ${err.message}`;
    }
}


// ---------------------------------------------------------------------
// DISPLAY ORDER SUMMARY
// ---------------------------------------------------------------------

function renderOrderSummary(order) {
    const clientName = [
        order.client_first_name_snapshot,
        order.client_last_name_snapshot
    ].filter(Boolean).join(' ');

    const summary = document.querySelector('#order-summary');

    summary.innerHTML = `
        <p>
            <strong>Order ID:</strong>
            ${escapeOrderValue(order.order_id)}
        </p>

        <p>
            <strong>Request ID:</strong>
            ${escapeOrderValue(order.request_id)}
        </p>

        <p>
            <strong>Client:</strong>
            ${escapeOrderValue(clientName || 'Not available')}
        </p>

        <p>
            <strong>Client Email:</strong>
            ${escapeOrderValue(order.client_email_snapshot || '')}
        </p>

        <p>
            <strong>Client Phone:</strong>
            ${escapeOrderValue(order.client_phone_snapshot || '')}
        </p>

        <p>
            <strong>Client Mailing Address:</strong>
            ${escapeOrderValue(order.client_address_snapshot || '')}
        </p>

        <p>
            <strong>Service Address:</strong>
            ${escapeOrderValue(order.service_address)}
        </p>

        <p>
            <strong>Accepted Quote ID:</strong>
            ${escapeOrderValue(order.accepted_quote_id)}
        </p>

        <p>
            <strong>Accepted Quote Version:</strong>
            ${escapeOrderValue(order.accepted_quote_version)}
        </p>

        <p>
            <strong>Agreed Price:</strong>
            ${formatOrderMoney(order.agreed_price)}
        </p>

        <p>
            <strong>Scheduled Installation Start:</strong>
            ${formatOrderDate(order.scheduled_install_date)}
        </p>

        <p>
            <strong>Scheduled Installation End:</strong>
            ${formatOrderDate(order.scheduled_install_end_date) || 'Not specified'}
        </p>

        <p>
            <strong>Actual Installation Date:</strong>
            ${formatOrderDate(order.actual_install_date) || 'Not recorded'}
        </p>

        <p>
            <strong>Completion Date:</strong>
            ${formatOrderDate(order.completion_date) || 'Not completed'}
        </p>

        <p>
            <strong>Current Status:</strong>
            ${escapeOrderValue(order.status)}
        </p>

        <p>
            <strong>Completion Notes:</strong>
            ${escapeOrderValue(order.completion_notes || 'None')}
        </p>
    `;
}


// ---------------------------------------------------------------------
// DISPLAY ACCEPTED QUOTE SNAPSHOT
// ---------------------------------------------------------------------

function renderAcceptedQuote(acceptedQuote) {
    const summary = document.querySelector('#order-quote-summary');
    const tbody = document.querySelector('#order-quote-items-body');

    summary.innerHTML = '';
    tbody.innerHTML = '';

    if (!acceptedQuote) {
        summary.textContent =
            'Accepted quote information is unavailable.';

        return;
    }

    const quoteInformation = [
        `Quote ID: ${acceptedQuote.quote_id}`,
        `Version: ${acceptedQuote.version_number}`,
        `Waste Percentage: ${acceptedQuote.waste_percentage}%`,
        `Estimated Material Cost: ${formatOrderMoney(acceptedQuote.estimated_material_cost)}`,
        `Estimated Labor Cost: ${formatOrderMoney(acceptedQuote.estimated_labor_cost)}`,
        `Other Charges / Discounts: ${formatOrderMoney(acceptedQuote.other_charges_discounts)}`,
        `Total Accepted Price: ${formatOrderMoney(acceptedQuote.total_quoted_price)}`,
        `Proposed Installation Start: ${formatOrderDate(acceptedQuote.proposed_install_date)}`,
        `Proposed Installation End: ${formatOrderDate(acceptedQuote.proposed_install_end_date) || 'Not specified'}`,
        `Quote Notes: ${acceptedQuote.note || 'None'}`
    ];

    quoteInformation.forEach(value => {
        const paragraph = document.createElement('p');
        paragraph.textContent = value;
        summary.appendChild(paragraph);
    });

    const items = acceptedQuote.items || [];

    if (items.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7">No accepted quote line items are available.</td>
            </tr>
        `;

        return;
    }

    items.forEach(item => {
        const tr = document.createElement('tr');

        const values = [
            item.item_type,
            item.description,
            item.room_name || 'Not assigned',
            item.product_name || 'Not applicable',
            item.quantity,
            formatOrderMoney(item.unit_cost),
            formatOrderMoney(item.subtotal)
        ];

        values.forEach(value => {
            const td = document.createElement('td');
            td.textContent = value ?? '';
            tr.appendChild(td);
        });

        tbody.appendChild(tr);
    });
}


// ---------------------------------------------------------------------
// DISPLAY ROOMS AND AREAS
// ---------------------------------------------------------------------

function renderOrderRooms(rooms) {
    const tbody = document.querySelector('#order-rooms-body');

    tbody.innerHTML = '';

    if (!rooms || rooms.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7">No room information available.</td>
            </tr>
        `;

        return;
    }

    rooms.forEach(room => {
        const tr = document.createElement('tr');

        const values = [
            room.room_name,
            room.length_ft ?? '',
            room.width_ft ?? '',
            room.square_footage ?? '',
            room.product_name ?? '',
            room.removal_required ? 'Yes' : 'No',
            room.installation_preference ?? ''
        ];

        values.forEach(value => {
            const td = document.createElement('td');
            td.textContent = value;
            tr.appendChild(td);
        });

        tbody.appendChild(tr);
    });
}


// ---------------------------------------------------------------------
// DISPLAY ORDER MATERIALS AND ACTUAL QUANTITY INPUTS
// ---------------------------------------------------------------------

function renderOrderMaterials(materials) {
    const tbody = document.querySelector('#order-materials-body');

    tbody.innerHTML = '';

    if (!materials || materials.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6">No flooring materials available for this order.</td>
            </tr>
        `;

        return;
    }

    materials.forEach(material => {
        const tr = document.createElement('tr');

        // Room.
        const roomCell = document.createElement('td');
        roomCell.textContent = material.room_name || 'Not assigned';

        // Product.
        const productCell = document.createElement('td');
        productCell.textContent = material.product_name || '';

        // Pricing unit.
        const unitCell = document.createElement('td');
        unitCell.textContent = material.pricing_unit || '';

        // Expected quantity.
        const estimatedCell = document.createElement('td');
        estimatedCell.textContent = material.estimated_quantity;

        // Unit price.
        const priceCell = document.createElement('td');
        priceCell.textContent = formatOrderMoney(material.unit_price);

        // Actual quantity input.
        const actualCell = document.createElement('td');

        const actualInput = document.createElement('input');

        actualInput.type = 'number';
        actualInput.className = 'actual-material-quantity';

        actualInput.dataset.orderMaterialId =
            material.order_material_id;

        actualInput.min = '0';
        actualInput.step = '0.01';

        actualInput.placeholder = 'Enter actual quantity';

        actualInput.value =
            material.actual_quantity_used ?? '';

        actualCell.appendChild(actualInput);

        tr.append(
            roomCell,
            productCell,
            unitCell,
            estimatedCell,
            priceCell,
            actualCell
        );

        tbody.appendChild(tr);
    });
}


// ---------------------------------------------------------------------
// LOAD SELECTED ORDER DETAILS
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

        if (!res.ok || !json.success) {
            throw new Error(
                json.error || 'Unable to retrieve order.'
            );
        }

        const {
            order,
            acceptedQuote,
            rooms,
            materials
        } = json.data;

        // Display all order information.
        renderOrderSummary(order);

        // Display the accepted quote and its original line items.
        renderAcceptedQuote(acceptedQuote);

        // Display the rooms associated with the project.
        renderOrderRooms(rooms);

        // Display expected and actual material quantities.
        renderOrderMaterials(materials);

        // Populate installation form fields.
        document.querySelector('#order-status').value =
            String(order.status).replace(/_/g, ' ');

        document.querySelector('#actual-install-date').value =
            formatOrderDate(order.actual_install_date);

        document.querySelector('#completion-date').value =
            formatOrderDate(order.completion_date);

        document.querySelector('#completion-notes').value =
            order.completion_notes || '';

        document.querySelector('#order-status-message').textContent =
            `Order #${orderId} loaded successfully.`;

    } catch (err) {
        document.querySelector('#order-status-message').textContent =
            `Unable to load order details: ${err.message}`;
    }
}


// ---------------------------------------------------------------------
// SAVE INSTALLATION PROGRESS AND COMPLETION INFORMATION
// ---------------------------------------------------------------------

async function saveOrderInstallation() {
    const orderId = document.querySelector('#order-select').value;

    if (!orderId) {
        alert('Please select an order first.');
        return;
    }

    const status =
        document.querySelector('#order-status').value;

    const actualInstallDate =
        document.querySelector('#actual-install-date').value;

    const completionDate =
        document.querySelector('#completion-date').value;

    const completionNotes =
        document.querySelector('#completion-notes').value.trim();

    const statusMessage =
        document.querySelector('#order-status-message');

    // ---------------------------------------------------------
    // Collect actual material quantities using order_material_id.
    // ---------------------------------------------------------

    const materials = [];

    const materialInputs = document.querySelectorAll(
        '#order-materials-body .actual-material-quantity'
    );

    for (const input of materialInputs) {
        const value = input.value.trim();

        if (value !== '') {
            const quantity = Number(value);

            if (!Number.isFinite(quantity) || quantity < 0) {
                statusMessage.style.color = 'red';
                statusMessage.textContent =
                    'Actual material quantities must be valid non-negative numbers.';

                return;
            }
        }

        materials.push({
            order_material_id: Number(input.dataset.orderMaterialId),

            actual_quantity_used:
                value === ''
                    ? null
                    : Number(value)
        });
    }

    // ---------------------------------------------------------
    // Validate completion information before submitting.
    // ---------------------------------------------------------

    if (status === 'completed') {
        if (!actualInstallDate || !completionDate) {
            statusMessage.style.color = 'red';
            statusMessage.textContent =
                'Enter both the actual installation date and completion date before completing this order.';

            return;
        }

        if (completionDate < actualInstallDate) {
            statusMessage.style.color = 'red';
            statusMessage.textContent =
                'Completion date cannot be before the actual installation date.';

            return;
        }

        const missingActualQuantities = materials.some(
            material => material.actual_quantity_used === null
        );

        if (missingActualQuantities) {
            statusMessage.style.color = 'red';
            statusMessage.textContent =
                'Enter an actual quantity for every order material before completing this order.';

            return;
        }
    }

    // ---------------------------------------------------------
    // Create the backend request.
    // ---------------------------------------------------------

    const payload = {
        status,

        actual_install_date:
            actualInstallDate || null,

        completion_date:
            completionDate || null,

        completion_notes: completionNotes,

        materials
    };

    const button = document.querySelector(
        '#btn-save-order-progress'
    );

    button.disabled = true;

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

        if (!res.ok || !json.success) {
            throw new Error(
                json.error || 'Unable to update order.'
            );
        }

        // Refresh the order list and its information.
        await loadOrders();
        await loadOrderDetails();

        statusMessage.style.color = 'green';

        statusMessage.textContent =
            `Order #${orderId} installation information saved successfully.`;

    } catch (err) {
        statusMessage.style.color = 'red';

        statusMessage.textContent =
            `Unable to save installation information: ${err.message}`;

    } finally {
        button.disabled = false;
    }
}


// ---------------------------------------------------------------------
// CONNECT THE ISSUE #9 INTERFACE BUTTONS
// ---------------------------------------------------------------------

document.querySelector('#btn-load-orders')
    .addEventListener('click', loadOrders);

document.querySelector('#btn-view-order')
    .addEventListener('click', loadOrderDetails);

document.querySelector('#btn-save-order-progress')
    .addEventListener('click', saveOrderInstallation);


// Load orders when the page initializes.
loadOrders();




// =====================================================================
// ISSUE #10: BILLING & SIMULATED PAYMENT FRONTEND
// =====================================================================

const BILL_ADJUSTMENT_TYPES = [
    { value: 'extra_material', label: 'Extra Material' },
    { value: 'subfloor_repair', label: 'Subfloor Repair' },
    { value: 'extra_labor', label: 'Extra Labor' },
    { value: 'upgrade', label: 'Upgrade' },
    { value: 'discount', label: 'Discount' },
    { value: 'credit', label: 'Credit' },
    { value: 'other', label: 'Other' }
];

let billingDisputesCache = [];
let billHistoryCache = [];
let revisionPrefilledBillId = null;
let disputeRevisionPrefilledId = null;


// ---------------------------------------------------------------------
// GENERAL BILLING HELPERS
// ---------------------------------------------------------------------

function escapeBillingText(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}


function formatBillMoney(value) {
    const amount = Number(value);

    return `$${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`;
}


function formatBillDate(value) {
    if (!value) return 'Not available';

    // Preserve the date portion of SQL date/datetime strings.
    if (typeof value === 'string') {
        return value.replace('T', ' ').slice(0, 19);
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleString();
}


function getCurrentClientId() {
    return document.querySelector('#req-client-id').value.trim();
}


function setBillingMessage(elementId, message, isError = false) {
    const element = document.querySelector(`#${elementId}`);

    if (!element) return;

    element.textContent = message;
    element.style.color = isError ? 'red' : 'green';
}


async function billingFetch(url, options = {}) {
    const res = await fetch(url, options);

    const json = await res.json().catch(() => ({}));

    if (!res.ok || !json.success) {
        throw new Error(
            json.error ||
            json.message ||
            `Request failed with status ${res.status}.`
        );
    }

    return json.data;
}


function appendBillingText(container, tagName, text) {
    const element = document.createElement(tagName);

    element.textContent = String(text ?? '');

    container.appendChild(element);

    return element;
}


function createBillingTableCell(row, value) {
    const td = document.createElement('td');

    td.textContent = value ?? '';

    row.appendChild(td);

    return td;
}


// ---------------------------------------------------------------------
// DYNAMIC BILL ADJUSTMENT ROWS
// ---------------------------------------------------------------------

function createBillAdjustmentRow(tbodyId, item = {}) {
    const tbody = document.querySelector(`#${tbodyId}`);

    if (!tbody) return null;

    const row = document.createElement('tr');

    row.className = 'bill-adjustment-row';

    const typeCell = document.createElement('td');
    const typeSelect = document.createElement('select');

    typeSelect.className = 'bill-adjustment-type';

    BILL_ADJUSTMENT_TYPES.forEach(type => {
        const option = document.createElement('option');

        option.value = type.value;
        option.textContent = type.label;

        typeSelect.appendChild(option);
    });

    typeSelect.value = item.item_type || 'extra_material';

    typeCell.appendChild(typeSelect);


    const descriptionCell = document.createElement('td');
    const descriptionInput = document.createElement('input');

    descriptionInput.type = 'text';
    descriptionInput.className = 'bill-adjustment-description';
    descriptionInput.placeholder = 'Adjustment description';
    descriptionInput.maxLength = 255;
    descriptionInput.value = item.description || '';

    descriptionCell.appendChild(descriptionInput);


    const quantityCell = document.createElement('td');
    const quantityInput = document.createElement('input');

    quantityInput.type = 'number';
    quantityInput.className = 'bill-adjustment-quantity';
    quantityInput.min = '0.01';
    quantityInput.step = '0.01';
    quantityInput.value = item.quantity ?? 1;

    quantityCell.appendChild(quantityInput);


    const priceCell = document.createElement('td');
    const priceInput = document.createElement('input');

    priceInput.type = 'number';
    priceInput.className = 'bill-adjustment-price';
    priceInput.min = '0';
    priceInput.step = '0.01';

    // Show discount and credit amounts as positive numbers.
    priceInput.value = Math.abs(Number(item.unit_price || 0));

    priceCell.appendChild(priceInput);


    const actionCell = document.createElement('td');
    const removeButton = document.createElement('button');

    removeButton.type = 'button';
    removeButton.textContent = 'Remove';

    removeButton.addEventListener('click', () => {
        row.remove();
    });

    actionCell.appendChild(removeButton);


    row.append(
        typeCell,
        descriptionCell,
        quantityCell,
        priceCell,
        actionCell
    );

    tbody.appendChild(row);

    return row;
}


function collectBillAdjustmentItems(tbodyId) {
    const tbody = document.querySelector(`#${tbodyId}`);

    if (!tbody) {
        throw new Error('Bill adjustment section was not found.');
    }

    const rows = tbody.querySelectorAll('.bill-adjustment-row');
    const items = [];

    for (const row of rows) {
        const itemType = row.querySelector(
            '.bill-adjustment-type'
        ).value;

        const description = row.querySelector(
            '.bill-adjustment-description'
        ).value.trim();

        const quantityInput = row.querySelector(
            '.bill-adjustment-quantity'
        ).value;

        const priceInput = row.querySelector(
            '.bill-adjustment-price'
        ).value;

        const quantity = Number(quantityInput);
        const unitPrice = Number(priceInput);

        // Ignore a completely untouched default row.
        if (
            !description &&
            quantity === 1 &&
            unitPrice === 0
        ) {
            continue;
        }

        if (!description) {
            throw new Error(
                'Every adjustment must have a description.'
            );
        }

        if (description.length > 255) {
            throw new Error(
                'Adjustment descriptions cannot exceed 255 characters.'
            );
        }

        if (!Number.isFinite(quantity) || quantity <= 0) {
            throw new Error(
                `Enter a valid quantity for "${description}".`
            );
        }

        if (!Number.isFinite(unitPrice) || unitPrice < 0) {
            throw new Error(
                `Enter a valid non-negative price for "${description}".`
            );
        }

        items.push({
            item_type: itemType,
            description,
            quantity,
            unit_price: unitPrice
        });
    }

    return items;
}


function populateBillAdjustmentRows(tbodyId, items = []) {
    const tbody = document.querySelector(`#${tbodyId}`);

    if (!tbody) return;

    tbody.innerHTML = '';

    items
        .filter(item => item.item_type !== 'base')
        .forEach(item => {
            createBillAdjustmentRow(tbodyId, item);
        });
}


// ---------------------------------------------------------------------
// ANNA: ADD ADJUSTMENT ROWS
// ---------------------------------------------------------------------

document.querySelector('#btn-add-bill-adjustment')
    .addEventListener('click', () => {
        createBillAdjustmentRow('bill-adjustments-body');
    });


document.querySelector('#btn-add-revision-adjustment')
    .addEventListener('click', () => {
        createBillAdjustmentRow('revision-adjustments-body');
        revisionPrefilledBillId = null;
    });


document.querySelector('#btn-add-dispute-revision-adjustment')
    .addEventListener('click', () => {
        createBillAdjustmentRow(
            'dispute-revision-adjustments-body'
        );

        disputeRevisionPrefilledId = null;
    });


// ---------------------------------------------------------------------
// ANNA: GENERATE FINAL BILL
// ---------------------------------------------------------------------

document.querySelector('#btn-generate-bill')
    .addEventListener('click', async () => {

        const orderId = Number(
            document.querySelector('#bill-order-id').value
        );

        if (!Number.isInteger(orderId) || orderId <= 0) {
            setBillingMessage(
                'bill-generation-message',
                'Enter a valid completed order ID.',
                true
            );
            return;
        }

        let adjustmentItems;

        try {
            adjustmentItems = collectBillAdjustmentItems(
                'bill-adjustments-body'
            );
        } catch (err) {
            setBillingMessage(
                'bill-generation-message',
                err.message,
                true
            );
            return;
        }

        const payload = {
            adjustment_items: adjustmentItems,
            adjustment_reason: document.querySelector(
                '#bill-notes'
            ).value.trim()
        };

        const button = document.querySelector(
            '#btn-generate-bill'
        );

        button.disabled = true;

        try {
            const data = await billingFetch(
                `${API}/orders/${orderId}/bills`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(payload)
                }
            );

            setBillingMessage(
                'bill-generation-message',
                `Bill #${data.bill_id}, Version ${data.version_number}, ` +
                `generated successfully. Total: ${formatBillMoney(data.total_amount)}`
            );

            document.querySelector('#bill-order-id').value = '';
            document.querySelector('#bill-notes').value = '';

            document.querySelector(
                '#bill-adjustments-body'
            ).innerHTML = '';

            await loadAnnaBills();

        } catch (err) {
            setBillingMessage(
                'bill-generation-message',
                `Unable to generate bill: ${err.message}`,
                true
            );
        } finally {
            button.disabled = false;
        }
    });


// ---------------------------------------------------------------------
// ANNA: LOAD CURRENT BILLS
// ---------------------------------------------------------------------

async function loadAnnaBills() {
    try {
        const bills = await billingFetch(`${API}/bills`);

        const tbody = document.querySelector('#anna-bills-body');

        tbody.innerHTML = '';

        if (!bills || bills.length === 0) {
            const row = document.createElement('tr');

            createBillingTableCell(
                row,
                'No bills have been generated.'
            );

            tbody.appendChild(row);
            return;
        }

        bills.forEach(bill => {
            const row = document.createElement('tr');

            createBillingTableCell(row, bill.bill_id);
            createBillingTableCell(row, bill.order_id);
            createBillingTableCell(row, bill.version_number);
            createBillingTableCell(row, bill.client_name);
            createBillingTableCell(row, formatBillDate(bill.bill_date));
            createBillingTableCell(row, formatBillMoney(bill.total_amount));
            createBillingTableCell(row, bill.status);

            const actionCell = document.createElement('td');

            const viewButton = document.createElement('button');

            viewButton.type = 'button';
            viewButton.textContent = 'View Details';
            viewButton.dataset.viewBill = bill.bill_id;

            const reviseButton = document.createElement('button');

            reviseButton.type = 'button';
            reviseButton.textContent = 'Revise';
            reviseButton.dataset.reviseBill = bill.bill_id;

            actionCell.append(viewButton, reviseButton);
            row.appendChild(actionCell);

            tbody.appendChild(row);
        });

    } catch (err) {
        setBillingMessage(
            'bill-generation-message',
            `Unable to load bills: ${err.message}`,
            true
        );
    }
}


document.querySelector('#btn-load-bills')
    .addEventListener('click', loadAnnaBills);


// Anna opens a bill or loads it into the revision form.
document.querySelector('#anna-bills-body')
    .addEventListener('click', async event => {

        const viewButton = event.target.closest('[data-view-bill]');
        const reviseButton = event.target.closest('[data-revise-bill]');

        if (viewButton) {
            await loadBillDetailsById(viewButton.dataset.viewBill);
        }

        if (reviseButton) {
            const billId = reviseButton.dataset.reviseBill;

            document.querySelector('#revision-bill-id').value = billId;

            await populateRevisionAdjustmentRows(billId);

            document.querySelector('#anna-bill-revision').scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }
    });


// ---------------------------------------------------------------------
// ANNA: LOAD EXISTING BILL ADJUSTMENTS BEFORE REVISION
// ---------------------------------------------------------------------

async function populateRevisionAdjustmentRows(billId) {
    try {
        const detail = await billingFetch(`${API}/bills/${billId}`);

        populateBillAdjustmentRows(
            'revision-adjustments-body',
            detail.items || []
        );

        revisionPrefilledBillId = String(billId);

        setBillingMessage(
            'bill-revision-message',
            `Loaded existing adjustments from Bill #${billId}.`
        );

    } catch (err) {
        revisionPrefilledBillId = null;

        setBillingMessage(
            'bill-revision-message',
            `Unable to load existing bill adjustments: ${err.message}`,
            true
        );
    }
}


document.querySelector('#revision-bill-id')
    .addEventListener('change', async event => {
        const billId = event.target.value.trim();

        if (billId) {
            await populateRevisionAdjustmentRows(billId);
        }
    });


// ---------------------------------------------------------------------
// ANNA: CREATE A NEW BILL VERSION
// ---------------------------------------------------------------------

document.querySelector('#btn-revise-bill')
    .addEventListener('click', async () => {

        const billId = document.querySelector(
            '#revision-bill-id'
        ).value.trim();

        if (!billId || !Number.isInteger(Number(billId)) || Number(billId) <= 0) {
            setBillingMessage(
                'bill-revision-message',
                'Enter a valid bill ID.',
                true
            );
            return;
        }

        // Make sure the existing adjustment list has been loaded.
        if (revisionPrefilledBillId !== String(billId)) {
            await populateRevisionAdjustmentRows(billId);

            setBillingMessage(
                'bill-revision-message',
                'Existing adjustments loaded. Review them and select Create New Bill Version again.',
                false
            );

            return;
        }

        let adjustmentItems;

        try {
            adjustmentItems = collectBillAdjustmentItems(
                'revision-adjustments-body'
            );
        } catch (err) {
            setBillingMessage(
                'bill-revision-message',
                err.message,
                true
            );
            return;
        }

        const payload = {
            adjustment_items: adjustmentItems,
            adjustment_reason: document.querySelector(
                '#revision-notes'
            ).value.trim()
        };

        const button = document.querySelector('#btn-revise-bill');

        button.disabled = true;

        try {
            const data = await billingFetch(
                `${API}/bills/${billId}/revise`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(payload)
                }
            );

            setBillingMessage(
                'bill-revision-message',
                `New Bill #${data.bill_id}, Version ${data.version_number}, ` +
                `created successfully. Total: ${formatBillMoney(data.total_amount)}`
            );

            document.querySelector('#revision-bill-id').value = '';
            document.querySelector('#revision-notes').value = '';
            document.querySelector('#revision-adjustments-body').innerHTML = '';

            revisionPrefilledBillId = null;

            await loadAnnaBills();

        } catch (err) {
            setBillingMessage(
                'bill-revision-message',
                `Unable to revise bill: ${err.message}`,
                true
            );
        } finally {
            button.disabled = false;
        }
    });


// ---------------------------------------------------------------------
// ANNA: LOAD BILL DISPUTES
// ---------------------------------------------------------------------

async function loadBillDisputes() {
    try {
        billingDisputesCache = await billingFetch(
            `${API}/bill-disputes`
        );

        const tbody = document.querySelector('#anna-disputes-body');

        tbody.innerHTML = '';

        if (!billingDisputesCache.length) {
            const row = document.createElement('tr');

            createBillingTableCell(
                row,
                'No bill disputes have been submitted.'
            );

            tbody.appendChild(row);
            return;
        }

        billingDisputesCache.forEach(dispute => {
            const row = document.createElement('tr');

            createBillingTableCell(row, dispute.dispute_id);
            createBillingTableCell(row, dispute.bill_id);
            createBillingTableCell(row, dispute.client_name);
            createBillingTableCell(row, dispute.dispute_reason);
            createBillingTableCell(row, formatBillDate(dispute.created_at));

            const responsesCell = document.createElement('td');
            const responses = dispute.responses || [];

            if (responses.length === 0) {
                responsesCell.textContent = 'No responses yet.';
            } else {
                const list = document.createElement('ul');

                responses.forEach(response => {
                    const item = document.createElement('li');

                    item.textContent =
                        `${response.response_type}: ${response.response_text} ` +
                        `(${formatBillDate(response.created_at)})`;

                    list.appendChild(item);
                });

                responsesCell.appendChild(list);
            }

            row.appendChild(responsesCell);

            const actionCell = document.createElement('td');
            const selectButton = document.createElement('button');

            selectButton.type = 'button';
            selectButton.textContent = 'Respond';
            selectButton.dataset.selectDispute = dispute.dispute_id;

            actionCell.appendChild(selectButton);
            row.appendChild(actionCell);

            tbody.appendChild(row);
        });

    } catch (err) {
        setBillingMessage(
            'anna-dispute-response-message',
            `Unable to load disputes: ${err.message}`,
            true
        );
    }
}


document.querySelector('#btn-load-bill-disputes')
    .addEventListener('click', loadBillDisputes);


// Selecting a dispute fills Anna's response form.
document.querySelector('#anna-disputes-body')
    .addEventListener('click', async event => {

        const button = event.target.closest('[data-select-dispute]');

        if (!button) return;

        const dispute = billingDisputesCache.find(
            item => Number(item.dispute_id) ===
                Number(button.dataset.selectDispute)
        );

        if (!dispute) return;

        document.querySelector(
            '#anna-response-dispute-id'
        ).value = dispute.dispute_id;

        document.querySelector('#anna-response-type').value =
            'explanation';

        document.querySelector('#anna-response-text').value = '';

        updateAnnaDisputeResponsePanels();

        // Load the bill's existing adjustments in case Anna
        // chooses to issue a revised bill for this dispute.
        await populateDisputeRevisionAdjustmentRows(dispute.dispute_id);

        document.querySelector('#anna-response-dispute-id').scrollIntoView({
            behavior: 'smooth',
            block: 'center'
        });
    });


// ---------------------------------------------------------------------
// ANNA: DISPUTE RESPONSE FORM
// ---------------------------------------------------------------------

function updateAnnaDisputeResponsePanels() {
    const responseType = document.querySelector(
        '#anna-response-type'
    ).value;

    const adjustmentPanel = document.querySelector(
        '#anna-response-adjustment-panel'
    );

    const revisionPanel = document.querySelector(
        '#anna-response-revision-panel'
    );

    adjustmentPanel.style.display =
        ['discount', 'credit'].includes(responseType)
            ? 'block'
            : 'none';

    revisionPanel.style.display =
        responseType === 'revised_bill'
            ? 'block'
            : 'none';

    if (responseType === 'revised_bill') {
        const disputeId = document.querySelector(
            '#anna-response-dispute-id'
        ).value.trim();

        if (disputeId) {
            populateDisputeRevisionAdjustmentRows(disputeId);
        }
    }
}


document.querySelector('#anna-response-type')
    .addEventListener('change', updateAnnaDisputeResponsePanels);


document.querySelector('#anna-response-dispute-id')
    .addEventListener('change', () => {
        disputeRevisionPrefilledId = null;

        const responseType = document.querySelector(
            '#anna-response-type'
        ).value;

        if (responseType === 'revised_bill') {
            const disputeId = document.querySelector(
                '#anna-response-dispute-id'
            ).value.trim();

            if (disputeId) {
                populateDisputeRevisionAdjustmentRows(disputeId);
            }
        }
    });


// Load the current bill's adjustment rows for a dispute revision.
async function populateDisputeRevisionAdjustmentRows(disputeId) {
    const dispute = billingDisputesCache.find(
        item => Number(item.dispute_id) === Number(disputeId)
    );

    if (!dispute) {
        return;
    }

    try {
        const detail = await billingFetch(
            `${API}/bills/${dispute.bill_id}`
        );

        populateBillAdjustmentRows(
            'dispute-revision-adjustments-body',
            detail.items || []
        );

        disputeRevisionPrefilledId = String(disputeId);

    } catch (err) {
        disputeRevisionPrefilledId = null;

        setBillingMessage(
            'anna-dispute-response-message',
            `Unable to load bill adjustments: ${err.message}`,
            true
        );
    }
}


// Submit Anna's selected dispute response.
document.querySelector('#btn-submit-dispute-response')
    .addEventListener('click', async () => {

        const disputeId = document.querySelector(
            '#anna-response-dispute-id'
        ).value.trim();

        const responseType = document.querySelector(
            '#anna-response-type'
        ).value;

        const responseText = document.querySelector(
            '#anna-response-text'
        ).value.trim();

        if (!disputeId || !responseText) {
            setBillingMessage(
                'anna-dispute-response-message',
                'Select a dispute and enter a response explanation.',
                true
            );
            return;
        }

        const payload = {
            response_type: responseType,
            response_text: responseText
        };

        if (['discount', 'credit'].includes(responseType)) {
            const amount = Number(
                document.querySelector(
                    '#anna-response-adjustment-amount'
                ).value
            );

            const description = document.querySelector(
                '#anna-response-adjustment-description'
            ).value.trim();

            if (!Number.isFinite(amount) || amount <= 0) {
                setBillingMessage(
                    'anna-dispute-response-message',
                    'Enter a valid positive discount or credit amount.',
                    true
                );
                return;
            }

            if (!description) {
                setBillingMessage(
                    'anna-dispute-response-message',
                    'Enter a description for the discount or credit.',
                    true
                );
                return;
            }

            payload.adjustment_amount = amount;
            payload.adjustment_description = description;
        }

        if (responseType === 'revised_bill') {
            if (disputeRevisionPrefilledId !== String(disputeId)) {
                await populateDisputeRevisionAdjustmentRows(disputeId);

                setBillingMessage(
                    'anna-dispute-response-message',
                    'The existing bill adjustments have been loaded. Review them, then submit the revised-bill response again.'
                );

                return;
            }

            try {
                payload.adjustment_items = collectBillAdjustmentItems(
                    'dispute-revision-adjustments-body'
                );
            } catch (err) {
                setBillingMessage(
                    'anna-dispute-response-message',
                    err.message,
                    true
                );
                return;
            }
        }

        const button = document.querySelector(
            '#btn-submit-dispute-response'
        );

        button.disabled = true;

        try {
            const data = await billingFetch(
                `${API}/bill-disputes/${disputeId}/respond`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(payload)
                }
            );

            const message = data.new_bill_id
                ? `Response saved. New Bill #${data.new_bill_id}, Version ${data.new_version_number}, ` +
                  `Total: ${formatBillMoney(data.total_amount)}`
                : 'Dispute explanation saved successfully.';

            setBillingMessage(
                'anna-dispute-response-message',
                message
            );

            document.querySelector('#anna-response-text').value = '';
            document.querySelector('#anna-response-adjustment-amount').value = '';
            document.querySelector('#anna-response-adjustment-description').value = '';

            await loadBillDisputes();
            await loadAnnaBills();

        } catch (err) {
            setBillingMessage(
                'anna-dispute-response-message',
                `Unable to submit response: ${err.message}`,
                true
            );
        } finally {
            button.disabled = false;
        }
    });


// ---------------------------------------------------------------------
// CLIENT: DISPLAY SAVED SIMULATED PAYMENT METHOD
// ---------------------------------------------------------------------

function renderSavedPaymentMethod(card) {
    const container = document.querySelector(
        '#saved-payment-method'
    );

    container.innerHTML = '';

    if (!card || !card.saved_card_last_four) {
        container.textContent =
            'No simulated payment card is registered.';

        return;
    }

    const brand = card.saved_card_brand || 'Simulated card';
    const lastFour = card.saved_card_last_four;
    const expiration = card.saved_card_expiration || 'Not available';

    appendBillingText(
        container,
        'p',
        `Card: ${brand} ending in ${lastFour}`
    );

    appendBillingText(
        container,
        'p',
        `Expiration: ${expiration}`
    );
}


async function loadSavedPaymentMethod() {
    const clientId = getCurrentClientId();

    if (!clientId) return;

    try {
        const card = await billingFetch(
            `${API}/clients/${clientId}/payment-method`
        );

        renderSavedPaymentMethod(card);

    } catch (err) {
        renderSavedPaymentMethod(null);

        setBillingMessage(
            'payment-method-message',
            `Unable to load saved payment method: ${err.message}`,
            true
        );
    }
}


// ---------------------------------------------------------------------
// CLIENT: SAVE OR REPLACE SIMULATED PAYMENT METHOD
// ---------------------------------------------------------------------

document.querySelector('#btn-save-payment-method')
    .addEventListener('click', async () => {

        const clientId = getCurrentClientId();

        if (!clientId) {
            setBillingMessage(
                'payment-method-message',
                'Please sign in before saving a payment method.',
                true
            );
            return;
        }

        const brand = document.querySelector(
            '#payment-card-brand'
        ).value;

        const lastFour = document.querySelector(
            '#payment-card-last-four'
        ).value.trim();

        const expiration = document.querySelector(
            '#payment-card-expiration'
        ).value.trim();

        if (!/^\d{4}$/.test(lastFour)) {
            setBillingMessage(
                'payment-method-message',
                'Enter exactly four digits for the card ending.',
                true
            );
            return;
        }

        if (!/^\d{2}\/\d{4}$/.test(expiration)) {
            setBillingMessage(
                'payment-method-message',
                'Expiration must use MM/YYYY format.',
                true
            );
            return;
        }

        const [monthText, yearText] = expiration.split('/');
        const month = Number(monthText);
        const year = Number(yearText);

        if (month < 1 || month > 12) {
            setBillingMessage(
                'payment-method-message',
                'Enter a valid expiration month.',
                true
            );
            return;
        }

        const now = new Date();

        if (
            year < now.getFullYear() ||
            (year === now.getFullYear() && month < now.getMonth() + 1)
        ) {
            setBillingMessage(
                'payment-method-message',
                'The expiration date must be in the future.',
                true
            );
            return;
        }

        const button = document.querySelector(
            '#btn-save-payment-method'
        );

        button.disabled = true;

        try {
            const data = await billingFetch(
                `${API}/clients/${clientId}/payment-method`,
                {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        card_brand: brand,
                        card_last_four: lastFour,
                        card_expiration: expiration
                    })
                }
            );

            renderSavedPaymentMethod(data.saved_card);

            setBillingMessage(
                'payment-method-message',
                'Simulated payment method saved successfully.'
            );

            document.querySelector('#payment-card-last-four').value = '';
            document.querySelector('#payment-card-expiration').value = '';

        } catch (err) {
            setBillingMessage(
                'payment-method-message',
                `Unable to save payment method: ${err.message}`,
                true
            );
        } finally {
            button.disabled = false;
        }
    });


// ---------------------------------------------------------------------
// CLIENT: LOAD BILLS AND POPULATE PAYMENT / DISPUTE DROPDOWNS
// ---------------------------------------------------------------------

async function loadClientBills() {
    const clientId = getCurrentClientId();

    if (!clientId) {
        setBillingMessage(
            'client-billing-message',
            'Please sign in before viewing your bills.',
            true
        );
        return;
    }

    try {
        const bills = await billingFetch(
            `${API}/clients/${clientId}/bills`
        );

        const tbody = document.querySelector('#client-bills-body');

        const paymentSelect = document.querySelector(
            '#client-payment-bill-select'
        );

        const disputeSelect = document.querySelector(
            '#client-dispute-bill-select'
        );

        tbody.innerHTML = '';

        paymentSelect.innerHTML =
            '<option value="">Select an unpaid bill</option>';

        disputeSelect.innerHTML =
            '<option value="">Select an unpaid bill</option>';

        if (!bills || bills.length === 0) {
            const row = document.createElement('tr');

            createBillingTableCell(
                row,
                'No bills are associated with your account.'
            );

            tbody.appendChild(row);
            return;
        }

        // Find the highest version for each order.
        const latestVersions = new Map();

        bills.forEach(bill => {
            const orderId = String(bill.order_id);
            const version = Number(bill.version_number);

            latestVersions.set(
                orderId,
                Math.max(latestVersions.get(orderId) || 0, version)
            );
        });

        bills.forEach(bill => {
            const orderId = String(bill.order_id);

            const isLatest =
                Number(bill.version_number) ===
                latestVersions.get(orderId);

            const row = document.createElement('tr');

            createBillingTableCell(row, bill.bill_id);
            createBillingTableCell(row, bill.order_id);
            createBillingTableCell(row, bill.version_number);
            createBillingTableCell(row, formatBillDate(bill.bill_date));
            createBillingTableCell(row, formatBillMoney(bill.total_amount));
            createBillingTableCell(row, bill.status);

            const actionCell = document.createElement('td');

            const viewButton = document.createElement('button');

            viewButton.type = 'button';
            viewButton.textContent = 'View';
            viewButton.dataset.viewBill = bill.bill_id;

            actionCell.appendChild(viewButton);

            if (isLatest && bill.status === 'unpaid') {
                const payButton = document.createElement('button');

                payButton.type = 'button';
                payButton.textContent = 'Pay';
                payButton.dataset.payBill = bill.bill_id;

                actionCell.appendChild(payButton);

                const paymentOption = document.createElement('option');

                paymentOption.value = bill.bill_id;
                paymentOption.textContent =
                    `Bill #${bill.bill_id} - ${formatBillMoney(bill.total_amount)}`;

                paymentSelect.appendChild(paymentOption);

                const disputeOption = document.createElement('option');

                disputeOption.value = bill.bill_id;
                disputeOption.textContent =
                    `Bill #${bill.bill_id} - ${formatBillMoney(bill.total_amount)}`;

                disputeSelect.appendChild(disputeOption);
            }

            row.appendChild(actionCell);

            tbody.appendChild(row);
        });

    } catch (err) {
        setBillingMessage(
            'client-billing-message',
            `Unable to retrieve your bills: ${err.message}`,
            true
        );
    }
}


document.querySelector('#btn-load-client-bills')
    .addEventListener('click', loadClientBills);


// ---------------------------------------------------------------------
// CLIENT: SIMULATED PAYMENT
// ---------------------------------------------------------------------

async function simulateBillPayment(billId) {
    const clientId = getCurrentClientId();

    if (!clientId) {
        setBillingMessage(
            'client-payment-message',
            'Please sign in before making a payment.',
            true
        );
        return;
    }

    const confirmed = confirm(
        `Submit a simulated credit-card payment for Bill #${billId}?`
    );

    if (!confirmed) return;

    const button = document.querySelector('#btn-pay-client-bill');

    if (button) button.disabled = true;

    try {
        const simulationSelect = document.querySelector(
            '#client-payment-simulate-result'
        );

        const simulateResult = simulationSelect
            ? simulationSelect.value
            : 'succeeded';

        const data = await billingFetch(
            `${API}/bills/${billId}/pay`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    client_id: Number(clientId),
                    simulate_result: simulateResult
                })
            }
        );

        if (data.payment_status === 'succeeded') {
            setBillingMessage(
                'client-payment-message',
                `Payment successful. Bill #${billId} paid: ` +
                `${formatBillMoney(data.amount_paid)}. ` +
                `Transaction reference: ${data.transaction_reference}`
            );
        } else {
            setBillingMessage(
                'client-payment-message',
                `Simulated payment was declined. Bill #${billId} remains unpaid. ` +
                `Transaction reference: ${data.transaction_reference}`,
                true
            );
        }

        await loadClientBills();
        await loadAnnaBills();

    } catch (err) {
        setBillingMessage(
            'client-payment-message',
            `Unable to process payment: ${err.message}`,
            true
        );
    } finally {
        if (button) button.disabled = false;
    }
}


// Pay using the selected bill.
document.querySelector('#btn-pay-client-bill')
    .addEventListener('click', async () => {

        const billId = document.querySelector(
            '#client-payment-bill-select'
        ).value;

        if (!billId) {
            setBillingMessage(
                'client-payment-message',
                'Select an unpaid bill first.',
                true
            );
            return;
        }

        await simulateBillPayment(billId);
    });


// Pay directly from a bill row.
document.querySelector('#client-bills-body')
    .addEventListener('click', async event => {

        const payButton = event.target.closest('[data-pay-bill]');
        const viewButton = event.target.closest('[data-view-bill]');

        if (payButton) {
            await simulateBillPayment(payButton.dataset.payBill);
        }

        if (viewButton) {
            await loadBillDetailsById(viewButton.dataset.viewBill);
        }
    });


// ---------------------------------------------------------------------
// CLIENT: SUBMIT A BILL DISPUTE
// ---------------------------------------------------------------------

document.querySelector('#btn-submit-bill-dispute')
    .addEventListener('click', async () => {

        const clientId = getCurrentClientId();

        const billId = document.querySelector(
            '#client-dispute-bill-select'
        ).value;

        const reason = document.querySelector(
            '#client-dispute-reason'
        ).value.trim();

        if (!clientId) {
            setBillingMessage(
                'client-billing-message',
                'Please sign in before submitting a dispute.',
                true
            );
            return;
        }

        if (!billId || !reason) {
            setBillingMessage(
                'client-billing-message',
                'Select a bill and enter your dispute explanation.',
                true
            );
            return;
        }

        const button = document.querySelector(
            '#btn-submit-bill-dispute'
        );

        button.disabled = true;

        try {
            const data = await billingFetch(
                `${API}/bills/disputes`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        bill_id: Number(billId),
                        client_id: Number(clientId),
                        dispute_reason: reason
                    })
                }
            );

            setBillingMessage(
                'client-billing-message',
                `Dispute #${data.dispute_id} submitted successfully.`
            );

            document.querySelector('#client-dispute-reason').value = '';

            await loadClientBills();
            await loadBillDisputes();

        } catch (err) {
            setBillingMessage(
                'client-billing-message',
                `Unable to submit dispute: ${err.message}`,
                true
            );
        } finally {
            button.disabled = false;
        }
    });


// ---------------------------------------------------------------------
// BILL DETAILS: DISPLAY COMPLETE LINE ITEMS, EVENTS, DISPUTES & PAYMENTS
// ---------------------------------------------------------------------

function renderBillDetails(detail) {
    const bill = detail.bill || detail;

    const items = detail.items || [];
    const events = detail.events || [];
    const disputes = detail.disputes || [];
    const payments = detail.payments || [];

    document.querySelector('#bill-detail-summary').innerHTML = '';

    const summary = document.querySelector('#bill-detail-summary');

    appendBillingText(
        summary,
        'p',
        `Bill #${bill.bill_id} | Order #${bill.order_id} | Version ${bill.version_number}`
    );

    appendBillingText(
        summary,
        'p',
        `Status: ${bill.status || 'unavailable'}`
    );

    appendBillingText(
        summary,
        'p',
        `Base Amount: ${formatBillMoney(bill.base_amount ?? bill.subtotal)}`
    );

    appendBillingText(
        summary,
        'p',
        `Adjustments: ${formatBillMoney(bill.adjustments_amount ?? bill.adjustments)}`
    );

    appendBillingText(
        summary,
        'p',
        `Total: ${formatBillMoney(bill.total_amount)}`
    );

    appendBillingText(
        summary,
        'p',
        `Generated: ${formatBillDate(bill.generated_at || bill.bill_date)}`
    );

    if (bill.adjustment_reason || bill.notes) {
        appendBillingText(
            summary,
            'p',
            `Notes: ${bill.adjustment_reason || bill.notes}`
        );
    }

    // ---------------------------------------------------------
    // Line items.
    // ---------------------------------------------------------

    const itemsBody = document.querySelector(
        '#bill-detail-items-body'
    );

    itemsBody.innerHTML = '';

    if (!items.length) {
        const row = document.createElement('tr');

        const cell = createBillingTableCell(
            row,
            'No bill line items found.'
        );

        cell.colSpan = 5;

        itemsBody.appendChild(row);

    } else {
        items.forEach(item => {
            const row = document.createElement('tr');

            createBillingTableCell(row, item.item_type);
            createBillingTableCell(row, item.description);
            createBillingTableCell(row, item.quantity);
            createBillingTableCell(row, formatBillMoney(item.unit_price));
            createBillingTableCell(row, formatBillMoney(item.line_total));

            itemsBody.appendChild(row);
        });
    }

    // ---------------------------------------------------------
    // Bill events.
    // ---------------------------------------------------------

    const eventsContainer = document.querySelector(
        '#bill-detail-events'
    );

    eventsContainer.innerHTML = '';

    if (!events.length) {
        appendBillingText(eventsContainer, 'p', 'No billing events recorded.');
    } else {
        const list = document.createElement('ul');

        events.forEach(event => {
            const item = document.createElement('li');

            item.textContent =
                `${event.actor} — ${event.event_type}: ` +
                `${event.event_note || ''} ` +
                `(${formatBillDate(event.created_at)})`;

            list.appendChild(item);
        });

        eventsContainer.appendChild(list);
    }

    // ---------------------------------------------------------
    // Disputes and responses.
    // ---------------------------------------------------------

    const disputesContainer = document.querySelector(
        '#bill-detail-disputes'
    );

    disputesContainer.innerHTML = '';

    if (!disputes.length) {
        appendBillingText(
            disputesContainer,
            'p',
            'No disputes recorded for this bill.'
        );
    } else {
        disputes.forEach(dispute => {
            const card = document.createElement('div');

            card.style.border = '1px solid #ccc';
            card.style.padding = '10px';
            card.style.margin = '8px 0';

            appendBillingText(
                card,
                'h4',
                `Dispute #${dispute.dispute_id}`
            );

            appendBillingText(
                card,
                'p',
                `Client explanation: ${dispute.dispute_reason}`
            );

            const responses = dispute.responses || [];

            if (!responses.length) {
                appendBillingText(
                    card,
                    'p',
                    'No responses recorded.'
                );
            } else {
                const list = document.createElement('ul');

                responses.forEach(response => {
                    const item = document.createElement('li');

                    item.textContent =
                        `${response.response_type}: ${response.response_text} ` +
                        `(${formatBillDate(response.created_at)})`;

                    list.appendChild(item);
                });

                card.appendChild(list);
            }

            disputesContainer.appendChild(card);
        });
    }

    // ---------------------------------------------------------
    // Payments.
    // ---------------------------------------------------------

    const paymentsContainer = document.querySelector(
        '#bill-detail-payments'
    );

    paymentsContainer.innerHTML = '';

    if (!payments.length) {
        appendBillingText(
            paymentsContainer,
            'p',
            'No payment attempts have been recorded.'
        );
    } else {
        const list = document.createElement('ul');

        payments.forEach(payment => {
            const item = document.createElement('li');

            item.textContent =
                `${payment.payment_status} — ` +
                `${formatBillMoney(payment.amount_paid)} — ` +
                `Reference: ${payment.transaction_reference} — ` +
                `Created: ${formatBillDate(payment.created_at)}`;

            list.appendChild(item);
        });

        paymentsContainer.appendChild(list);
    }

    // Display the selected bill's details.
    document.querySelector('#bill-detail-summary').scrollIntoView({
        behavior: 'smooth',
        block: 'start'
    });
}


// ---------------------------------------------------------------------
// LOAD ONE BILL'S COMPLETE DETAILS
// ---------------------------------------------------------------------

async function loadBillDetailsById(billId) {
    try {
        const detail = await billingFetch(
            `${API}/bills/${billId}`
        );

        renderBillDetails(detail);

    } catch (err) {
        setBillingMessage(
            'bill-history-summary',
            `Unable to load bill details: ${err.message}`,
            true
        );
    }
}


// ---------------------------------------------------------------------
// BILL HISTORY: DISPLAY ALL VERSIONS FOR AN ORDER
// ---------------------------------------------------------------------

function renderBillHistoryVersions(bills) {
    const container = document.querySelector(
        '#bill-history-container'
    );

    container.innerHTML = '';

    if (!bills.length) {
        container.textContent =
            'No bill versions have been generated for this order.';

        return;
    }

    bills.forEach(bill => {
        const card = document.createElement('div');

        card.style.border = '1px solid #ccc';
        card.style.padding = '12px';
        card.style.margin = '10px 0';
        card.style.borderRadius = '4px';

        appendBillingText(
            card,
            'h4',
            `Bill Version ${bill.version_number}`
        );

        appendBillingText(
            card,
            'p',
            `Bill ID: ${bill.bill_id}`
        );

        appendBillingText(
            card,
            'p',
            `Date: ${formatBillDate(bill.generated_at)}`
        );

        appendBillingText(
            card,
            'p',
            `Total: ${formatBillMoney(bill.total_amount)}`
        );

        appendBillingText(
            card,
            'p',
            `Status: ${bill.status}`
        );

        const viewButton = document.createElement('button');

        viewButton.type = 'button';
        viewButton.textContent = 'View Version Details';
        viewButton.dataset.historyBill = bill.bill_id;

        card.appendChild(viewButton);

        container.appendChild(card);
    });
}


// ---------------------------------------------------------------------
// BILL HISTORY: LOAD ALL VERSIONS FROM THE BACKEND
// ---------------------------------------------------------------------

async function loadBillHistory() {
    const orderId = document.querySelector(
        '#bill-history-order-id'
    ).value.trim();

    if (!orderId || !Number.isInteger(Number(orderId)) || Number(orderId) <= 0) {
        setBillingMessage(
            'bill-history-summary',
            'Enter a valid order ID.',
            true
        );
        return;
    }

    try {
        billHistoryCache = await billingFetch(
            `${API}/orders/${orderId}/bill-history`
        );

        setBillingMessage(
            'bill-history-summary',
            `Loaded ${billHistoryCache.length} bill version(s) for Order #${orderId}.`
        );

        renderBillHistoryVersions(billHistoryCache);

        document.querySelector(
            '#bill-detail-summary'
        ).innerHTML = '';

        document.querySelector(
            '#bill-detail-items-body'
        ).innerHTML = '';

        document.querySelector(
            '#bill-detail-events'
        ).innerHTML = '';

        document.querySelector(
            '#bill-detail-disputes'
        ).innerHTML = '';

        document.querySelector(
            '#bill-detail-payments'
        ).innerHTML = '';

    } catch (err) {
        billHistoryCache = [];

        setBillingMessage(
            'bill-history-summary',
            `Unable to retrieve bill history: ${err.message}`,
            true
        );
    }
}


document.querySelector('#btn-view-bill-history')
    .addEventListener('click', loadBillHistory);


// Select a version from the bill history and display all associated records.
document.querySelector('#bill-history-container')
    .addEventListener('click', event => {

        const button = event.target.closest('[data-history-bill]');

        if (!button) return;

        const bill = billHistoryCache.find(
            item => Number(item.bill_id) ===
                Number(button.dataset.historyBill)
        );

        if (!bill) return;

        renderBillDetails({
            bill,
            items: bill.items || [],
            events: bill.events || [],
            disputes: bill.disputes || [],
            payments: bill.payments || []
        });
    });


// ---------------------------------------------------------------------
// INITIALIZE ISSUE #10
// ---------------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
    // Provide one empty row for each adjustment editor.
    createBillAdjustmentRow('bill-adjustments-body');
    createBillAdjustmentRow('revision-adjustments-body');
    createBillAdjustmentRow('dispute-revision-adjustments-body');

    updateAnnaDisputeResponsePanels();

    // Load Anna's billing dashboard.
    loadAnnaBills();
});