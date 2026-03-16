const API_URL = 'http://localhost:5000/api';
let customerModal;

document.addEventListener('DOMContentLoaded', function() {
    customerModal = new bootstrap.Modal(document.getElementById('customerModal'));
    loadCustomers();
});

// Charger les clients
async function loadCustomers() {
    try {
        const response = await fetch(`${API_URL}/customers`);
        const data = await response.json();

        if (data.success) {
            displayCustomers(data.customers);
        }
    } catch (error) {
        console.error('Erreur:', error);
        document.getElementById('customersBody').innerHTML = `
            <tr><td colspan="5" class="text-center text-danger">
                <i class="fas fa-exclamation-triangle"></i> Erreur de chargement
            </td></tr>
        `;
    }
}

// Afficher les clients
function displayCustomers(customers) {
    const tbody = document.getElementById('customersBody');

    if (customers.length === 0) {
        tbody.innerHTML = `
            <tr><td colspan="5" class="text-center text-muted">
                <i class="fas fa-user-slash"></i> Aucun client trouvé
            </td></tr>
        `;
        return;
    }

    tbody.innerHTML = customers.map(customer => {
        const points = customer.loyaltyPoints || 0;
        const pointsClass = points >= 100 ? 'success' : points >= 50 ? 'warning' : 'secondary';
        return `
            <tr>
                <td><strong>${customer.name}</strong></td>
                <td>${customer.email}</td>
                <td>${customer.phone}</td>
                <td>
                    <span class="badge bg-${pointsClass}">
                        <i class="fas fa-star"></i> ${points} pts
                    </span>
                </td>
                <td>
                    <button class="btn btn-sm btn-primary me-2" onclick="editCustomer('${customer.id}')">
                        <i class="fas fa-edit"></i> Modifier
                    </button>
                    <button class="btn btn-sm btn-danger" onclick="deleteCustomer('${customer.id}')">
                        <i class="fas fa-trash"></i> Supprimer
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

// Réinitialiser formulaire
function resetForm() {
    document.getElementById('modalTitle').innerHTML = '<i class="fas fa-user-plus"></i> Ajouter un client';
    document.getElementById('customerForm').reset();
    document.getElementById('customerId').value = '';
}

// Éditer client
async function editCustomer(id) {
    console.log('Modifier client ID:', id);
    try {
        const response = await fetch(`${API_URL}/customers/${id}`);
        const data = await response.json();

        if (data.success) {
            const customer = data.customer;
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-user-edit"></i> Modifier un client';
            document.getElementById('customerId').value = customer.id; // important
            document.getElementById('customerName').value = customer.name;
            document.getElementById('customerEmail').value = customer.email;
            document.getElementById('customerPhone').value = customer.phone;
            customerModal.show();
        }
    } catch (error) {
        console.error('Erreur:', error);
        alert('❌ Erreur lors du chargement du client');
    }
}

// Supprimer client
async function deleteCustomer(id) {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce client ?')) return;
    try {
        const response = await fetch(`${API_URL}/customers/${id}`, { method: 'DELETE' });
        const data = await response.json();
        if (data.success) {
            alert('✅ Client supprimé avec succès');
            loadCustomers();
        }
    } catch (error) {
        console.error('Erreur:', error);
        alert('❌ Erreur lors de la suppression');
    }
}

// Sauvegarder ou modifier client
async function saveCustomer() {
    const id = document.getElementById('customerId').value;
    const customerData = {
        name: document.getElementById('customerName').value.trim(),
        email: document.getElementById('customerEmail').value.trim(),
        phone: document.getElementById('customerPhone').value.trim()
    };

    console.log('ID envoyé:', id);
    console.log('Données envoyées:', customerData);

    // Validation simple
    if (!customerData.name || !customerData.email || !customerData.phone) {
        alert('⚠️ Veuillez remplir tous les champs');
        return;
    }

    try {
        const url = id ? `${API_URL}/customers/${id}` : `${API_URL}/customers`;
        const method = id ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(customerData)
        });

        const data = await response.json();
        console.log('Réponse backend:', data);

        if (data.success) {
            alert(id ? '✅ Client modifié avec succès' : '✅ Client ajouté avec succès');
            customerModal.hide();
            resetForm();
            loadCustomers();
        } else {
            alert('❌ ' + (data.message || 'Erreur lors de l\'enregistrement'));
        }
    } catch (error) {
        console.error('Erreur:', error);
        alert('❌ Erreur lors de l\'enregistrement');
    }
}
