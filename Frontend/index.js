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
