// Initial Config
const config = {
    dolar: 1505,
    commission: 13, // %
    iibb: 0, // %
    margin: 35, // %
    fixed: 11000,
    rateML: 0, // % selected ML
    rateWA: 0  // % selected WA
};

// Data Definitions
const ACCESSORY_CATS = ['MONITOR', 'REFRIGERACION', 'PERIFERICOS', 'BLUETOOTH', 'WIFI'];
const CORE_ORDER = ['PROCESADOR', 'MOTHERBOARD', 'MEMORIA', 'ALMACENAMIENTO', 'GABINETE', 'FUENTE'];

// State
let selectedItems = {};
let customItems = [];
let userProducts = [];
let priceOverrides = {}; // Map: ProductName -> NewPrice

// Load Local Storage
try {
    const savedUser = localStorage.getItem('db_components');
    if (savedUser) userProducts = JSON.parse(savedUser);

    const savedOverrides = localStorage.getItem('db_price_overrides');
    if (savedOverrides) priceOverrides = JSON.parse(savedOverrides);
} catch (e) { console.error("Error loading local storage", e); }

// Combined Data Construction
// 1. Map `componentData` and apply overrides
const processedComponentData = componentData.map(item => {
    if (priceOverrides[item.product]) {
        return { ...item, price: priceOverrides[item.product], isOverridden: true };
    }
    return item;
});

// 2. Combine with userProducts
let allProducts = [...processedComponentData, ...userProducts];


// DOM
const ui = {
    inputs: {
        dolar: document.getElementById('inputDolar'),
        commission: document.getElementById('inputCommission'),
        iibb: document.getElementById('inputIIBB'),
        margin: document.getElementById('inputMargin'),
        fixed: document.getElementById('inputFixed'),
        installmentsML: document.getElementById('selectInstallmentsML'),
        installmentsWA: document.getElementById('selectInstallmentsWA')
    },
    display: {
        priceWA: document.getElementById('displayPriceWA'),
        priceML: document.getElementById('displayPriceML')
    },
    tables: {
        core: document.getElementById('tableCore'),
        accessories: document.getElementById('tableAccessories'),
        custom: document.getElementById('tableCustom')
    },
    buttons: {
        reset: document.getElementById('btnReset'),
        addCustom: document.getElementById('btnAddCustom'),
        saveCustom: document.getElementById('btnSaveCustom'),
        cancelCustom: document.getElementById('btnCancelCustom'),
        openInventory: document.getElementById('btnOpenInventory'),
        closeInventory: document.getElementById('btnCloseInventory'),
        saveInventory: document.getElementById('btnSaveInventory'),
        updatePrice: document.getElementById('btnUpdatePrice')
    },
    modal: {
        overlay: document.getElementById('customItemModal'),
        name: document.getElementById('customName'),
        price: document.getElementById('customPrice')
    },
    inventory: {
        overlay: document.getElementById('inventoryModal'),
        category: document.getElementById('invCategory'),
        name: document.getElementById('invName'),
        price: document.getElementById('invPrice'),
        list: document.getElementById('inventoryList'),

        // Edit Section
        editCat: document.getElementById('editCategory'),
        editProd: document.getElementById('editProduct'),
        currentPrice: document.getElementById('currentPriceDisplay'),
        newPrice: document.getElementById('editNewPrice'),
        overridesList: document.getElementById('overridesList')
    }
};

// --- Initialization ---

// Get unique categories and filter
const allCategories = [...new Set(allProducts.map(i => i.category))].sort();

// Core Categories Sorting Logic
const coreCatsUnsorted = allCategories.filter(cat => !ACCESSORY_CATS.includes(cat));
const coreCategories = coreCatsUnsorted.sort((a, b) => {
    const idxA = CORE_ORDER.indexOf(a);
    const idxB = CORE_ORDER.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
});

const accessoryCategories = allCategories.filter(cat => ACCESSORY_CATS.includes(cat)).sort();


// Group products
const productsByCategory = {};
allCategories.forEach(cat => {
    productsByCategory[cat] = allProducts.filter(i => i.category === cat);
});

// Helper: Render Row
function createRowHTML(cat, isCustom = false, item = null) {
    if (isCustom) {
        return `
            <tr>
                <td><span class="row-category-icon">✨</span></td>
                <td class="row-category">PERSONALIZADO</td>
                <td class="row-select">
                    <input type="text" value="${item.name}" disabled style="border:none; background:transparent; color:white; width:100%;">
                </td>
                <td class="row-price">$${item.price}</td>
                <td><button class="btn-remove" onclick="removeCustomItem('${item.id}')">×</button></td>
            </tr>
        `;
    }

    const currentSelection = selectedItems[cat];
    return `
        <tr>
            <td><span class="row-category-icon">🔹</span></td>
            <td class="row-category">${cat}</td>
            <td class="row-select">
                <select onchange="handleSelectChange('${cat}', this.value)">
                    <option value="">-- Seleccionar --</option>
                    ${productsByCategory[cat].map(p => `
                        <option value="${p.product.replace(/"/g, '&quot;')}" 
                            ${currentSelection && currentSelection.product === p.product ? 'selected' : ''}>
                            ${p.isUser ? '(Nuevo) ' : ''}${p.isOverridden ? '📝 ' : ''}${p.product}
                        </option>
                    `).join('')}
                </select>
            </td>
            <td class="row-price">
                ${currentSelection ? '$' + currentSelection.price : '-'}
            </td>
            <td>
                ${currentSelection ? `<button class="btn-remove" onclick="handleRemove('${cat}')">×</button>` : ''}
            </td>
        </tr>
    `;
}

// Render Table
function renderTables() {
    ui.tables.core.innerHTML = coreCategories.map(cat => createRowHTML(cat)).join('');
    ui.tables.accessories.innerHTML = accessoryCategories.map(cat => createRowHTML(cat)).join('');
    ui.tables.custom.innerHTML = customItems.map(item => createRowHTML(null, true, item)).join('');

    calculateTotals();
    renderInventoryLists();
}

function renderInventoryLists() {
    // Left: User Products
    ui.inventory.list.innerHTML = userProducts.map((p, i) => `
        <li style="margin-bottom:0.5rem; display:flex; justify-content:space-between; border-bottom:1px solid #334155; padding-bottom:0.2rem;">
            <span><b>${p.category}</b>: ${p.product} ($${p.price})</span>
            <button onclick="deleteUserProduct(${i})" style="color:red; background:none; border:none; cursor:pointer;">del</button>
        </li>
    `).join('');

    // Right: Overrides
    const overrideKeys = Object.keys(priceOverrides);
    ui.inventory.overridesList.innerHTML = overrideKeys.map(key => `
        <li style="margin-bottom:0.5rem; display:flex; justify-content:space-between; border-bottom:1px solid #334155; padding-bottom:0.2rem;">
            <span>${key}: <b>$${priceOverrides[key]}</b></span>
            <button onclick="deleteOverride('${key.replace(/'/g, "\\'")}')" style="color:red; background:none; border:none; cursor:pointer;">restaurar</button>
        </li>
    `).join('');

    // Populate Add Category Dropdown
    if (ui.inventory.category.options.length === 0) {
        allCategories.forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.text = cat;
            ui.inventory.category.add(opt);
        });
    }

    // Populate Edit Category Dropdown
    if (ui.inventory.editCat.options.length <= 1) { // 1 is placeholder
        allCategories.forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.text = cat;
            ui.inventory.editCat.add(opt);
        });
    }
}

// --- Logic ---

function handleSelectChange(category, productName) {
    if (!productName) {
        delete selectedItems[category];
    } else {
        const product = productsByCategory[category].find(p => p.product === productName);
        selectedItems[category] = product;
    }
    renderTables();
}

function handleRemove(category) {
    delete selectedItems[category];
    renderTables();
}

function removeCustomItem(id) {
    customItems = customItems.filter(i => i.id !== id);
    renderTables();
}

function deleteUserProduct(index) {
    if (confirm('¿Eliminar producto?')) {
        userProducts.splice(index, 1);
        localStorage.setItem('db_components', JSON.stringify(userProducts));
        location.reload();
    }
}

function deleteOverride(productName) {
    if (confirm('¿Restaurar precio original?')) {
        delete priceOverrides[productName];
        localStorage.setItem('db_price_overrides', JSON.stringify(priceOverrides));
        location.reload();
    }
}

function calculateTotals() {
    let totalUSD = 0;
    Object.values(selectedItems).forEach(item => totalUSD += item.price);
    customItems.forEach(item => totalUSD += item.price);

    // 1. Component Cost in ARS (Excluding Fixed)
    const partsCostARS = (totalUSD * config.dolar);

    // 2. Base Sale Price of Parts (Cost + Margin)
    const partsSaleWithMargin = partsCostARS * (1 + (config.margin / 100));

    // 3. WhatsApp Price (Parts + Financing) + Fixed Net
    const priceWA_Parts_Final = partsSaleWithMargin * (1 + (config.rateWA / 100));
    const priceWA_Final = priceWA_Parts_Final + config.fixed;

    // 4. Mercado Libre Price (Parts + Fees + Financing) + Fixed Net
    const marketFees = (config.commission + config.iibb) / 100;
    const priceML_Parts_Base = partsSaleWithMargin * (1 + marketFees);
    const priceML_Parts_Final = priceML_Parts_Base * (1 + (config.rateML / 100));
    const priceML_Final = priceML_Parts_Final + config.fixed;

    const formatARS = (val) => new Intl.NumberFormat('es-AR', {
        style: 'currency', currency: 'ARS', maximumFractionDigits: 0
    }).format(val);

    ui.display.priceWA.textContent = formatARS(priceWA_Final);
    ui.display.priceML.textContent = formatARS(priceML_Final);
}

// --- Edit Logic ---
ui.inventory.editCat.addEventListener('change', (e) => {
    const cat = e.target.value;
    ui.inventory.editProd.innerHTML = '<option value="">Seleccionar Producto...</option>';
    ui.inventory.editProd.disabled = true;
    ui.inventory.currentPrice.textContent = '-';

    if (cat && productsByCategory[cat]) {
        productsByCategory[cat].forEach(p => {
            const opt = document.createElement('option');
            opt.value = p.product;
            opt.text = p.product;
            ui.inventory.editProd.add(opt);
        });
        ui.inventory.editProd.disabled = false;
    }
});

ui.inventory.editProd.addEventListener('change', (e) => {
    const prodName = e.target.value;
    if (prodName) {
        // Find in allProducts
        const prod = allProducts.find(p => p.product === prodName);
        if (prod) {
            ui.inventory.currentPrice.textContent = '$' + prod.price;
        }
    } else {
        ui.inventory.currentPrice.textContent = '-';
    }
});

ui.buttons.updatePrice.addEventListener('click', () => {
    const cat = ui.inventory.editCat.value;
    const prodName = ui.inventory.editProd.value;
    const newPrice = parseFloat(ui.inventory.newPrice.value);

    if (cat && prodName && !isNaN(newPrice)) {
        // Check if it's a user product or a standard one
        const userProdIndex = userProducts.findIndex(p => p.product === prodName && p.category === cat);

        if (userProdIndex !== -1) {
            // Update User Product directly
            userProducts[userProdIndex].price = newPrice;
            localStorage.setItem('db_components', JSON.stringify(userProducts));
        } else {
            // Update via Override
            priceOverrides[prodName] = newPrice;
            localStorage.setItem('db_price_overrides', JSON.stringify(priceOverrides));
        }

        alert('Precio actualizado.');
        location.reload();
    }
});


// --- General Event Listeners ---

function updateConfig() {
    config.dolar = parseFloat(ui.inputs.dolar.value) || 0;
    config.commission = parseFloat(ui.inputs.commission.value) || 0;
    config.iibb = parseFloat(ui.inputs.iibb.value) || 0;
    config.margin = parseFloat(ui.inputs.margin.value) || 0;
    config.fixed = parseFloat(ui.inputs.fixed.value) || 0;

    if (ui.inputs.installmentsML) {
        const val = ui.inputs.installmentsML.value;
        config.rateML = (val === 'special') ? 4 : (
            val == 3 ? 8.2 : val == 6 ? 12.7 : val == 9 ? 17.4 : val == 12 ? 21.8 : 0
        );
    }
    if (ui.inputs.installmentsWA) {
        const val = parseInt(ui.inputs.installmentsWA.value);
        config.rateWA = (val == 3 ? 21 : val == 6 ? 30 : val == 9 ? 40 : val == 12 ? 52 : 0);
    }

    calculateTotals();
}

Object.values(ui.inputs).forEach(input => {
    if (input) {
        input.addEventListener('input', updateConfig);
        input.addEventListener('change', updateConfig);
    }
});

ui.buttons.reset.addEventListener('click', () => {
    if (confirm('¿Reiniciar todo?')) {
        selectedItems = {};
        customItems = [];
        renderTables();
    }
});

// Modal Logic
ui.buttons.addCustom.addEventListener('click', () => ui.modal.overlay.classList.remove('hidden'));
ui.buttons.cancelCustom.addEventListener('click', () => ui.modal.overlay.classList.add('hidden'));

ui.buttons.saveCustom.addEventListener('click', () => {
    const name = ui.modal.name.value;
    const price = parseFloat(ui.modal.price.value);

    if (name && !isNaN(price)) {
        customItems.push({ id: Date.now().toString(), name, price });
        ui.modal.name.value = '';
        ui.modal.price.value = '';
        ui.modal.overlay.classList.add('hidden');
        renderTables();
    }
});

ui.buttons.openInventory.addEventListener('click', () => ui.inventory.overlay.classList.remove('hidden'));
ui.buttons.closeInventory.addEventListener('click', () => ui.inventory.overlay.classList.add('hidden'));

ui.buttons.saveInventory.addEventListener('click', () => {
    const cat = ui.inventory.category.value;
    const name = ui.inventory.name.value;
    const price = parseFloat(ui.inventory.price.value);

    if (cat && name && !isNaN(price)) {
        userProducts.push({ category: cat, product: name, price, isUser: true });
        localStorage.setItem('db_components', JSON.stringify(userProducts));
        location.reload();
    }
});

// Init
updateConfig();
renderTables();
