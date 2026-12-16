require("dotenv").config(); // Chargement des variables du fichier .env

const express = require("express"); // Importation du framework Express
const sqlite3 = require("sqlite3").verbose(); // Importation du module SQLite
const path = require("path"); // Module de gestion des chemins de fichiers
const fs = require("fs"); // Module pour vérifier l'existence des fichiers
const app = express(); // Création de l'application Express

/* =====================================
   CONFIGURATION EXPRESS
===================================== */
app.use(express.json()); // Autorise la réception de données au format JSON
app.use(express.urlencoded({ extended: true })); // Récupère les données des formulaires

// Dossier contenant index.html
app.use(express.static(path.join(__dirname, "public"))); // Rend le dossier public accessible depuis le navigateur

/* =====================================
   CONNEXION SQLITE
===================================== */
function resoudreCheminBase() {
    if (process.env.DB_PATH) {
        return path.resolve(__dirname, process.env.DB_PATH);
    }

    const candidatMinuscule = path.join(__dirname, "carrefour.db");
    const candidatMajuscule = path.join(__dirname, "Carrefour.db");

    if (fs.existsSync(candidatMinuscule)) {
        return candidatMinuscule;
    }
    if (fs.existsSync(candidatMajuscule)) {
        return candidatMajuscule;
    }
    return candidatMinuscule;
}

const dbPath = resoudreCheminBase();
console.log("Base SQLite :", dbPath); // Affiche le chemin de la base utilisée

const db = new sqlite3.Database(dbPath, (err) => { // Ouverture de la connexion à la base SQLite
    if (err) {
        console.error("Erreur connexion SQLite :", err.message); // Affiche une erreur en cas d'échec
    } else {
        console.log("Connexion SQLite réussie."); // Confirme la connexion
    }
});

/* =====================================
   VALIDATION EAN-13
===================================== */
function estEAN13Valide(code) { // Vérifie la validité d'un code-barres EAN-13
    if (!/^\d{13}$/.test(code)) { // Vérifie la présence de 13 chiffres
        return false;
    }

    let somme = 0;
    for (let i = 0; i < 12; i++) { // Parcourt les 12 premiers chiffres
        const chiffre = Number(code[i]); // Convertit le caractère en nombre
        somme += (i % 2 === 0) ? chiffre : chiffre * 3; // Applique les coefficients 1 et 3
    }
    const cle = (10 - (somme % 10)) % 10; // Calcule la clé de contrôle
    return cle === Number(code[12]); // Compare la clé calculée au dernier chiffre
}

/* =====================================
   API : RECHERCHE D'UN ARTICLE
===================================== */
app.post("/api/article", (req, res) => { // Déclare une route POST pour rechercher un article
    console.log("Requête reçue :", req.body); // Affiche les données reçues
    const codeBarre = req.body.codeBarre; // Récupère le code-barres envoyé par le client

    // Vérification de la présence du code
    if (!codeBarre) {
        return res.status(400).json({ // Retourne une erreur HTTP 400 au client
            message: "BAD_REQUEST",
            error: "Code-barres manquant."
        });
    }

    // Vérification du format EAN-13
    if (!estEAN13Valide(codeBarre)) { // Appelle la fonction de validation
        return res.status(400).json({ // Retourne une erreur HTTP 400
            message: "INVALID_EAN13",
            error: "Code-barres EAN-13 invalide."
        });
    }

    // Prépare la requête SQL avec un paramètre
    const sql = `SELECT codeBarre, designation, prix FROM articles WHERE codeBarre = ?`;

    // Recherche dans SQLite
    db.get(sql, [codeBarre], (err, row) => { // Exécute la requête et récupère un seul résultat
        if (err) {
            console.error("Erreur SQLite :", err.message); // Affiche l'erreur SQL exacte dans les logs
            return res.status(500).json({ // Retourne une erreur HTTP 500
                message: "DATABASE_ERROR",
                error: "Erreur lors de la recherche."
            });
        }

        // Article absent
        if (!row) {
            return res.status(404).json({ // Retourne une erreur HTTP 404 : article introuvable
                message: "NOT_FOUND"
            });
        }

        // Article trouvé
        console.log("Article trouvé :", row); // Affiche les informations de l'article
        res.json({ // Renvoie les informations au client au format JSON
            message: "OK",
            results: row
        });
    });
});

/* =====================================
   ARRET PROPRE
===================================== */
function arreterServeur() { // Fonction appelée lors de l'arrêt du serveur
    console.log("Arrêt du serveur...");

    server.close(() => { // Arrête le serveur HTTP après les requêtes en cours
        db.close((err) => { // Ferme la connexion à la base SQLite
            if (err) {
                console.error("Erreur fermeture SQLite :", err.message);
            } else {
                console.log("Connexion SQLite fermée.");
            }
            process.exit(0); // Termine le processus Node.js
        });
    });
}

/* =====================================
   LANCEMENT DU SERVEUR
===================================== */
const PORT = process.env.PORT || 8080; // Récupère le port défini dans .env ou utilise 8080
const server = app.listen(PORT, "0.0.0.0", () => { // Démarre le serveur et accepte les connexions réseau
    console.log("----------------------------------");
    console.log("Scanner EAN-13");
    console.log("Serveur Node.js démarré");
    console.log("Port :", PORT);
    console.log("Base SQLite :", dbPath);
    console.log("----------------------------------");
});

process.on("SIGINT", arreterServeur); // Détecte Ctrl+C dans le terminal
process.on("SIGTERM", arreterServeur); // Détecte une demande d'arrêt du système ou de Render