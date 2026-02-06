# EX280 Trainer

Application d'entraînement pour l'examen **Red Hat EX280 — OpenShift Administration II**.

Deux modes : **Quiz** (QCM, vrai/faux) et **Commande** (saisie de commandes `oc`/`kubectl`).
Scoring par domaine, mode faiblesses, banque locale + génération LLM, correction par IA avec explications courtes.

## Stack

| Couche | Technologie |
|--------|-------------|
| Frontend | HTML, Vanilla JS (ES modules), TailwindCSS (CDN), Flowbite (CDN) |
| Backend | Node.js, Express, OpenAI API (proxy) |
| Persistance | localStorage (navigateur) |
| PWA | Service Worker, cache app shell + seed bank |

## Démarrage rapide

### 1. Backend

```bash
cd server
npm install
cp .env.example .env
# Éditer .env et ajouter votre clé OPENAI_API_KEY
npm run dev    # Démarre sur http://localhost:8787
```

### 2. Frontend

```bash
npx serve web -l 8089
# Ouvrir http://localhost:8089
```

## Endpoints API

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/generate` | Générer des questions via LLM |
| POST | `/api/grade` | Corriger une réponse via LLM |

## Domaines EX280

1. Projets & Accès
2. RBAC & Sécurité
3. Workloads & Déploiements
4. Builds & Images
5. Réseau & Routes
6. Stockage
7. Opérateurs
8. Dépannage
9. Templates & Kustomize
10. Observabilité

## Fonctionnalités

- **Mode Quiz** : QCM simple, QCM multiple, vrai/faux — correction locale + explication LLM
- **Mode Commande** : saisie libre de commandes shell — correction par jugement LLM
- **Mode faiblesses** : priorise les domaines avec la plus faible précision
- **Stats** : précision globale et par domaine, historique des sessions
- **PWA** : app shell + seed bank disponibles hors-ligne ; fonctions LLM désactivées offline
- **Sécurité** : aucune clé API exposée au navigateur ; tous les appels LLM passent par le proxy backend

## Structure

```
web/                  Frontend statique
  index.html          Page d'accueil + config session
  quiz.html           Mode Quiz
  command.html        Mode Commande
  stats.html          Statistiques
  assets/             Modules JS
  data/               Banque de questions seed
  sw.js               Service Worker
  manifest.webmanifest

server/               Backend Node.js
  server.js           Point d'entrée Express
  routes/             Routes API (generate, grade)
  lib/                Modules utilitaires
  .env.example        Template variables d'environnement
```
