const API_URL = 'http://localhost:5000/api';
let customers = [];
let products = [];
let orderModal;

document.addEventListener('DOMContentLoaded', function() {
    orderModal = new bootstrap.Modal(document.getElementById('orderModal'));
    loadOrders();
});

async function loadOrders() {
    try {
        const response = await fetch(`${API_URL}/orders`);
        const data = await response.json();
        
        if (data.success) {
            displayOrders(data.orders);
        }
    } catch (error) {
        console.error('Erreur:', error);
        document.getElementById('ordersBody').innerHTML = `
            <tr><td colspan="6" class="text-center text-danger">
                <i class="fas fa-exclamation-triangle"></i> Erreur de chargement
            </td></tr>
        `;
    }
}

function displayOrders(orders) {
    const tbody = document.getElementById('ordersBody');
    
    if (orders.length === 0) {
        tbody.innerHTML = `
            <tr><td colspan="6" class="text-center text-muted">
                <i class="fas fa-shopping-bag"></i> Aucune commande trouvée
            </td></tr>
        `;
        return;
    }
    
    tbody.innerHTML = orders.map(order => {
        const date = new Date(order.date);
        const statusMap = {
            'en attente': { class: 'warning', icon: 'clock' },
            'en préparation': { class: 'info', icon: 'utensils' },
            'prêt': { class: 'primary', icon: 'check' },
            'payé': { class: 'success', icon: 'money-bill' },
            'livrée': { class: 'secondary', icon: 'check-circle' }
        };
        const status = statusMap[order.status] || { class: 'secondary', icon: 'question' };
        
        return `
            <tr>
                <td>${date.toLocaleDateString('fr-FR')} ${date.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}</td>
                <td><strong>${order.customerName}</strong></td>
                <td><span class="text-success fw-bold">${order.total.toFixed(2)} DH</span></td>
                <td>
                    <span class="badge bg-${status.class}">
                        <i class="fas fa-${status.icon}"></i> ${order.status}
                    </span>
                </td>
                <td>
                    <select class="form-select form-select-sm" onchange="updateOrderStatus('${order.id}', this.value)">
                        <option value="">Changer statut...</option>
                        <option value="en attente">⏳ En attente</option>
                        <option value="en préparation">👨‍🍳 En préparation</option>
                        <option value="prêt">✅ Prêt</option>
                        <option value="payé">💳 Payé</option>
                        <option value="livrée">📦 Livrée</option>
                    </select>
                </td>
                <td>
                    ${order.status !== 'payé' && order.status !== 'livrée' ? `
                        <button class="btn btn-success btn-sm me-1" onclick="openPayment('${order.id}')" title="Payer">
                            <i class="fas fa-credit-card"></i>
                        </button>
                    ` : ''}
                    ${order.status === 'payé' || order.status === 'livrée' ? `
                        <button class="btn btn-info btn-sm me-1" onclick="printTicket('${order.id}')" title="Imprimer">
                            <i class="fas fa-print"></i>
                        </button>
                    ` : ''}
                    <button class="btn btn-primary btn-sm me-1" onclick="viewOrderDetails('${order.id}')" title="Détails">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button class="btn btn-danger btn-sm" onclick="deleteOrder('${order.id}')" title="Supprimer">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

async function loadCustomersAndProducts() {
    try {
        const [customersRes, productsRes] = await Promise.all([
            fetch(`${API_URL}/customers`),
            fetch(`${API_URL}/products`)
        ]);
        
        const customersData = await customersRes.json();
        const productsData = await productsRes.json();
        
        if (customersData.success) {
            customers = customersData.customers;
            populateCustomerSelect();
        }
        
        if (productsData.success) {
            products = productsData.products;
            addProductLine();
        }
    } catch (error) {
        console.error('Erreur:', error);
    }
}

function populateCustomerSelect() {
    const select = document.getElementById('orderCustomer');
    select.innerHTML = '<option value="">Sélectionner un client...</option>' +
        customers.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
}

function addProductLine() {
    const container = document.getElementById('productsContainer');
    const line = document.createElement('div');
    line.className = 'row g-2 mb-2';
    line.innerHTML = `
        <div class="col-8">
            <select class="form-select product-select" required>
                <option value="">Sélectionner un produit...</option>
                ${products.map(p => `
                    <option value="${p.id}">
                        ${p.name} - ${p.price} DH (Stock: ${p.stock})
                    </option>
                `).join('')}
            </select>
        </div>
        <div class="col-3">
            <input type="number" class="form-control quantity-input" placeholder="Qté" min="1" value="1" required>
        </div>
        <div class="col-1">
            <button type="button" class="btn btn-danger w-100" onclick="removeProductLine(this)">
                <i class="fas fa-times"></i>
            </button>
        </div>
    `;
    container.appendChild(line);
}

function removeProductLine(button) {
    const container = document.getElementById('productsContainer');
    if (container.children.length > 1) {
        button.closest('.row').remove();
    } else {
        alert('Vous devez avoir au moins un produit');
    }
}

function resetForm() {
    document.getElementById('orderForm').reset();
    document.getElementById('productsContainer').innerHTML = '';
    loadCustomersAndProducts();
}

async function saveOrder() {
    const customerId = document.getElementById('orderCustomer').value;
    const status = document.getElementById('orderStatus').value;
    
    if (!customerId) {
        alert('⚠️ Veuillez sélectionner un client');
        return;
    }
    
    const productLines = document.querySelectorAll('#productsContainer .row');
    const items = [];
    
    productLines.forEach(line => {
        const productId = line.querySelector('.product-select').value;
        const quantity = parseInt(line.querySelector('.quantity-input').value);
        
        if (productId && quantity > 0) {
            items.push({ productId, quantity });
        }
    });
    
    if (items.length === 0) {
        alert('⚠️ Veuillez ajouter au moins un produit');
        return;
    }
    
    const orderData = { customerId, items, status };
    
    try {
        const response = await fetch(`${API_URL}/orders`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(orderData)
        });
        
        const data = await response.json();
        
        if (data.success) {
            orderModal.hide();
            
            // Demander si on veut payer maintenant
            if (confirm('✅ Commande créée avec succès!\n\n💳 Voulez-vous procéder au paiement maintenant?')) {
                openPayment(data.order.id);
            } else {
                loadOrders();
            }
        } else {
            alert('❌ Erreur: ' + data.error);
        }
    } catch (error) {
        console.error('Erreur:', error);
        alert('❌ Erreur lors de la création de la commande');
    }
}

async function updateOrderStatus(orderId, newStatus) {
    if (!newStatus) return;
    
    try {
        const response = await fetch(`${API_URL}/orders/${orderId}/status`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ status: newStatus })
        });
        
        const data = await response.json();
        
        if (data.success) {
            alert('✅ Statut mis à jour');
            loadOrders();
        } else {
            alert('❌ Erreur: ' + data.message);
        }
    } catch (error) {
        console.error('Erreur:', error);
        alert('❌ Erreur lors de la mise à jour');
    }
}

// ==================== SUPPRESSION DE COMMANDE ====================

async function deleteOrder(orderId) {
    if (!confirm('⚠️ Êtes-vous sûr de vouloir supprimer cette commande ?\n\nCette action est IRRÉVERSIBLE !')) {
        return;
    }
    
    try {
        const response = await fetch(`${API_URL}/orders/${orderId}`, {
            method: 'DELETE'
        });
        
        const data = await response.json();
        
        if (data.success) {
            alert('✅ Commande supprimée avec succès !');
            loadOrders(); // Recharger la liste
        } else {
            alert('❌ Erreur: ' + (data.message || 'Impossible de supprimer la commande'));
        }
    } catch (error) {
        console.error('Erreur:', error);
        alert('❌ Erreur lors de la suppression de la commande');
    }
}

// ==================== PAIEMENT ====================

function openPayment(orderId) {
    window.location.href = `payment.html?orderId=${orderId}`;
}

// ==================== VOIR DÉTAILS ====================

async function viewOrderDetails(orderId) {
    try {
        const response = await fetch(`${API_URL}/orders/${orderId}`);
        const data = await response.json();
        
        if (data.success) {
            const order = data.order;
            const date = new Date(order.date);
            
            const itemsList = order.items.map(item => 
                `• ${item.name} x${item.quantity} = ${(item.price * item.quantity).toFixed(2)} DH`
            ).join('\n');
            
            alert(`
📦 DÉTAILS COMMANDE
═══════════════════════════
👤 Client: ${order.customerName}
📅 Date: ${date.toLocaleDateString('fr-FR')} ${date.toLocaleTimeString('fr-FR')}
📊 Statut: ${order.status}

🛒 ARTICLES:
${itemsList}

💰 TOTAL: ${order.total.toFixed(2)} DH
            `);
        }
    } catch (error) {
        console.error('Erreur:', error);
        alert('❌ Erreur lors du chargement des détails');
    }
}

// ==================== IMPRESSION TICKET ====================

async function printTicket(orderId) {
    try {
        const response = await fetch(`${API_URL}/orders/${orderId}`);
        const data = await response.json();
        
        if (!data.success) {
            alert('❌ Erreur lors du chargement de la commande');
            return;
        }
        
        const order = data.order;
        const date = new Date(order.date);
        
        const printWindow = window.open('', '_blank', 'width=800,height=600');
        
        const itemsHtml = order.items.map(item => `
            <div style="display: flex; justify-content: space-between; margin: 5px 0; font-size: 14px;">
                <span>${item.name} x${item.quantity}</span>
                <span>${(item.price * item.quantity).toFixed(2)} DH</span>
            </div>
        `).join('');
        
        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Ticket #${order.id.substring(0, 8)}</title>
                <style>
                    @media print {
                        @page {
                            size: 80mm auto;
                            margin: 0;
                        }
                    }
                    body {
                        font-family: 'Courier New', monospace;
                        width: 80mm;
                        margin: 0;
                        padding: 10mm;
                        background: white;
                    }
                    .header {
                        text-align: center;
                        border-bottom: 2px dashed #000;
                        padding-bottom: 10px;
                        margin-bottom: 15px;
                    }
                    .title {
                        font-size: 24px;
                        font-weight: bold;
                        margin-bottom: 5px;
                    }
                    .subtitle {
                        font-size: 14px;
                        color: #666;
                    }
                    .info {
                        font-size: 12px;
                        margin: 3px 0;
                    }
                    .items {
                        margin: 15px 0;
                    }
                    .total-section {
                        border-top: 2px dashed #000;
                        padding-top: 10px;
                        margin-top: 15px;
                    }
                    .total-line {
                        display: flex;
                        justify-content: space-between;
                        font-weight: bold;
                        font-size: 18px;
                        margin: 10px 0;
                    }
                    .footer {
                        text-align: center;
                        border-top: 2px dashed #000;
                        padding-top: 10px;
                        margin-top: 15px;
                        font-size: 12px;
                    }
                    .badge {
                        display: inline-block;
                        padding: 3px 8px;
                        background: #28a745;
                        color: white;
                        border-radius: 3px;
                        font-size: 11px;
                        font-weight: bold;
                    }
                </style>
            </head>
            <body>
                <div class="header">
                    <div class="title">☕ CAFÉ SHOP</div>
                    <div class="subtitle">Merci de votre visite!</div>
                    <div class="info">📅 ${date.toLocaleDateString('fr-FR')} ${date.toLocaleTimeString('fr-FR')}</div>
                    <div class="info">📝 Commande: #${order.id.substring(0, 8)}</div>
                    <div class="info">👤 Client: ${order.customerName}</div>
                    <div class="info"><span class="badge">${order.status.toUpperCase()}</span></div>
                </div>
                
                <div class="items">
                    <div style="font-weight: bold; margin-bottom: 10px; border-bottom: 1px solid #ddd; padding-bottom: 5px;">
                        ARTICLES
                    </div>
                    ${itemsHtml}
                </div>
                
                <div class="total-section">
                    <div class="total-line">
                        <span>TOTAL:</span>
                        <span>${order.total.toFixed(2)} DH</span>
                    </div>
                </div>
                
                <div class="footer">
                    <div style="margin-bottom: 10px;">À bientôt! 😊</div>
                    <div style="font-size: 11px; color: #999;">www.cafe-shop.ma</div>
                    <div style="font-size: 11px; color: #999; margin-top: 5px;">Ticket imprimé le ${new Date().toLocaleString('fr-FR')}</div>
                </div>
                
                <script>
                    window.onload = function() {
                        setTimeout(function() {
                            window.print();
                            window.close();
                        }, 250);
                    }
                </script>
            </body>
            </html>
        `);
        
        printWindow.document.close();
    } catch (error) {
        console.error('Erreur:', error);
        alert('❌ Erreur lors de l\'impression du ticket');
    }
}