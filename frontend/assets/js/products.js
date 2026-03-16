const API_URL = 'http://localhost:5000/api';
let allProducts = [];
let productModal;

document.addEventListener('DOMContentLoaded', function() {
    productModal = new bootstrap.Modal(document.getElementById('productModal'));
    loadProducts();
    
    // Preview image lors de la sélection
    document.getElementById('productImage').addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                document.getElementById('imagePreview').innerHTML = `
                    <img src="${e.target.result}" style="max-width: 150px; max-height: 150px; border-radius: 8px; object-fit: cover;">
                `;
            };
            reader.readAsDataURL(file);
        }
    });
});

async function loadProducts() {
    try {
        const response = await fetch(`${API_URL}/products`);
        const data = await response.json();
        
        if (data.success) {
            allProducts = data.products;
            displayProducts(allProducts);
        }
    } catch (error) {
        console.error('Erreur:', error);
        document.getElementById('productsGrid').innerHTML = `
            <div style="grid-column: 1/-1;" class="text-center text-white">
                <i class="fas fa-exclamation-triangle fa-3x mb-3"></i>
                <p>Erreur de chargement</p>
            </div>
        `;
    }
}

function displayProducts(products) {
    const grid = document.getElementById('productsGrid');
    
    if (products.length === 0) {
        grid.innerHTML = `
            <div style="grid-column: 1/-1;" class="text-center text-white">
                <i class="fas fa-box-open fa-3x mb-3"></i>
                <p>Aucun produit trouvé</p>
            </div>
        `;
        return;
    }
    
    grid.innerHTML = products.map(product => {
        const icon = product.category === 'Café' ? '☕' : 
                     product.category === 'Mojito' ? '🍹' : '🧃';
        const imageUrl = product.imageUrl ? `http://localhost:5000${product.imageUrl}` : null;
        const lowStock = product.stock < 10;
        
        return `
            <div class="card product-card">
                <div class="product-image-wrapper">
                    ${imageUrl ? 
                        `<img src="${imageUrl}" alt="${product.name}" class="product-image">` :
                        `<div class="product-icon">${icon}</div>`
                    }
                    <span class="category-badge">${product.category}</span>
                    ${lowStock ? '<span class="stock-badge">Stock faible</span>' : ''}
                </div>
                
                <div class="product-body">
                    <h6 class="product-name">${product.name}</h6>
                    
                    <div class="product-info">
                        <span class="product-price">${product.price} DH</span>
                        <span class="product-stock">
                            <i class="fas fa-box"></i> ${product.stock}
                        </span>
                    </div>
                    
                    ${product.ingredients && product.ingredients.length > 0 ? 
                        `<div class="product-ingredients">
                            <i class="fas fa-list-ul"></i> ${product.ingredients.join(', ')}
                        </div>` : 
                        '<div class="product-ingredients" style="min-height: 1rem;"></div>'
                    }
                    
                    <div class="product-actions">
                        <button class="btn-action edit" onclick="editProduct('${product.id}')">
                            <i class="fas fa-edit"></i> Modifier
                        </button>
                        <button class="btn-action delete" onclick="deleteProduct('${product.id}')">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function filterProducts() {
    const filter = document.getElementById('categoryFilter').value;
    
    if (filter === 'all') {
        displayProducts(allProducts);
    } else {
        const filtered = allProducts.filter(p => p.category === filter);
        displayProducts(filtered);
    }
}

function resetForm() {
    document.getElementById('modalTitle').innerHTML = '<i class="fas fa-plus-circle"></i> Ajouter un produit';
    document.getElementById('productForm').reset();
    document.getElementById('productId').value = '';
    document.getElementById('imagePreview').innerHTML = '';
}

async function editProduct(id) {
    try {
        const response = await fetch(`${API_URL}/products/${id}`);
        const data = await response.json();
        
        if (data.success) {
            const product = data.product;
            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-edit"></i> Modifier un produit';
            document.getElementById('productId').value = product.id;
            document.getElementById('productName').value = product.name;
            document.getElementById('productCategory').value = product.category;
            document.getElementById('productPrice').value = product.price;
            document.getElementById('productStock').value = product.stock;
            document.getElementById('productIngredients').value = product.ingredients ? product.ingredients.join(', ') : '';
            
            if (product.imageUrl) {
                document.getElementById('imagePreview').innerHTML = `
                    <img src="http://localhost:5000${product.imageUrl}" style="max-width: 150px; max-height: 150px; border-radius: 8px; object-fit: cover;">
                    <p class="small text-muted mt-2">Image actuelle</p>
                `;
            }
            
            productModal.show();
        }
    } catch (error) {
        console.error('Erreur:', error);
        alert('❌ Erreur lors du chargement');
    }
}

async function deleteProduct(id) {
    if (!confirm('Supprimer ce produit ?')) return;
    
    try {
        const response = await fetch(`${API_URL}/products/${id}`, { method: 'DELETE' });
        const data = await response.json();
        
        if (data.success) {
            alert('✅ Produit supprimé');
            loadProducts();
        }
    } catch (error) {
        console.error('Erreur:', error);
        alert('❌ Erreur');
    }
}

async function saveProduct() {
    const id = document.getElementById('productId').value;
    const imageFile = document.getElementById('productImage').files[0];
    
    const ingredients = document.getElementById('productIngredients').value
        .split(',')
        .map(i => i.trim())
        .filter(i => i);
    
    const formData = new FormData();
    formData.append('name', document.getElementById('productName').value);
    formData.append('category', document.getElementById('productCategory').value);
    formData.append('price', document.getElementById('productPrice').value);
    formData.append('stock', document.getElementById('productStock').value);
    formData.append('ingredients', JSON.stringify(ingredients));
    
    if (imageFile) {
        formData.append('image', imageFile);
    }
    
    try {
        const url = id ? `${API_URL}/products/${id}` : `${API_URL}/products`;
        const method = id ? 'PUT' : 'POST';
        
        const response = await fetch(url, {
            method: method,
            body: formData
        });
        
        const data = await response.json();
        
        if (data.success) {
            alert(id ? '✅ Produit modifié' : '✅ Produit ajouté');
            productModal.hide();
            loadProducts();
        } else {
            alert('❌ Erreur: ' + data.error);
        }
    } catch (error) {
        console.error('Erreur:', error);
        alert('❌ Erreur');
    }
}