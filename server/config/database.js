require("dotenv").config({ quiet: true });
const mysql = require("mysql2/promise");

const pool = mysql.createPool({
    host: process.env.MYSQL_HOST || "localhost",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE,
    waitForConnections: true,
    connectionLimit: 10,
});

const testPoolConnection = async function() {
    try {
        await pool.query("SELECT 1");
        console.log("Database connection successful");
        
    } catch (err) {
        console.error("Database connection failed:", err);
        throw err;
    }
};

module.exports = {pool, testPoolConnection};