const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { driver, initDatabase } = require('./database');

const app = express();
const PORT = process.env.PORT || 5000;

// Créer le dossier uploads s'il n'existe pas
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}

// Configuration Multer pour l'upload d'images
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/');
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    const filetypes = /jpeg|jpg|png|gif|webp/;
    const mimetype = filetypes.test(file.mimetype);
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    
    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('Seulement les images sont acceptées!'));
  }
});

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// ==================== AUTHENTIFICATION CLIENT ====================

app.post('/api/auth/register', async (req, res) => {
  const session = driver.session();
  try {
    const { name, email, phone, password } = req.body;
    
    const checkEmail = await session.run(
      'MATCH (c:Customer {email: $email}) RETURN c',
      { email }
    );
    
    if (checkEmail.records.length > 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'Cet email est déjà utilisé' 
      });
    }
    
    const result = await session.run(
      `CREATE (c:Customer {
        id: randomUUID(),
        name: $name,
        email: $email,
        phone: $phone,
        password: $password,
        loyaltyPoints: 0,
        createdAt: datetime()
      }) RETURN c`,
      { name, email, phone, password }
    );
    
    const customer = result.records[0].get('c').properties;
    delete customer.password;
    
    console.log('✅ Nouveau client inscrit:', customer.name);
    res.json({ success: true, customer });
  } catch (error) {
    console.error('❌ Erreur inscription:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.post('/api/auth/login', async (req, res) => {
  const session = driver.session();
  try {
    const { email, password } = req.body;
    
    const result = await session.run(
      'MATCH (c:Customer {email: $email, password: $password}) RETURN c',
      { email, password }
    );
    
    if (result.records.length === 0) {
      return res.status(401).json({ 
        success: false, 
        message: 'Email ou mot de passe incorrect' 
      });
    }
    
    const customer = result.records[0].get('c').properties;
    delete customer.password;
    
    console.log('✅ Client connecté:', customer.name);
    res.json({ success: true, customer });
  } catch (error) {
    console.error('❌ Erreur connexion:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.get('/api/auth/check-email/:email', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      'MATCH (c:Customer {email: $email}) RETURN c',
      { email: req.params.email }
    );
    
    res.json({ 
      success: true, 
      exists: result.records.length > 0 
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// ==================== PRODUITS ====================

app.post('/api/products', upload.single('image'), async (req, res) => {
  const session = driver.session();
  try {
    const { name, category, price, stock, ingredients } = req.body;
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
    
    const result = await session.run(
      `CREATE (p:Product {
        id: randomUUID(),
        name: $name,
        category: $category,
        price: $price,
        stock: $stock,
        ingredients: $ingredients,
        imageUrl: $imageUrl,
        createdAt: datetime()
      }) RETURN p`,
      { 
        name, 
        category, 
        price: parseFloat(price), 
        stock: parseInt(stock), 
        ingredients: ingredients ? JSON.parse(ingredients) : [],
        imageUrl
      }
    );
    res.json({ success: true, product: result.records[0].get('p').properties });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.get('/api/products', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run('MATCH (p:Product) WHERE p.stock > 0 RETURN p ORDER BY p.name');
    const products = result.records.map(r => r.get('p').properties);
    res.json({ success: true, products });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.get('/api/products/:id', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      'MATCH (p:Product {id: $id}) RETURN p',
      { id: req.params.id }
    );
    if (result.records.length === 0) {
      return res.status(404).json({ success: false, message: 'Produit non trouvé' });
    }
    res.json({ success: true, product: result.records[0].get('p').properties });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.get('/api/products/category/:category', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      'MATCH (p:Product {category: $category}) WHERE p.stock > 0 RETURN p ORDER BY p.name',
      { category: req.params.category }
    );
    const products = result.records.map(r => r.get('p').properties);
    res.json({ success: true, products });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.get('/api/products/search/:query', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      `MATCH (p:Product) 
       WHERE toLower(p.name) CONTAINS toLower($query) 
       AND p.stock > 0
       RETURN p 
       ORDER BY p.name`,
      { query: req.params.query }
    );
    const products = result.records.map(r => r.get('p').properties);
    res.json({ success: true, products });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.put('/api/products/:id', upload.single('image'), async (req, res) => {
  const session = driver.session();
  try {
    const { name, category, price, stock, ingredients } = req.body;
    
    let updateQuery = `MATCH (p:Product {id: $id})
       SET p.name = $name, p.category = $category, p.price = $price,
           p.stock = $stock, p.ingredients = $ingredients`;
    
    const params = { 
      id: req.params.id, 
      name, 
      category, 
      price: parseFloat(price), 
      stock: parseInt(stock), 
      ingredients: ingredients ? JSON.parse(ingredients) : []
    };
    
    if (req.file) {
      updateQuery += `, p.imageUrl = $imageUrl`;
      params.imageUrl = `/uploads/${req.file.filename}`;
    }
    
    updateQuery += ` RETURN p`;
    
    const result = await session.run(updateQuery, params);
    
    if (result.records.length === 0) {
      return res.status(404).json({ success: false, message: 'Produit non trouvé' });
    }
    res.json({ success: true, product: result.records[0].get('p').properties });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.delete('/api/products/:id', async (req, res) => {
  const session = driver.session();
  try {
    await session.run('MATCH (p:Product {id: $id}) DELETE p', { id: req.params.id });
    res.json({ success: true, message: 'Produit supprimé' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// ==================== CLIENTS ====================

app.post('/api/customers', async (req, res) => {
  const session = driver.session();
  try {
    const { name, email, phone } = req.body;
    const result = await session.run(
      `CREATE (c:Customer {
        id: randomUUID(),
        name: $name,
        email: $email,
        phone: $phone,
        loyaltyPoints: 0,
        createdAt: datetime()
      }) RETURN c`,
      { name, email, phone }
    );
    res.json({ success: true, customer: result.records[0].get('c').properties });
  } catch (error) {
    console.error('❌ Erreur création client:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.get('/api/customers', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run('MATCH (c:Customer) RETURN c ORDER BY c.name');
    const customers = result.records.map(r => r.get('c').properties);
    res.json({ success: true, customers });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.get('/api/customers/:id', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      'MATCH (c:Customer {id: $id}) RETURN c',
      { id: req.params.id }
    );
    
    if (result.records.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Client non trouvé' 
      });
    }
    
    const customer = result.records[0].get('c').properties;
    res.json({ success: true, customer });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.put('/api/customers/:id', async (req, res) => {
  const session = driver.session();
  try {
    const { name, email, phone } = req.body;
    
    const result = await session.run(
      `MATCH (c:Customer {id: $id})
       SET c.name = $name, c.email = $email, c.phone = $phone
       RETURN c`,
      { id: req.params.id, name, email, phone }
    );
    
    if (result.records.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Client non trouvé' 
      });
    }
    
    const customer = result.records[0].get('c').properties;
    res.json({ success: true, customer });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.delete('/api/customers/:id', async (req, res) => {
  const session = driver.session();
  try {
    const checkOrders = await session.run(
      'MATCH (c:Customer {id: $id})-[:PLACED]->(o:Order) RETURN count(o) as orderCount',
      { id: req.params.id }
    );
    
    const orderCount = checkOrders.records[0].get('orderCount').toNumber();
    
    if (orderCount > 0) {
      return res.status(400).json({ 
        success: false, 
        message: `Impossible de supprimer ce client car il a ${orderCount} commande(s)` 
      });
    }
    
    await session.run(
      'MATCH (c:Customer {id: $id}) DETACH DELETE c', 
      { id: req.params.id }
    );
    
    res.json({ success: true, message: 'Client supprimé' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.get('/api/customers/:id/orders', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      `MATCH (c:Customer {id: $customerId})-[:PLACED]->(o:Order)
       RETURN o.id as id,
              o.total as total,
              o.status as status,
              o.date as date
       ORDER BY o.date DESC`,
      { customerId: req.params.id }
    );
    
    const orders = result.records.map(r => {
      const dateValue = r.get('date');
      let dateString;
      
      if (dateValue && typeof dateValue === 'object') {
        if (dateValue.toString) {
          dateString = dateValue.toString();
        } else if (dateValue.year) {
          dateString = new Date(
            dateValue.year.toNumber ? dateValue.year.toNumber() : dateValue.year,
            (dateValue.month.toNumber ? dateValue.month.toNumber() : dateValue.month) - 1,
            dateValue.day.toNumber ? dateValue.day.toNumber() : dateValue.day
          ).toISOString();
        }
      } else {
        dateString = dateValue || new Date().toISOString();
      }
      
      return {
        id: r.get('id'),
        total: r.get('total'),
        status: r.get('status'),
        date: dateString
      };
    });
    
    res.json({ success: true, orders });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.get('/api/customers/:customerId/orders/:orderId', async (req, res) => {
  const session = driver.session();
  try {
    const orderResult = await session.run(
      `MATCH (c:Customer {id: $customerId})-[:PLACED]->(o:Order {id: $orderId})
       RETURN o`,
      { customerId: req.params.customerId, orderId: req.params.orderId }
    );
    
    if (orderResult.records.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Commande non trouvée' 
      });
    }
    
    const orderProps = orderResult.records[0].get('o').properties;
    
    // Convertir la date
    let dateString = new Date().toISOString();
    if (orderProps.date) {
      const dateValue = orderProps.date;
      if (dateValue.year) {
        dateString = new Date(
          dateValue.year.toNumber ? dateValue.year.toNumber() : dateValue.year,
          (dateValue.month.toNumber ? dateValue.month.toNumber() : dateValue.month) - 1,
          dateValue.day.toNumber ? dateValue.day.toNumber() : dateValue.day,
          dateValue.hour ? (dateValue.hour.toNumber ? dateValue.hour.toNumber() : dateValue.hour) : 0,
          dateValue.minute ? (dateValue.minute.toNumber ? dateValue.minute.toNumber() : dateValue.minute) : 0
        ).toISOString();
      }
    }
    
    const order = {
      id: orderProps.id,
      total: orderProps.total,
      status: orderProps.status,
      date: dateString,
      items: []
    };
    
    // Récupérer les PRODUITS
    const productsResult = await session.run(
      `MATCH (o:Order {id: $orderId})-[r:CONTAINS]->(p:Product)
       RETURN p.name as name, 
              p.imageUrl as imageUrl,
              r.quantity as quantity, 
              p.price as price,
              'product' as type`,
      { orderId: req.params.orderId }
    );
    
    // Récupérer les COMBOS
    const combosResult = await session.run(
      `MATCH (o:Order {id: $orderId})-[r:CONTAINS_COMBO]->(c:Combo)
       RETURN c.name as name, 
              c.imageUrl as imageUrl,
              r.quantity as quantity, 
              c.price as price,
              'combo' as type`,
      { orderId: req.params.orderId }
    );
    
    // Combiner produits et combos
    order.items = [
      ...productsResult.records.map(r => ({
        name: r.get('name'),
        imageUrl: r.get('imageUrl'),
        quantity: r.get('quantity').toNumber ? r.get('quantity').toNumber() : r.get('quantity'),
        price: r.get('price'),
        type: 'product'
      })),
      ...combosResult.records.map(r => ({
        name: r.get('name'),
        imageUrl: r.get('imageUrl'),
        quantity: r.get('quantity').toNumber ? r.get('quantity').toNumber() : r.get('quantity'),
        price: r.get('price'),
        type: 'combo'
      }))
    ];
    
    console.log('✅ Commande récupérée avec', order.items.length, 'items');
    res.json({ success: true, order });
  } catch (error) {
    console.error('❌ Erreur récupération commande:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// ==================== COMMANDES ====================
app.post('/api/orders', async (req, res) => {
  const session = driver.session();
  try {
    const { customerId, items, status } = req.body;
    
    console.log('📦 Création commande:', { customerId, items, status });
    
    let total = 0;
    
    // Calculer le total (produits et combos)
    for (const item of items) {
      if (item.productId) {
        // C'est un produit
        const productResult = await session.run(
          'MATCH (p:Product {id: $productId}) RETURN p.price as price',
          { productId: item.productId }
        );
        if (productResult.records.length > 0) {
          total += productResult.records[0].get('price') * item.quantity;
        }
      } else if (item.comboId) {
        // C'est un combo
        const comboResult = await session.run(
          'MATCH (c:Combo {id: $comboId}) RETURN c.price as price',
          { comboId: item.comboId }
        );
        if (comboResult.records.length > 0) {
          total += comboResult.records[0].get('price') * item.quantity;
        }
      }
    }
    
    // Créer la commande
    const orderResult = await session.run(
      `MATCH (c:Customer {id: $customerId})
       CREATE (o:Order {
         id: randomUUID(),
         total: $total,
         status: $status,
         date: datetime()
       })
       CREATE (c)-[:PLACED]->(o)
       RETURN o`,
      { customerId, total, status: status || 'en attente' }
    );

    const orderId = orderResult.records[0].get('o').properties.id;

    // Lier les items à la commande
    for (const item of items) {
      if (item.productId) {
        // Lier produit
        await session.run(
          `MATCH (o:Order {id: $orderId})
           MATCH (p:Product {id: $productId})
           CREATE (o)-[:CONTAINS {quantity: $quantity}]->(p)
           SET p.stock = p.stock - $quantity`,
          { 
            orderId, 
            productId: item.productId, 
            quantity: item.quantity 
          }
        );
      } else if (item.comboId) {
        // Lier combo
        await session.run(
          `MATCH (o:Order {id: $orderId})
           MATCH (c:Combo {id: $comboId})
           CREATE (o)-[:CONTAINS_COMBO {quantity: $quantity}]->(c)`,
          { 
            orderId, 
            comboId: item.comboId, 
            quantity: item.quantity 
          }
        );
      }
    }
    
    // Points de fidélité
    await session.run(
      `MATCH (c:Customer {id: $customerId})
       SET c.loyaltyPoints = c.loyaltyPoints + $points`,
      { customerId, points: Math.floor(total / 10) }
    );
    
    console.log('✅ Commande créée:', orderId);
    res.json({ success: true, order: orderResult.records[0].get('o').properties });
  } catch (error) {
    console.error('❌ Erreur création commande:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});
// ==================== SUPPRIMER UNE COMMANDE ====================

app.delete('/api/orders/:id', async (req, res) => {
  const session = driver.session();
  try {
    // Vérifier si la commande existe
    const checkOrder = await session.run(
      'MATCH (o:Order {id: $id}) RETURN o',
      { id: req.params.id }
    );
    
    if (checkOrder.records.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Commande non trouvée' 
      });
    }
    
    // Supprimer la commande et toutes ses relations
    await session.run(
      'MATCH (o:Order {id: $id}) DETACH DELETE o',
      { id: req.params.id }
    );
    
    console.log('✅ Commande supprimée:', req.params.id);
    res.json({ success: true, message: 'Commande supprimée avec succès' });
  } catch (error) {
    console.error('❌ Erreur suppression commande:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// ==================== ROUTES ADMIN POUR LES COMMANDES ====================

app.get('/api/orders', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      `MATCH (c:Customer)-[:PLACED]->(o:Order)
       RETURN o.id as id,
              o.total as total,
              o.status as status,
              o.date as date,
              c.name as customerName
       ORDER BY o.date DESC`
    );
    
    const orders = result.records.map(r => {
      const dateValue = r.get('date');
      let dateString;
      
      if (dateValue && typeof dateValue === 'object') {
        if (dateValue.toString) {
          dateString = dateValue.toString();
        } else if (dateValue.year) {
          dateString = new Date(
            dateValue.year.toNumber ? dateValue.year.toNumber() : dateValue.year,
            (dateValue.month.toNumber ? dateValue.month.toNumber() : dateValue.month) - 1,
            dateValue.day.toNumber ? dateValue.day.toNumber() : dateValue.day,
            dateValue.hour ? (dateValue.hour.toNumber ? dateValue.hour.toNumber() : dateValue.hour) : 0,
            dateValue.minute ? (dateValue.minute.toNumber ? dateValue.minute.toNumber() : dateValue.minute) : 0,
            dateValue.second ? (dateValue.second.toNumber ? dateValue.second.toNumber() : dateValue.second) : 0
          ).toISOString();
        }
      } else {
        dateString = dateValue || new Date().toISOString();
      }
      
      return {
        id: r.get('id'),
        total: r.get('total'),
        status: r.get('status'),
        date: dateString,
        customerName: r.get('customerName')
      };
    });
    
    res.json({ success: true, orders });
  } catch (error) {
    console.error('❌ Erreur récupération commandes:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.get('/api/orders/:id', async (req, res) => {
  const session = driver.session();
  try {
    const orderResult = await session.run(
      `MATCH (c:Customer)-[:PLACED]->(o:Order {id: $orderId})
       RETURN o, c.name as customerName`,
      { orderId: req.params.id }
    );
    
    if (orderResult.records.length === 0) {
      return res.status(404).json({ success: false, message: 'Commande non trouvée' });
    }
    
    const orderProps = orderResult.records[0].get('o').properties;
    const customerName = orderResult.records[0].get('customerName');
    
    // Convertir la date
    let dateString = new Date().toISOString();
    if (orderProps.date) {
      const dateValue = orderProps.date;
      if (dateValue.year) {
        dateString = new Date(
          dateValue.year.toNumber ? dateValue.year.toNumber() : dateValue.year,
          (dateValue.month.toNumber ? dateValue.month.toNumber() : dateValue.month) - 1,
          dateValue.day.toNumber ? dateValue.day.toNumber() : dateValue.day,
          dateValue.hour ? (dateValue.hour.toNumber ? dateValue.hour.toNumber() : dateValue.hour) : 0,
          dateValue.minute ? (dateValue.minute.toNumber ? dateValue.minute.toNumber() : dateValue.minute) : 0
        ).toISOString();
      }
    }
    
    const order = {
      id: orderProps.id,
      total: orderProps.total,
      status: orderProps.status,
      date: dateString,
      customerName: customerName,
      items: []
    };
    
    // Récupérer les PRODUITS
    const productsResult = await session.run(
      `MATCH (o:Order {id: $orderId})-[r:CONTAINS]->(p:Product)
       RETURN p.name as name, r.quantity as quantity, p.price as price`,
      { orderId: req.params.id }
    );
    
    // Récupérer les COMBOS
    const combosResult = await session.run(
      `MATCH (o:Order {id: $orderId})-[r:CONTAINS_COMBO]->(c:Combo)
       RETURN c.name as name, r.quantity as quantity, c.price as price`,
      { orderId: req.params.id }
    );
    
    order.items = [
      ...productsResult.records.map(r => ({
        name: r.get('name'),
        quantity: r.get('quantity').toNumber ? r.get('quantity').toNumber() : r.get('quantity'),
        price: r.get('price')
      })),
      ...combosResult.records.map(r => ({
        name: r.get('name'),
        quantity: r.get('quantity').toNumber ? r.get('quantity').toNumber() : r.get('quantity'),
        price: r.get('price')
      }))
    ];
    
    res.json({ success: true, order });
  } catch (error) {
    console.error('❌ Erreur récupération commande:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

app.put('/api/orders/:id/status', async (req, res) => {
  const session = driver.session();
  try {
    const { status } = req.body;
    const result = await session.run(
      `MATCH (o:Order {id: $id})
       SET o.status = $status
       RETURN o`,
      { id: req.params.id, status }
    );
    if (result.records.length === 0) {
      return res.status(404).json({ success: false, message: 'Commande non trouvée' });
    }
    res.json({ success: true, order: result.records[0].get('o').properties });
  } catch (error) {
    console.error('❌ Erreur mise à jour statut:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// ==================== STATISTIQUES ====================

app.get('/api/stats', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      `MATCH (o:Order)
       WITH collect(o) as orders
       RETURN size(orders) as totalOrders,
              CASE WHEN size(orders) > 0 
                   THEN reduce(s = 0.0, order IN orders | s + order.total)
                   ELSE 0.0 
              END as totalRevenue,
              CASE WHEN size(orders) > 0 
                   THEN reduce(s = 0.0, order IN orders | s + order.total) / size(orders)
                   ELSE 0.0 
              END as avgOrderValue`
    );
    
    const record = result.records[0];
    let totalOrders = 0;
    let totalRevenue = 0;
    let avgOrderValue = 0;
    
    if (record) {
      const ordersValue = record.get('totalOrders');
      totalOrders = (typeof ordersValue === 'object' && ordersValue.toNumber) 
        ? ordersValue.toNumber() 
        : (ordersValue || 0);
      
      const revenueValue = record.get('totalRevenue');
      totalRevenue = typeof revenueValue === 'number' 
        ? revenueValue 
        : (revenueValue || 0);
      
      const avgValue = record.get('avgOrderValue');
      avgOrderValue = typeof avgValue === 'number' 
        ? avgValue 
        : (avgValue || 0);
    }
    
    const topProducts = await session.run(
      `MATCH (o:Order)-[r:CONTAINS]->(p:Product)
       RETURN p.name as name, 
              p.category as category,
              sum(r.quantity) as totalSold
       ORDER BY totalSold DESC
       LIMIT 5`
    );
    
    const stats = {
      totalOrders: totalOrders,
      totalRevenue: parseFloat(totalRevenue.toFixed(2)),
      avgOrderValue: parseFloat(avgOrderValue.toFixed(2)),
      topProducts: topProducts.records.map(r => {
        const soldValue = r.get('totalSold');
        return {
          name: r.get('name'),
          category: r.get('category'),
          totalSold: (typeof soldValue === 'object' && soldValue.toNumber) 
            ? soldValue.toNumber() 
            : soldValue
        };
      })
    };
    
    res.json({ success: true, stats });
  } catch (error) {
    res.status(500).json({ 
      success: false, 
      error: error.message,
      stats: {
        totalOrders: 0,
        totalRevenue: 0,
        avgOrderValue: 0,
        topProducts: []
      }
    });
  } finally {
    await session.close();
  }
});

// ==================== DÉMARRAGE ====================

async function startServer() {
  try {
    await initDatabase();
    app.listen(PORT, () => {
      console.log(`🚀 Serveur démarré sur http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Erreur:', error);
    process.exit(1);
  }
}


// ==================== COMBOS ET MENUS ====================

// Créer un combo
app.post('/api/combos', upload.single('image'), async (req, res) => {
  const session = driver.session();
  try {
    const { name, description, category, price, discount, productIds } = req.body;
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
    
    // Calculer le prix original total
    let originalPrice = 0;
    const parsedProductIds = JSON.parse(productIds);
    
    for (const productId of parsedProductIds) {
      const result = await session.run(
        'MATCH (p:Product {id: $id}) RETURN p.price as price',
        { id: productId }
      );
      if (result.records.length > 0) {
        originalPrice += result.records[0].get('price');
      }
    }
    
    // Créer le combo
    const comboResult = await session.run(
      `CREATE (c:Combo {
        id: randomUUID(),
        name: $name,
        description: $description,
        category: $category,
        price: $price,
        originalPrice: $originalPrice,
        discount: $discount,
        imageUrl: $imageUrl,
        createdAt: datetime()
      }) RETURN c`,
      { 
        name, 
        description,
        category,
        price: parseFloat(price),
        originalPrice,
        discount: parseFloat(discount),
        imageUrl
      }
    );
    
    const combo = comboResult.records[0].get('c').properties;
    
    // Lier les produits au combo
    for (const productId of parsedProductIds) {
      await session.run(
        `MATCH (c:Combo {id: $comboId})
         MATCH (p:Product {id: $productId})
         CREATE (c)-[:INCLUDES]->(p)`,
        { comboId: combo.id, productId }
      );
    }
    
    console.log('✅ Combo créé:', combo.name);
    res.json({ success: true, combo });
  } catch (error) {
    console.error('❌ Erreur création combo:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// Obtenir tous les combos
app.get('/api/combos', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      `MATCH (c:Combo)
       OPTIONAL MATCH (c)-[:INCLUDES]->(p:Product)
       WITH c, collect(p) as products
       RETURN c, products
       ORDER BY c.name`
    );
    
    const combos = result.records.map(r => {
      const combo = r.get('c').properties;
      const products = r.get('products').map(p => p.properties);
      return { ...combo, products };
    });
    
    res.json({ success: true, combos });
  } catch (error) {
    console.error('❌ Erreur récupération combos:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// Obtenir un combo par ID
app.get('/api/combos/:id', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      `MATCH (c:Combo {id: $id})
       OPTIONAL MATCH (c)-[:INCLUDES]->(p:Product)
       WITH c, collect(p) as products
       RETURN c, products`,
      { id: req.params.id }
    );
    
    if (result.records.length === 0) {
      return res.status(404).json({ success: false, message: 'Combo non trouvé' });
    }
    
    const combo = result.records[0].get('c').properties;
    const products = result.records[0].get('products').map(p => p.properties);
    
    res.json({ success: true, combo: { ...combo, products } });
  } catch (error) {
    console.error('❌ Erreur récupération combo:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// Obtenir combos par catégorie
app.get('/api/combos/category/:category', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      `MATCH (c:Combo {category: $category})
       OPTIONAL MATCH (c)-[:INCLUDES]->(p:Product)
       WITH c, collect(p) as products
       RETURN c, products
       ORDER BY c.name`,
      { category: req.params.category }
    );
    
    const combos = result.records.map(r => {
      const combo = r.get('c').properties;
      const products = r.get('products').map(p => p.properties);
      return { ...combo, products };
    });
    
    res.json({ success: true, combos });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// Modifier un combo
app.put('/api/combos/:id', upload.single('image'), async (req, res) => {
  const session = driver.session();
  try {
    const { name, description, category, price, discount, productIds } = req.body;
    
    // Calculer le prix original si productIds fourni
    let originalPrice = 0;
    if (productIds) {
      const parsedProductIds = JSON.parse(productIds);
      for (const productId of parsedProductIds) {
        const result = await session.run(
          'MATCH (p:Product {id: $id}) RETURN p.price as price',
          { id: productId }
        );
        if (result.records.length > 0) {
          originalPrice += result.records[0].get('price');
        }
      }
    }
    
    let updateQuery = `MATCH (c:Combo {id: $id})
       SET c.name = $name, c.description = $description, 
           c.category = $category, c.price = $price, c.discount = $discount`;
    
    const params = { 
      id: req.params.id, 
      name, 
      description,
      category,
      price: parseFloat(price),
      discount: parseFloat(discount)
    };
    
    if (originalPrice > 0) {
      updateQuery += `, c.originalPrice = $originalPrice`;
      params.originalPrice = originalPrice;
    }
    
    if (req.file) {
      updateQuery += `, c.imageUrl = $imageUrl`;
      params.imageUrl = `/uploads/${req.file.filename}`;
    }
    
    updateQuery += ` RETURN c`;
    
    const result = await session.run(updateQuery, params);
    
    if (result.records.length === 0) {
      return res.status(404).json({ success: false, message: 'Combo non trouvé' });
    }
    
    // Mettre à jour les produits si fournis
    if (productIds) {
      // Supprimer anciennes relations
      await session.run(
        'MATCH (c:Combo {id: $id})-[r:INCLUDES]->() DELETE r',
        { id: req.params.id }
      );
      
      // Créer nouvelles relations
      const parsedProductIds = JSON.parse(productIds);
      for (const productId of parsedProductIds) {
        await session.run(
          `MATCH (c:Combo {id: $comboId})
           MATCH (p:Product {id: $productId})
           CREATE (c)-[:INCLUDES]->(p)`,
          { comboId: req.params.id, productId }
        );
      }
    }
    
    res.json({ success: true, combo: result.records[0].get('c').properties });
  } catch (error) {
    console.error('❌ Erreur modification combo:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// Supprimer un combo
app.delete('/api/combos/:id', async (req, res) => {
  const session = driver.session();
  try {
    await session.run(
      'MATCH (c:Combo {id: $id}) DETACH DELETE c',
      { id: req.params.id }
    );
    
    console.log('✅ Combo supprimé');
    res.json({ success: true, message: 'Combo supprimé' });
  } catch (error) {
    console.error('❌ Erreur suppression combo:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

console.log('✅ Routes Combos ajoutées au serveur');

// ==================== SYSTÈME D'AVIS SIMPLE ====================

// Ajouter un avis (produit OU combo)
app.post('/api/reviews', async (req, res) => {
  const session = driver.session();
  try {
    const { customerId, itemId, itemType, rating, comment } = req.body;
    // itemType: "Product" ou "Combo"
    
    // Vérifier si le client a déjà noté cet item
    const existingReview = await session.run(
      `MATCH (c:Customer {id: $customerId})-[r:REVIEWED]->(item {id: $itemId})
       RETURN r`,
      { customerId, itemId }
    );
    
    if (existingReview.records.length > 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'Vous avez déjà noté cet article' 
      });
    }
    
    // Créer l'avis
    const result = await session.run(
      `MATCH (c:Customer {id: $customerId})
       MATCH (item:${itemType} {id: $itemId})
       CREATE (c)-[r:REVIEWED {
         rating: $rating,
         comment: $comment,
         status: 'pending',
         createdAt: datetime()
       }]->(item)
       RETURN r, item.name as itemName`,
      { customerId, itemId, rating: parseInt(rating), comment }
    );
    
    // Mettre à jour la note moyenne
    await updateItemRating(session, itemId, itemType);
    
    console.log('✅ Avis ajouté en attente de modération');
    res.json({ 
      success: true, 
      review: result.records[0].get('r').properties,
      itemName: result.records[0].get('itemName')
    });
  } catch (error) {
    console.error('❌ Erreur ajout avis:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// Fonction pour calculer la note moyenne
async function updateItemRating(session, itemId, itemType) {
  await session.run(
    `MATCH (:Customer)-[r:REVIEWED {status: 'approved'}]->(item:${itemType} {id: $itemId})
     WITH item, avg(r.rating) as avgRating, count(r) as reviewCount
     SET item.rating = avgRating, item.reviewCount = reviewCount`,
    { itemId }
  );
}

// Obtenir les avis d'un item (produit ou combo)
app.get('/api/reviews/:itemType/:itemId', async (req, res) => {
  const session = driver.session();
  try {
    const { itemType, itemId } = req.params;
    
    const result = await session.run(
      `MATCH (c:Customer)-[r:REVIEWED {status: 'approved'}]->(item:${itemType} {id: $itemId})
       RETURN r, c.name as customerName, c.id as customerId
       ORDER BY r.createdAt DESC`,
      { itemId }
    );
    
    const reviews = result.records.map(r => ({
      ...r.get('r').properties,
      customerName: r.get('customerName'),
      customerId: r.get('customerId')
    }));
    
    res.json({ success: true, reviews });
  } catch (error) {
    console.error('❌ Erreur récupération avis:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// ADMIN: Obtenir TOUS les avis (en attente + approuvés)
app.get('/api/admin/reviews', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      `MATCH (c:Customer)-[r:REVIEWED]->(item)
       RETURN r, c.name as customerName, c.id as customerId,
              item.name as itemName, item.id as itemId,
              labels(item)[0] as itemType
       ORDER BY r.createdAt DESC`
    );
    
    const reviews = result.records.map(r => ({
      ...r.get('r').properties,
      customerName: r.get('customerName'),
      customerId: r.get('customerId'),
      itemName: r.get('itemName'),
      itemId: r.get('itemId'),
      itemType: r.get('itemType')
    }));
    
    console.log(`📋 ${reviews.length} avis récupérés pour l'admin`);
    res.json({ success: true, reviews });
  } catch (error) {
    console.error('❌ Erreur récupération avis admin:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// ADMIN: Approuver un avis
app.put('/api/admin/reviews/:customerId/:itemId/approve', async (req, res) => {
  const session = driver.session();
  try {
    const { customerId, itemId } = req.params;
    
    // Trouver l'avis et le type d'item
    const findResult = await session.run(
      `MATCH (c:Customer {id: $customerId})-[r:REVIEWED]->(item {id: $itemId})
       RETURN r, labels(item)[0] as itemType`,
      { customerId, itemId }
    );
    
    if (findResult.records.length === 0) {
      return res.status(404).json({ success: false, message: 'Avis non trouvé' });
    }
    
    const itemType = findResult.records[0].get('itemType');
    
    // Approuver l'avis
    await session.run(
      `MATCH (c:Customer {id: $customerId})-[r:REVIEWED]->(item {id: $itemId})
       SET r.status = 'approved'`,
      { customerId, itemId }
    );
    
    // Mettre à jour la note moyenne
    await updateItemRating(session, itemId, itemType);
    
    console.log('✅ Avis approuvé');
    res.json({ success: true, message: 'Avis approuvé' });
  } catch (error) {
    console.error('❌ Erreur approbation avis:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// ADMIN: Rejeter un avis
app.put('/api/admin/reviews/:customerId/:itemId/reject', async (req, res) => {
  const session = driver.session();
  try {
    const { customerId, itemId } = req.params;
    
    await session.run(
      `MATCH (c:Customer {id: $customerId})-[r:REVIEWED]->(item {id: $itemId})
       SET r.status = 'rejected'`,
      { customerId, itemId }
    );
    
    console.log('❌ Avis rejeté');
    res.json({ success: true, message: 'Avis rejeté' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// ADMIN: Supprimer un avis
app.delete('/api/admin/reviews/:customerId/:itemId', async (req, res) => {
  const session = driver.session();
  try {
    const { customerId, itemId } = req.params;
    
    // Trouver le type d'item avant de supprimer
    const findResult = await session.run(
      `MATCH (c:Customer {id: $customerId})-[r:REVIEWED]->(item {id: $itemId})
       RETURN labels(item)[0] as itemType`,
      { customerId, itemId }
    );
    
    if (findResult.records.length === 0) {
      return res.status(404).json({ success: false, message: 'Avis non trouvé' });
    }
    
    const itemType = findResult.records[0].get('itemType');
    
    // Supprimer l'avis
    await session.run(
      `MATCH (c:Customer {id: $customerId})-[r:REVIEWED]->(item {id: $itemId})
       DELETE r`,
      { customerId, itemId }
    );
    
    // Mettre à jour la note moyenne
    await updateItemRating(session, itemId, itemType);
    
    console.log('🗑️ Avis supprimé');
    res.json({ success: true, message: 'Avis supprimé' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

// Statistiques des avis (admin)
app.get('/api/admin/reviews/stats', async (req, res) => {
  const session = driver.session();
  try {
    const result = await session.run(
      `MATCH ()-[r:REVIEWED]->()
       RETURN 
         count(CASE WHEN r.status = 'pending' THEN 1 END) as pending,
         count(CASE WHEN r.status = 'approved' THEN 1 END) as approved,
         count(CASE WHEN r.status = 'rejected' THEN 1 END) as rejected,
         avg(r.rating) as avgRating,
         count(r) as total`
    );
    
    const record = result.records[0];
    const stats = {
      pending: record.get('pending').toNumber ? record.get('pending').toNumber() : record.get('pending'),
      approved: record.get('approved').toNumber ? record.get('approved').toNumber() : record.get('approved'),
      rejected: record.get('rejected').toNumber ? record.get('rejected').toNumber() : record.get('rejected'),
      total: record.get('total').toNumber ? record.get('total').toNumber() : record.get('total'),
      avgRating: record.get('avgRating') || 0
    };
    
    res.json({ success: true, stats });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  } finally {
    await session.close();
  }
});

console.log('✅ Routes Système d\'Avis ajoutées au serveur');
startServer();