const neo4j = require('neo4j-driver');
require('dotenv').config();

const driver = neo4j.driver(
  process.env.NEO4J_URI,
  neo4j.auth.basic(process.env.NEO4J_USER, process.env.NEO4J_PASSWORD)
);

async function initDatabase() {
  const session = driver.session();
  try {
    // Créer les contraintes
    await session.run('CREATE CONSTRAINT product_id IF NOT EXISTS FOR (p:Product) REQUIRE p.id IS UNIQUE');
    await session.run('CREATE CONSTRAINT customer_id IF NOT EXISTS FOR (c:Customer) REQUIRE c.id IS UNIQUE');
    await session.run('CREATE CONSTRAINT order_id IF NOT EXISTS FOR (o:Order) REQUIRE o.id IS UNIQUE');
    
    console.log('✅ Base de données initialisée');
  } catch (error) {
    console.error('❌ Erreur:', error);
  } finally {
    await session.close();
  }
}

module.exports = { driver, initDatabase };