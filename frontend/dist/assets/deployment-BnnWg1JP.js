import{j as e,b4 as f,G as $,B as R,d as C,D as v,aR as A,q as S,a8 as y,C as O,aj as T,F as I,$ as M,M as E,X as L,L as F,V as U,Q as B,ak as z,da as P,d7 as H}from"./index-CAfJYjae.js";import{a as g}from"./vendor-monaco-0VxFDmV6.js";import{J as G}from"./vendor-zip-D7CeF3Hp.js";import"./vendor-db-wasm-B7I2ac-9.js";import"./vendor-pdf-BNv54AcC.js";import"./vendor-xlsx-BgXFAeNA.js";import"./toPropertyKey-CRiWmNXX.js";class W{static generateComposeFiles(t){const a=[];let r=`version: '3.8'

# ==========================================================
# 1-Klick Docker Compose Multi-Container Stack
# Project: ${t.projectName}
# Stack: ${t.backendLanguage.toUpperCase()} + ${t.dbEngine.toUpperCase()} + ${t.reverseProxy.toUpperCase()}
# ==========================================================

networks:
  app-network:
    driver: bridge

volumes:
  db_data:
    driver: local
  ${t.includeRedis?`redis_data:
    driver: local`:""}

services:
`;t.dbEngine==="postgres"?r+=`  db:
    image: postgres:${t.dbVersion||"16-alpine"}
    container_name: \${COMPOSE_PROJECT_NAME:-${t.projectName.toLowerCase()}}-db
    restart: ${t.restartPolicy}
    environment:
      POSTGRES_DB: \${DB_NAME:-${t.dbName}}
      POSTGRES_USER: \${DB_USER:-${t.dbUser}}
      POSTGRES_PASSWORD: \${DB_PASSWORD:-${t.dbPassword}}
      PGDATA: /var/lib/postgresql/data/pgdata
    volumes:
      - db_data:/var/lib/postgresql/data
      - ./docker/initdb:/docker-entrypoint-initdb.d:ro
    ports:
      - "\${DB_PORT:-${t.dbPort}}:${t.dbPort}"
    networks:
      - app-network
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${DB_USER:-${t.dbUser}} -d \${DB_NAME:-${t.dbName}}"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 10s

`:t.dbEngine==="mysql"?r+=`  db:
    image: mysql:${t.dbVersion||"8.4"}
    container_name: \${COMPOSE_PROJECT_NAME:-${t.projectName.toLowerCase()}}-db
    restart: ${t.restartPolicy}
    command: --default-authentication-plugin=caching_sha2_password --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci
    environment:
      MYSQL_DATABASE: \${DB_NAME:-${t.dbName}}
      MYSQL_USER: \${DB_USER:-${t.dbUser}}
      MYSQL_PASSWORD: \${DB_PASSWORD:-${t.dbPassword}}
      MYSQL_ROOT_PASSWORD: \${DB_PASSWORD:-${t.dbPassword}}
    volumes:
      - db_data:/var/lib/mysql
      - ./docker/initdb:/docker-entrypoint-initdb.d:ro
    ports:
      - "\${DB_PORT:-${t.dbPort}}:${t.dbPort}"
    networks:
      - app-network
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost"]
      interval: 10s
      timeout: 5s
      retries: 5

`:t.dbEngine==="mssql"&&(r+=`  db:
    image: mcr.microsoft.com/mssql/server:2022-latest
    container_name: \${COMPOSE_PROJECT_NAME:-${t.projectName.toLowerCase()}}-db
    restart: ${t.restartPolicy}
    environment:
      ACCEPT_EULA: "Y"
      SA_PASSWORD: "\${DB_PASSWORD:-${t.dbPassword}}"
      MSSQL_PID: "Developer"
    volumes:
      - db_data:/var/opt/mssql
    ports:
      - "\${DB_PORT:-${t.dbPort}}:1433"
    networks:
      - app-network

`),r+=`  backend:
    build:
      context: .
      dockerfile: docker/Dockerfile.backend
    container_name: \${COMPOSE_PROJECT_NAME:-${t.projectName.toLowerCase()}}-api
    restart: ${t.restartPolicy}
    environment:
      NODE_ENV: production
      PORT: "${t.backendPort}"
      DATABASE_URL: \${DATABASE_URL}
      DB_HOST: db
      DB_PORT: "${t.dbPort}"
      DB_NAME: \${DB_NAME:-${t.dbName}}
      DB_USER: \${DB_USER:-${t.dbUser}}
      DB_PASSWORD: \${DB_PASSWORD:-${t.dbPassword}}
      ${t.includeRedis?"REDIS_URL: redis://redis:6379":""}
    ports:
      - "${t.backendPort}:${t.backendPort}"
    depends_on:
      db:
        condition: service_healthy
    networks:
      - app-network

`,t.includeFrontend&&(r+=`  frontend:
    build:
      context: .
      dockerfile: docker/Dockerfile.frontend
    container_name: \${COMPOSE_PROJECT_NAME:-${t.projectName.toLowerCase()}}-web
    restart: ${t.restartPolicy}
    depends_on:
      - backend
    ports:
      - "${t.frontendPort}:80"
    networks:
      - app-network

`),t.reverseProxy==="nginx"&&(r+=`  gateway:
    image: nginx:1.27-alpine
    container_name: \${COMPOSE_PROJECT_NAME:-${t.projectName.toLowerCase()}}-gateway
    restart: ${t.restartPolicy}
    volumes:
      - ./docker/nginx.conf:/etc/nginx/nginx.conf:ro
    ports:
      - "${t.httpPort}:80"
      ${t.enableSsl?`- "${t.httpsPort}:443"`:""}
    depends_on:
      - backend
      ${t.includeFrontend?"- frontend":""}
    networks:
      - app-network

`),t.includeRedis&&(r+=`  redis:
    image: redis:7-alpine
    container_name: \${COMPOSE_PROJECT_NAME:-${t.projectName.toLowerCase()}}-redis
    restart: ${t.restartPolicy}
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
    ports:
      - "${t.redisPort}:6379"
    networks:
      - app-network

`),t.includeDbAdmin&&(t.dbEngine==="postgres"?r+=`  pgadmin:
    image: dpage/pgadmin4:latest
    container_name: \${COMPOSE_PROJECT_NAME:-${t.projectName.toLowerCase()}}-pgadmin
    restart: ${t.restartPolicy}
    environment:
      PGADMIN_DEFAULT_EMAIL: admin@dbstudiopro.local
      PGADMIN_DEFAULT_PASSWORD: \${DB_PASSWORD:-${t.dbPassword}}
    ports:
      - "${t.dbAdminPort}:80"
    depends_on:
      - db
    networks:
      - app-network

`:r+=`  adminer:
    image: adminer:latest
    container_name: \${COMPOSE_PROJECT_NAME:-${t.projectName.toLowerCase()}}-adminer
    restart: ${t.restartPolicy}
    ports:
      - "${t.dbAdminPort}:8080"
    depends_on:
      - db
    networks:
      - app-network

`),a.push({name:"docker-compose.yml",path:"docker-compose.yml",language:"yaml",content:r,description:"Schlüsselfertiger Multi-Container Docker Compose Stack",category:"compose"});const c=t.dbEngine==="postgres"?`postgresql://${t.dbUser}:${t.dbPassword}@db:${t.dbPort}/${t.dbName}?sslmode=disable`:`mysql://${t.dbUser}:${t.dbPassword}@db:${t.dbPort}/${t.dbName}`,m=`# Environment Configuration for ${t.projectName}
COMPOSE_PROJECT_NAME=${t.projectName.toLowerCase()}
NODE_ENV=production

# Database Credentials
DB_HOST=db
DB_PORT=${t.dbPort}
DB_NAME=${t.dbName}
DB_USER=${t.dbUser}
DB_PASSWORD=${t.dbPassword}
DATABASE_URL=${c}

# Service Ports
PORT=${t.backendPort}
FRONTEND_PORT=${t.frontendPort}
HTTP_PORT=${t.httpPort}

# Security & Secrets
JWT_SECRET=super_secret_enterprise_key_${Math.random().toString(36).substring(2,15)}
CORS_ORIGIN=*
`;return a.push({name:".env",path:".env",language:"text",content:m,description:"Vorkonfigurierte Umgebungsvariablen für Container & Services",category:"config"}),a.push({name:".env.example",path:".env.example",language:"text",content:m.replace(t.dbPassword,"your_secure_password_here"),description:"Muster-Umgebungsvariablen für CI/CD und Version Control",category:"config"}),a}}class j{static generateBackendDockerfile(t){let a="";switch(t.backendLanguage){case"nodejs":a=`# ==========================================
# Production Dockerfile for Node.js / Express / Fastify
# Multi-stage build for optimal image size & security
# ==========================================

# 1. Build Stage
FROM node:20-alpine AS builder
WORKDIR /app
RUN apk add --no-cache libc6-compat
COPY package*.json tsconfig.json ./
RUN npm ci
COPY . .
RUN npm run build || true

# 2. Production Runner Stage
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=${t.backendPort}

# Create non-root user
RUN addgroup --system --gid 1001 nodejs &&     adduser --system --uid 1001 appuser

COPY --from=builder /app/package*.json ./
RUN npm ci --only=production && npm cache clean --force

COPY --from=builder --chown=appuser:nodejs /app/dist ./dist
COPY --from=builder --chown=appuser:nodejs /app/src ./src

USER appuser
EXPOSE ${t.backendPort}

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \\
  CMD wget --no-verbose --tries=1 --spider http://localhost:${t.backendPort}/health || exit 1

CMD ["node", "dist/server.js"]
`;break;case"dotnet":a=`# ==========================================
# Production Dockerfile for .NET 8 / 9 Web API
# Microsoft High Performance Container
# ==========================================

FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src
COPY ["*.csproj", "./"]
RUN dotnet restore
COPY . .
RUN dotnet build -c Release -o /app/build
RUN dotnet publish -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS final
WORKDIR /app
ENV ASPNETCORE_URLS=http://+:${t.backendPort}
ENV ASPNETCORE_ENVIRONMENT=Production

COPY --from=build /app/publish .
EXPOSE ${t.backendPort}

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \\
  CMD wget --no-verbose --tries=1 --spider http://localhost:${t.backendPort}/health || exit 1

ENTRYPOINT ["dotnet", "${t.projectName}.dll"]
`;break;case"python":a=`# ==========================================
# Production Dockerfile for Python FastAPI / Uvicorn
# ==========================================

FROM python:3.12-slim AS runner
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV PORT=${t.backendPort}

RUN apt-get update && apt-get install -y --no-install-recommends curl libpq-dev gcc && \\
    rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Run as non-privileged user
RUN useradd -m appuser && chown -R appuser /app
USER appuser

EXPOSE ${t.backendPort}

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \\
  CMD curl -f http://localhost:${t.backendPort}/health || exit 1

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "${t.backendPort}", "--workers", "4"]
`;break;case"go":a=`# ==========================================
# Production Dockerfile for Go Fiber / Gin
# Scratch / Alpine Scratch Minimal Binary
# ==========================================

FROM golang:1.22-alpine AS builder
WORKDIR /app
RUN apk add --no-cache git ca-certificates
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -ldflags="-w -s" -o /bin/server .

FROM alpine:3.19 AS runner
WORKDIR /app
RUN apk --no-cache add ca-certificates tzdata
COPY --from=builder /bin/server /app/server

ENV PORT=${t.backendPort}
EXPOSE ${t.backendPort}

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \\
  CMD wget --no-verbose --tries=1 --spider http://localhost:${t.backendPort}/health || exit 1

CMD ["/app/server"]
`;break;case"php":a=`# ==========================================
# Production Dockerfile for PHP 8.3 Apache / FPM
# ==========================================

FROM php:8.3-apache
WORKDIR /var/www/html

RUN apt-get update && apt-get install -y libpq-dev libzip-dev unzip && \\
    docker-php-ext-install pdo pdo_pgsql pdo_mysql zip opcache && \\
    a2enmod rewrite headers

COPY --from=composer:latest /usr/bin/composer /usr/bin/composer
COPY . /var/www/html/

RUN chown -R www-data:www-data /var/www/html
EXPOSE 80
CMD ["apache2-foreground"]
`;break;case"rust":a=`# ==========================================
# Production Dockerfile for Rust Axum / Actix
# ==========================================

FROM rust:1.77-slim AS builder
WORKDIR /usr/src/app
COPY Cargo.toml Cargo.lock ./
COPY src ./src
RUN cargo build --release

FROM debian:bookworm-slim AS runner
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
COPY --from=builder /usr/src/app/target/release/server /app/server

ENV PORT=${t.backendPort}
EXPOSE ${t.backendPort}

CMD ["/app/server"]
`;break}return{name:"Dockerfile.backend",path:"docker/Dockerfile.backend",language:"dockerfile",content:a,description:`Optimiertes Multi-Stage Dockerfile für ${t.backendLanguage.toUpperCase()} Backend`,category:"dockerfile"}}static generateFrontendDockerfile(t){return{name:"Dockerfile.frontend",path:"docker/Dockerfile.frontend",language:"dockerfile",content:`# ==========================================
# Production Dockerfile for React / Vite Frontend
# High-Performance Alpine Nginx Webserver
# ==========================================

# 1. Build Stage
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# 2. Production Stage with Alpine Nginx
FROM nginx:1.27-alpine AS production
COPY --from=build /app/dist /usr/share/nginx/html
COPY docker/nginx-frontend.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
STOPSIGNAL SIGQUIT
CMD ["nginx", "-g", "daemon off;"]
`,description:"Nginx-basiertes Dockerfile für das kompilierte Frontend",category:"dockerfile"}}}class Y{static generateNginxConf(t){const a=[],r=`# ==========================================
# Production Nginx Gateway & Reverse Proxy Configuration
# Enterprise Security & High-Performance Routing
# ==========================================

user nginx;
worker_processes auto;
error_log /var/log/nginx/error.log warn;
pid /var/run/nginx.pid;

events {
    worker_connections 2048;
    multi_accept on;
    use epoll;
}

http {
    include /etc/nginx/mime.types;
    default_type application/octet-stream;

    log_format main '$remote_addr - $remote_user [$time_local] "$request" '
                    '$status $body_bytes_sent "$http_referer" '
                    '"$http_user_agent" "$http_x_forwarded_for" '
                    'rt=$request_time uct="$upstream_connect_time" uht="$upstream_header_time" urt="$upstream_response_time"';

    access_log /var/log/nginx/access.log main;

    sendfile on;
    tcp_nopush on;
    tcp_nodelay on;
    keepalive_timeout 65;
    types_hash_max_size 2048;
    server_tokens off;

    # Gzip Compression
    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_types text/plain text/css text/xml text/javascript application/json application/javascript application/xml+rss application/atom+xml image/svg+xml;

    # Upstream Backends
    upstream backend_api {
        server backend:${t.backendPort};
        keepalive 32;
    }

    ${t.includeFrontend?`upstream frontend_app {
        server frontend:80;
        keepalive 16;
    }`:""}

    # Security Headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    server {
        listen 80;
        server_name ${t.domainName||"localhost"};

        # Client Body Limits
        client_max_body_size 50M;

        # Healthcheck endpoint
        location /nginx-health {
            access_log off;
            return 200 "healthy\\n";
        }

        # API Routes Proxy
        location /api/ {
            proxy_pass http://backend_api;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection 'upgrade';
            proxy_set_header Host $host;
            proxy_cache_bypass $http_upgrade;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_connect_timeout 60s;
            proxy_send_timeout 60s;
            proxy_read_timeout 60s;
        }

        # Swagger / OpenAPI Docs
        location /swagger/ {
            proxy_pass http://backend_api/swagger/;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
        }

        ${t.includeFrontend?`
        # Frontend Single Page App Routing
        location / {
            proxy_pass http://frontend_app;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }
        `:`
        location / {
            proxy_pass http://backend_api;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
        }
        `}
    }
}
`;return a.push({name:"nginx.conf",path:"docker/nginx.conf",language:"text",content:r,description:"Zentrale Nginx Reverse Proxy & Load Balancer Konfiguration",category:"config"}),a.push({name:"nginx-frontend.conf",path:"docker/nginx-frontend.conf",language:"text",content:`server {
    listen 80;
    server_name localhost;
    root /usr/share/nginx/html;
    index index.html;

    # Gzip
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Static assets caching
    location ~* \\.(?:ico|css|js|gif|jpe?g|png|woff2?|eot|ttf|svg|wasm)$ {
        expires 6M;
        access_log off;
        add_header Cache-Control "public, max-age=15552000, immutable";
    }
}
`,description:"Interne SPA-Routing Konfiguration für den Frontend-Container",category:"config"}),a}}class q{static generateDatabaseInitScript(t,a,r){const c=t.dbEngine==="postgres",m=t.dbEngine==="mysql";t.dbEngine;let l=`-- ==========================================================
-- Auto-Generated Database Bootstrap & Seed Script
-- Project: ${t.projectName}
-- Engine: ${t.dbEngine.toUpperCase()}
-- Generated: ${new Date().toISOString()}
-- ==========================================================

`;c&&(l+=`-- Enable UUID and Trigram Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

`);for(const d of a){const u=d.name.replace(/[^a-zA-Z0-9_]/g,"_");l+=`-- Table: ${d.name}
`,l+=`CREATE TABLE IF NOT EXISTS "${u}" (
`;const s=[],x=[];for(const i of d.fields){const b=i.name.replace(/[^a-zA-Z0-9_]/g,"_");let n="VARCHAR(255)";if(c)switch(i.type){case"INTEGER":n="INTEGER";break;case"DECIMAL":n="NUMERIC(15,2)";break;case"BOOLEAN":n="BOOLEAN";break;case"DATE":n="DATE";break;case"DATETIME":n="TIMESTAMPTZ";break;case"JSON":n="JSONB";break;default:n="TEXT";break}else if(m)switch(i.type){case"INTEGER":n="INT";break;case"DECIMAL":n="DECIMAL(15,2)";break;case"BOOLEAN":n="TINYINT(1)";break;case"DATE":n="DATE";break;case"DATETIME":n="DATETIME";break;case"JSON":n="JSON";break;default:n="VARCHAR(255)";break}else switch(i.type){case"INTEGER":n="INT";break;case"DECIMAL":n="DECIMAL(18,2)";break;case"BOOLEAN":n="BIT";break;case"DATE":n="DATE";break;case"DATETIME":n="DATETIME2";break;default:n="NVARCHAR(MAX)";break}let p=`  "${b}" ${n}`;i.isPrimaryKey&&x.push(`"${b}"`),i.isNullable===!1&&(p+=" NOT NULL"),i.defaultValue!==void 0&&i.defaultValue!==""&&(p+=` DEFAULT '${i.defaultValue}'`),s.push(p)}x.length>0&&s.push(`  PRIMARY KEY (${x.join(", ")})`),l+=s.join(`,
`),l+=`
);

`;for(const i of d.fields)if(i.isIndexed||i.isUnique){const b=i.name.replace(/[^a-zA-Z0-9_]/g,"_");l+=`CREATE INDEX IF NOT EXISTS "idx_${u}_${b}" ON "${u}" ("${b}");
`}l+=`
`}if(r&&r.length>0&&(l+=`-- Foreign Key Constraints
`,r.forEach((d,u)=>{const s=a.find(n=>n.id===d.fromTableId),x=a.find(n=>n.id===d.toTableId),i=s==null?void 0:s.fields.find(n=>n.id===d.fromFieldId),b=x==null?void 0:x.fields.find(n=>n.id===d.toFieldId);if(s&&x&&i&&b){const n=s.name.replace(/[^a-zA-Z0-9_]/g,"_"),p=x.name.replace(/[^a-zA-Z0-9_]/g,"_"),h=i.name.replace(/[^a-zA-Z0-9_]/g,"_"),k=b.name.replace(/[^a-zA-Z0-9_]/g,"_");l+=`ALTER TABLE "${n}" ADD CONSTRAINT "fk_${n}_${h}_${u}" FOREIGN KEY ("${h}") REFERENCES "${p}" ("${k}") ON DELETE SET NULL;
`}}),l+=`
`),t.enableSeedData){l+=`-- Initial Seed Data
`;for(const d of a)if(d.data&&d.data.length>0){const u=d.name.replace(/[^a-zA-Z0-9_]/g,"_"),s=d.data.slice(0,10);for(const x of s){const i=[],b=[];for(const n of d.fields){const p=n.name.replace(/[^a-zA-Z0-9_]/g,"_"),h=x[n.name]??x[n.id];h!=null&&(i.push(`"${p}"`),typeof h=="number"?b.push(`${h}`):typeof h=="boolean"?b.push(h?"TRUE":"FALSE"):b.push(`'${String(h).replace(/'/g,"''")}'`))}i.length>0&&(l+=`INSERT INTO "${u}" (${i.join(", ")}) VALUES (${b.join(", ")}) ON CONFLICT DO NOTHING;
`)}l+=`
`}}return{name:"init.sql",path:"docker/initdb/01_init.sql",language:"sql",content:l,description:`Automatisches Datenbank-Bootstrap-Skript mit DDL & Beispieldaten für ${t.dbEngine.toUpperCase()}`,category:"database"}}}class V{static generateAutomationScripts(t){const a=[],r=`#!/usr/bin/env bash
# ==========================================================
# 1-Click Deployment Script for ${t.projectName}
# Linux / macOS Automated Runner
# ==========================================================

set -e

echo "🚀 Starting 1-Click Deployment for ${t.projectName}..."

# Check Docker installation
if ! command -v docker &> /dev/null; then
    echo "❌ Error: Docker is not installed or not in PATH."
    exit 1
fi

if ! docker compose version &> /dev/null; then
    echo "❌ Error: Docker Compose is not installed."
    exit 1
fi

echo "📦 1. Pre-Flight Check & Environment Setup..."
if [ ! -f .env ]; then
    echo "⚠️  .env file not found, creating from .env.example..."
    cp .env.example .env
fi

echo "🔨 2. Building Container Images..."
docker compose build --parallel

echo "⚡ 3. Starting Multi-Container Services..."
docker compose up -d --remove-orphans

echo "⏳ 4. Waiting for Database Healthcheck..."
until [ "$(docker inspect -f {{.State.Health.Status}} \${COMPOSE_PROJECT_NAME:-${t.projectName.toLowerCase()}}-db 2>/dev/null)" = "healthy" ]; do
    echo "   ... waiting for database to be ready (5s)"
    sleep 5
done

echo "✅ 5. Services successfully deployed & running!"
echo "--------------------------------------------------------"
echo "🌐 Gateway URL:     http://localhost:${t.httpPort}"
echo "🔌 Backend API:     http://localhost:${t.backendPort}"
echo "📚 OpenAPI Docs:    http://localhost:${t.backendPort}/swagger"
${t.includeDbAdmin?`echo "🗄️  Database Admin:  http://localhost:${t.dbAdminPort}"
`:""}
echo "--------------------------------------------------------"
echo "📊 Run 'docker compose logs -f' to follow logs in realtime."
`;a.push({name:"deploy.sh",path:"deploy.sh",language:"shell",content:r,description:"Automatisiertes 1-Klick Start- & Deploy-Skript für Linux & macOS",category:"script"});const c=`# ==========================================================
# 1-Click Deployment Script for ${t.projectName}
# Windows PowerShell Automated Runner
# ==========================================================

$ErrorActionPreference = "Stop"

Write-Host "🚀 Starting 1-Click Deployment for ${t.projectName}..." -ForegroundColor Cyan

# Check Docker
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host "❌ Error: Docker is not installed." -ForegroundColor Red
    Exit 1
}

# Check .env
if (-not (Test-Path .env)) {
    Write-Host "⚠️  Copying .env.example to .env..." -ForegroundColor Yellow
    Copy-Item .env.example .env
}

Write-Host "🔨 Building Container Images..." -ForegroundColor Cyan
docker compose build

Write-Host "⚡ Starting Containers in Background..." -ForegroundColor Cyan
docker compose up -d

Write-Host "✅ Application deployed successfully!" -ForegroundColor Green
Write-Host "🌐 Gateway:  http://localhost:${t.httpPort}" -ForegroundColor Green
Write-Host "🔌 API:      http://localhost:${t.backendPort}" -ForegroundColor Green
`;a.push({name:"deploy.ps1",path:"deploy.ps1",language:"powershell",content:c,description:"1-Klick Deployment Skript für Windows PowerShell",category:"script"});const m=`# ==========================================================
# Developer Makefile for ${t.projectName}
# ==========================================================

.PHONY: help up down restart logs build ps clean migrate backup

help:
	@echo "Available commands:"
	@echo "  make up       - Start all containers in background"
	@echo "  make down     - Stop all containers"
	@echo "  make restart  - Restart all containers"
	@echo "  make logs     - View live container logs"
	@echo "  make build    - Rebuild all container images"
	@echo "  make ps       - Check status of all services"
	@echo "  make clean    - Remove all containers & volumes"

up:
	docker compose up -d

down:
	docker compose down

restart:
	docker compose restart

logs:
	docker compose logs -f

build:
	docker compose build --no-cache

ps:
	docker compose ps

clean:
	docker compose down -v --remove-orphans
`;if(a.push({name:"Makefile",path:"Makefile",language:"makefile",content:m,description:"Entwickler-Makefile mit Shortcuts für Container-Management",category:"script"}),t.cloudTarget==="cloud_run"){const l=`# Google Cloud Run Service Deployment Specification
apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: ${t.projectName.toLowerCase()}
  annotations:
    run.googleapis.com/launch-stage: BETA
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/maxScale: '10'
        run.googleapis.com/cpu-throttling: 'true'
    spec:
      containers:
        - image: gcr.io/YOUR_PROJECT_ID/${t.projectName.toLowerCase()}:latest
          ports:
            - containerPort: ${t.backendPort}
          resources:
            limits:
              cpu: 2000m
              memory: 2048Mi
          env:
            - name: NODE_ENV
              value: production
`;a.push({name:"cloudrun-service.yaml",path:"cloud/cloudrun-service.yaml",language:"yaml",content:l,description:"Google Cloud Run Knative Serverless Manifest",category:"cloud"})}return a}}class K{static async downloadDeploymentZip(t,a){const r=new G;for(const u of a)r.file(u.path,u.content);const c=`# 🚀 ${t} - 1-Click Docker Compose Deployment

Dieses Paket enthält schlüsselfertige Container-Konfigurationen und Skripte zur Bereitstellung des Projekts.

## 📦 Schnellanleitung:

### Option A: 1-Klick Ausführung (Linux / macOS)
\`\`\`bash
chmod +x deploy.sh
./deploy.sh
\`\`\`

### Option B: 1-Klick Ausführung (Windows PowerShell)
\`\`\`powershell
.\\deploy.ps1
\`\`\`

### Option C: Standard Docker Compose
\`\`\`bash
docker compose up -d --build
\`\`\`

## 🌐 Enthaltene Services:
- **Nginx Reverse Proxy:** Port 80
- **Backend API:** Port 5000 /api/
- **PostgreSQL / MySQL:** Port 5432 / 3306 mit automatischem DB-Seed
- **pgAdmin / Adminer:** Port 8080 (optional)

Generiert mit **DB Studio Pro** 1-Click Cloud & Container Engine.
`;r.file("README.md",c);const m=await r.generateAsync({type:"blob"}),l=URL.createObjectURL(m),d=document.createElement("a");d.href=l,d.download=`${t.toLowerCase()}-docker-deployment.zip`,document.body.appendChild(d),d.click(),document.body.removeChild(d),URL.revokeObjectURL(l)}}const X=({config:o})=>e.jsxs("div",{className:"bg-slate-900 border border-slate-800 rounded-xl p-5 text-white shadow-inner",children:[e.jsxs("div",{className:"flex items-center justify-between mb-4 pb-3 border-b border-slate-800",children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx(f,{className:"text-cyan-400",size:18}),e.jsx("span",{className:"font-semibold text-sm text-slate-200",children:"Container Topology & Network Architecture"})]}),e.jsx("span",{className:"text-xs px-2.5 py-1 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-800 font-mono",children:"Network: bridge (app-network)"})]}),e.jsxs("div",{className:"grid grid-cols-1 md:grid-cols-4 gap-4 relative",children:[e.jsxs("div",{className:"flex flex-col items-center justify-center p-4 bg-slate-800/80 border border-slate-700 rounded-lg text-center",children:[e.jsx("div",{className:"w-12 h-12 rounded-xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center text-blue-400 mb-2 shadow-sm",children:e.jsx($,{size:24})}),e.jsx("span",{className:"font-medium text-xs text-slate-300",children:"Client / Browser"}),e.jsxs("span",{className:"text-[11px] text-slate-400 mt-1 font-mono",children:["Port :",o.httpPort]}),e.jsx("div",{className:"mt-2 text-[10px] bg-slate-900/60 px-2 py-0.5 rounded text-slate-400",children:"HTTP / HTTPS / WS"})]}),e.jsxs("div",{className:"flex flex-col items-center justify-center p-4 bg-slate-800/80 border border-cyan-500/40 rounded-lg text-center relative shadow-sm",children:[e.jsx("div",{className:"w-12 h-12 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400 mb-2",children:e.jsx(R,{size:24})}),e.jsxs("span",{className:"font-medium text-xs text-cyan-200",children:[o.reverseProxy.toUpperCase()," Gateway"]}),e.jsx("span",{className:"text-[11px] text-slate-400 mt-1 font-mono",children:o.domainName||"localhost"}),e.jsx("div",{className:"mt-2 text-[10px] bg-cyan-950/60 border border-cyan-800/60 px-2 py-0.5 rounded text-cyan-300",children:"SSL & Gzip & SPA Route"})]}),e.jsxs("div",{className:"flex flex-col items-center justify-center p-4 bg-slate-800/80 border border-indigo-500/40 rounded-lg text-center shadow-sm",children:[e.jsx("div",{className:"w-12 h-12 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 mb-2",children:e.jsx(C,{size:24})}),e.jsxs("span",{className:"font-medium text-xs text-indigo-200",children:[o.backendLanguage.toUpperCase()," API"]}),e.jsxs("span",{className:"text-[11px] text-slate-400 mt-1 font-mono",children:["Port :",o.backendPort]}),e.jsx("div",{className:"mt-2 text-[10px] bg-indigo-950/60 border border-indigo-800/60 px-2 py-0.5 rounded text-indigo-300",children:"REST & OpenAPI v3.1"})]}),e.jsxs("div",{className:"flex flex-col items-center justify-center p-4 bg-slate-800/80 border border-emerald-500/40 rounded-lg text-center shadow-sm",children:[e.jsx("div",{className:"w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 mb-2",children:e.jsx(v,{size:24})}),e.jsxs("span",{className:"font-medium text-xs text-emerald-200",children:[o.dbEngine.toUpperCase()," DB"]}),e.jsxs("span",{className:"text-[11px] text-slate-400 mt-1 font-mono",children:["Port :",o.dbPort]}),e.jsx("div",{className:"mt-2 text-[10px] bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 rounded text-emerald-300",children:"Volume: db_data (init.sql)"})]})]}),e.jsxs("div",{className:"mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-2",children:[e.jsxs("div",{className:"flex items-center gap-4",children:[e.jsxs("span",{className:"flex items-center gap-1.5",children:[e.jsx("span",{className:`w-2 h-2 rounded-full ${o.includeFrontend?"bg-emerald-400":"bg-slate-600"}`}),"Frontend (",o.frontendFramework.toUpperCase(),")"]}),e.jsxs("span",{className:"flex items-center gap-1.5",children:[e.jsx("span",{className:`w-2 h-2 rounded-full ${o.includeRedis?"bg-amber-400":"bg-slate-600"}`}),"Redis Cache"]}),e.jsxs("span",{className:"flex items-center gap-1.5",children:[e.jsx("span",{className:`w-2 h-2 rounded-full ${o.includeDbAdmin?"bg-purple-400":"bg-slate-600"}`}),o.dbEngine==="postgres"?"pgAdmin 4":"Adminer"]})]}),e.jsxs("div",{className:"flex items-center gap-1 text-slate-500 font-mono text-[11px]",children:[e.jsx(A,{size:12,className:"text-emerald-400"})," Auto Healthchecks: Active"]})]})]}),_=({config:o,onChange:t})=>{const a=r=>{t({...o,...r})};return e.jsxs("div",{className:"space-y-6",children:[e.jsxs("div",{className:"grid grid-cols-1 md:grid-cols-2 gap-4",children:[e.jsxs("div",{className:"p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700",children:[e.jsxs("label",{className:"flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2",children:[e.jsx(C,{size:14,className:"text-indigo-600"}),"Backend Technologie & Sprache"]}),e.jsxs("select",{value:o.backendLanguage,onChange:r=>a({backendLanguage:r.target.value}),className:"w-full text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg p-2.5 font-medium text-slate-800 dark:text-slate-100",children:[e.jsx("option",{value:"nodejs",children:"Node.js (Express / TypeScript / Fastify)"}),e.jsx("option",{value:"dotnet",children:".NET 8/9 (ASP.NET Core Web API)"}),e.jsx("option",{value:"python",children:"Python (FastAPI / Uvicorn)"}),e.jsx("option",{value:"go",children:"Go (Fiber / Gin High Performance)"}),e.jsx("option",{value:"php",children:"PHP 8.3 (Apache / PDO)"}),e.jsx("option",{value:"rust",children:"Rust (Axum / Actix)"})]}),e.jsxs("div",{className:"mt-2 flex items-center justify-between text-xs text-slate-500",children:[e.jsx("span",{children:"Container Port:"}),e.jsx("input",{type:"number",value:o.backendPort,onChange:r=>a({backendPort:parseInt(r.target.value)||5e3}),className:"w-20 px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded font-mono text-center"})]})]}),e.jsxs("div",{className:"p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700",children:[e.jsxs("label",{className:"flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2",children:[e.jsx(v,{size:14,className:"text-emerald-600"}),"Datenbank Container Engine"]}),e.jsxs("select",{value:o.dbEngine,onChange:r=>{const c=r.target.value;a({dbEngine:c,dbPort:c==="postgres"?5432:c==="mysql"?3306:c==="mssql"?1433:5432})},className:"w-full text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg p-2.5 font-medium text-slate-800 dark:text-slate-100",children:[e.jsx("option",{value:"postgres",children:"PostgreSQL 16/17 (Empfohlen für Enterprise)"}),e.jsx("option",{value:"mysql",children:"MySQL 8.4 LTS / MariaDB 11"}),e.jsx("option",{value:"mssql",children:"Microsoft SQL Server 2022 (Linux)"})]}),e.jsxs("div",{className:"mt-2 grid grid-cols-2 gap-2 text-xs text-slate-500",children:[e.jsxs("div",{children:[e.jsx("span",{children:"DB Name:"}),e.jsx("input",{type:"text",value:o.dbName,onChange:r=>a({dbName:r.target.value}),className:"w-full px-2 py-1 mt-0.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded font-mono"})]}),e.jsxs("div",{children:[e.jsx("span",{children:"DB User:"}),e.jsx("input",{type:"text",value:o.dbUser,onChange:r=>a({dbUser:r.target.value}),className:"w-full px-2 py-1 mt-0.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded font-mono"})]})]})]})]}),e.jsxs("div",{className:"p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700",children:[e.jsxs("h4",{className:"text-xs font-semibold text-slate-700 dark:text-slate-200 mb-3 flex items-center gap-2",children:[e.jsx(S,{size:14,className:"text-cyan-600"}),"Reverse Proxy & Ingress Routing"]}),e.jsxs("div",{className:"grid grid-cols-1 md:grid-cols-3 gap-4",children:[e.jsxs("div",{children:[e.jsx("label",{className:"block text-xs text-slate-500 mb-1",children:"Gateway Engine:"}),e.jsxs("select",{value:o.reverseProxy,onChange:r=>a({reverseProxy:r.target.value}),className:"w-full text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg p-2 font-medium",children:[e.jsx("option",{value:"nginx",children:"Nginx (Production Ready)"}),e.jsx("option",{value:"traefik",children:"Traefik v3 (Cloud Native)"}),e.jsx("option",{value:"none",children:"Kein Proxy (Direkte Port-Bindung)"})]})]}),e.jsxs("div",{children:[e.jsx("label",{className:"block text-xs text-slate-500 mb-1",children:"HTTP Ingress Port:"}),e.jsx("input",{type:"number",value:o.httpPort,onChange:r=>a({httpPort:parseInt(r.target.value)||80}),className:"w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg font-mono text-sm"})]}),e.jsxs("div",{children:[e.jsx("label",{className:"block text-xs text-slate-500 mb-1",children:"Domain / Hostname:"}),e.jsx("input",{type:"text",value:o.domainName,placeholder:"localhost oder app.example.com",onChange:r=>a({domainName:r.target.value}),className:"w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg font-mono text-sm"})]})]})]}),e.jsxs("div",{className:"grid grid-cols-1 md:grid-cols-3 gap-4",children:[e.jsxs("label",{className:"flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-indigo-400",children:[e.jsx("input",{type:"checkbox",checked:o.includeFrontend,onChange:r=>a({includeFrontend:r.target.checked}),className:"w-4 h-4 text-indigo-600 rounded"}),e.jsxs("div",{children:[e.jsx("span",{className:"text-xs font-semibold text-slate-800 dark:text-slate-200 block",children:"Frontend Container"}),e.jsx("span",{className:"text-[11px] text-slate-500",children:"React/Vite Production Nginx"})]})]}),e.jsxs("label",{className:"flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-purple-400",children:[e.jsx("input",{type:"checkbox",checked:o.includeDbAdmin,onChange:r=>a({includeDbAdmin:r.target.checked}),className:"w-4 h-4 text-purple-600 rounded"}),e.jsxs("div",{children:[e.jsx("span",{className:"text-xs font-semibold text-slate-800 dark:text-slate-200 block",children:"DB Web Admin"}),e.jsx("span",{className:"text-[11px] text-slate-500",children:o.dbEngine==="postgres"?"pgAdmin 4 (:8080)":"Adminer (:8080)"})]})]}),e.jsxs("label",{className:"flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-amber-400",children:[e.jsx("input",{type:"checkbox",checked:o.includeRedis,onChange:r=>a({includeRedis:r.target.checked}),className:"w-4 h-4 text-amber-600 rounded"}),e.jsxs("div",{children:[e.jsx("span",{className:"text-xs font-semibold text-slate-800 dark:text-slate-200 block",children:"Redis 7 Cache"}),e.jsx("span",{className:"text-[11px] text-slate-500",children:"In-Memory Cache & Queues"})]})]})]}),e.jsxs("div",{className:"grid grid-cols-1 md:grid-cols-2 gap-4",children:[e.jsxs("label",{className:"flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer",children:[e.jsx("input",{type:"checkbox",checked:o.enableSeedData,onChange:r=>a({enableSeedData:r.target.checked}),className:"w-4 h-4 text-emerald-600 rounded"}),e.jsxs("div",{children:[e.jsx("span",{className:"text-xs font-semibold text-slate-800 dark:text-slate-200 block",children:"Auto-Seed & DDL Bootstrap"}),e.jsx("span",{className:"text-[11px] text-slate-500",children:"Erstellt Tabellen und Beispieldaten in 01_init.sql"})]})]}),e.jsxs("label",{className:"flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer",children:[e.jsx("input",{type:"checkbox",checked:o.enableHealthchecks,onChange:r=>a({enableHealthchecks:r.target.checked}),className:"w-4 h-4 text-cyan-600 rounded"}),e.jsxs("div",{children:[e.jsx("span",{className:"text-xs font-semibold text-slate-800 dark:text-slate-200 block",children:"Healthchecks & Auto-Recovery"}),e.jsx("span",{className:"text-[11px] text-slate-500",children:"Restart policy: unless-stopped + pg_isready"})]})]})]})]})},Z=({files:o,onDownloadZip:t})=>{const[a,r]=g.useState(0),[c,m]=g.useState(!1),l=o[a]||o[0],d=()=>{l&&(navigator.clipboard.writeText(l.content),m(!0),setTimeout(()=>m(!1),2e3))},u=s=>{switch(s){case"compose":return e.jsx(E,{size:14,className:"text-cyan-400"});case"dockerfile":return e.jsx(M,{size:14,className:"text-indigo-400"});case"database":return e.jsx(v,{size:14,className:"text-emerald-400"});case"config":return e.jsx(S,{size:14,className:"text-amber-400"});default:return e.jsx(I,{size:14,className:"text-slate-400"})}};return e.jsxs("div",{className:"grid grid-cols-1 md:grid-cols-3 gap-4 h-[440px] bg-slate-950 border border-slate-800 rounded-xl overflow-hidden shadow-inner",children:[e.jsxs("div",{className:"border-r border-slate-800 p-3 flex flex-col justify-between bg-slate-900/60 overflow-y-auto",children:[e.jsxs("div",{children:[e.jsxs("div",{className:"text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-2",children:["Generierte Manifeste (",o.length,")"]}),e.jsx("div",{className:"space-y-1",children:o.map((s,x)=>e.jsxs("button",{onClick:()=>r(x),className:`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-xs transition-colors ${a===x?"bg-indigo-600/30 text-indigo-200 border border-indigo-500/40 font-medium":"text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"}`,children:[u(s.category),e.jsxs("div",{className:"truncate flex-1",children:[e.jsx("span",{className:"block truncate font-mono",children:s.name}),e.jsx("span",{className:"text-[10px] text-slate-500 truncate block",children:s.path})]})]},s.path))})]}),e.jsx("div",{className:"pt-3 border-t border-slate-800",children:e.jsxs("button",{onClick:t,className:"w-full flex items-center justify-center gap-2 py-2.5 px-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow-md transition-all",children:[e.jsx(y,{size:14}),"Alles als .ZIP herunterladen"]})})]}),e.jsx("div",{className:"md:col-span-2 flex flex-col h-full bg-slate-950",children:l&&e.jsxs(e.Fragment,{children:[e.jsxs("div",{className:"flex items-center justify-between px-4 py-2.5 bg-slate-900 border-b border-slate-800",children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx("span",{className:"font-mono text-xs text-slate-200 font-medium",children:l.path}),e.jsxs("span",{className:"text-[11px] text-slate-500 hidden sm:inline",children:["(",l.description,")"]})]}),e.jsxs("button",{onClick:d,className:"flex items-center gap-1.5 px-2.5 py-1 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 transition-colors",children:[c?e.jsx(O,{size:13,className:"text-emerald-400"}):e.jsx(T,{size:13}),c?"Kopiert!":"Kopieren"]})]}),e.jsx("div",{className:"flex-1 p-4 overflow-auto font-mono text-xs text-slate-300 leading-relaxed select-text",children:e.jsx("pre",{className:"whitespace-pre-wrap",children:l.content})})]})})]})},oe=({projectName:o,tables:t,relationships:a,onClose:r,onAddToast:c})=>{const[m,l]=g.useState("topology"),[d,u]=g.useState(!1),[s,x]=g.useState({projectName:o||"DBStudioApp",backendLanguage:"nodejs",backendVersion:"20-alpine",backendPort:5e3,frontendFramework:"react",frontendPort:3e3,includeFrontend:!0,dbEngine:"postgres",dbVersion:"16-alpine",dbPort:5432,dbName:`${(o||"dbapp").toLowerCase().replace(/[^a-z0-9_]/g,"_")}_db`,dbUser:"postgres",dbPassword:"enterprise_secret_pwd",dbVolume:"db_data",reverseProxy:"nginx",httpPort:80,httpsPort:443,domainName:"localhost",enableSsl:!1,includeRedis:!1,redisPort:6379,includeDbAdmin:!0,dbAdminPort:8080,includeTelemetry:!1,telemetryPort:9090,cloudTarget:"docker_compose",restartPolicy:"unless-stopped",enableHealthchecks:!0,enableAutoMigrate:!0,enableSeedData:!0}),i=g.useMemo(()=>{const p=W.generateComposeFiles(s),h=j.generateBackendDockerfile(s),k=s.includeFrontend?[j.generateFrontendDockerfile(s)]:[],N=s.reverseProxy==="nginx"?Y.generateNginxConf(s):[],w=q.generateDatabaseInitScript(s,t,a),D=V.generateAutomationScripts(s);return[...p,h,...k,...N,w,...D]},[s,t,a]),b=()=>{P.getState().requireConfirmation(`Docker Deployment Export (${s.projectName})`,async()=>{try{await K.downloadDeploymentZip(s.projectName,i),c("Docker Deployment Paket (.zip) erfolgreich heruntergeladen!","success")}catch(p){c(`Download fehlgeschlagen: ${p.message}`,"error")}})},n=()=>{P.getState().requireConfirmation(`Container Deployment via Bridge (${s.projectName})`,async()=>{const p=H.getState();u(!0);try{if(!await p.checkHealth()){c("Lokale PC-Bridge ist offline. Bitte starten Sie die Bridge.","warning"),p.setRunnerModalOpen(!0),u(!1);return}const k={projectId:s.projectName.toLowerCase().replace(/[^a-z0-9_]/g,"_"),projectName:s.projectName,stack:{backendType:s.backendLanguage,frontendType:s.frontendFramework,databaseType:s.dbEngine},ports:{backendPort:s.backendPort,frontendPort:s.frontendPort},options:{useSharedDependencies:!0,autoInstall:!0,autoMigrateDb:!0,autoRun:!0},files:i.map(N=>({path:N.path,content:N.content}))};await p.deployProject(k),c("Container-Stack erfolgreich an lokale Bridge übertragen!","success"),p.setRunnerModalOpen(!0)}catch(h){c(`Fehler bei Übertragung: ${h.message}`,"error")}finally{u(!1)}})};return e.jsx("div",{className:"fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 backdrop-blur-sm p-4",children:e.jsxs("div",{className:"bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh]",children:[e.jsxs("div",{className:"px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/60",children:[e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsx("div",{className:"w-10 h-10 rounded-xl bg-indigo-600/10 border border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400",children:e.jsx(f,{size:22})}),e.jsxs("div",{children:[e.jsxs("h3",{className:"font-bold text-base text-slate-800 dark:text-slate-100 flex items-center gap-2",children:["1-Klick Docker Compose & Cloud Deployer",e.jsx("span",{className:"text-xs px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-300 dark:border-emerald-800",children:"Ready to Ship"})]}),e.jsxs("p",{className:"text-xs text-slate-500",children:["Schlüsselfertige Multi-Container Setups (",s.dbEngine.toUpperCase()," + ",s.backendLanguage.toUpperCase()," + ",s.reverseProxy.toUpperCase(),")"]})]})]}),e.jsx("button",{onClick:r,className:"p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors",children:e.jsx(L,{size:18})})]}),e.jsx("div",{className:"flex border-b border-slate-200 dark:border-slate-800 px-6 gap-2 bg-slate-50/50 dark:bg-slate-950/30",children:[{id:"topology",label:"Architektur & Stack",icon:e.jsx(F,{size:14})},{id:"config",label:"Service-Konfiguration",icon:e.jsx(f,{size:14})},{id:"files",label:`Dateien & Manifeste (${i.length})`,icon:e.jsx(E,{size:14})},{id:"deploy",label:"1-Klick Ausführung",icon:e.jsx(U,{size:14})}].map(p=>e.jsxs("button",{onClick:()=>l(p.id),className:`flex items-center gap-2 py-3 px-4 text-xs font-semibold border-b-2 transition-all ${m===p.id?"border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900 rounded-t-lg":"border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"}`,children:[p.icon,p.label]},p.id))}),e.jsxs("div",{className:"p-6 overflow-y-auto flex-1 bg-white dark:bg-slate-900",children:[m==="topology"&&e.jsxs("div",{className:"space-y-6",children:[e.jsx(X,{config:s}),e.jsx(_,{config:s,onChange:x})]}),m==="config"&&e.jsx(_,{config:s,onChange:x}),m==="files"&&e.jsx(Z,{files:i,onDownloadZip:b}),m==="deploy"&&e.jsxs("div",{className:"space-y-6 max-w-3xl mx-auto py-2",children:[e.jsxs("div",{className:"p-5 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/40 rounded-xl",children:[e.jsxs("h4",{className:"font-semibold text-sm text-indigo-900 dark:text-indigo-200 mb-2 flex items-center gap-2",children:[e.jsx(B,{size:16,className:"text-emerald-500"}),"Bereitstellungsschritte für Ihren Container-Stack"]}),e.jsxs("p",{className:"text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-4",children:["Das Container-Setup beinhaltet automatisch konfigurierte Healthchecks, Persistenz-Volumes und einen initialen SQL-Seed für alle ",t.length," Tabellen."]}),e.jsxs("div",{className:"grid grid-cols-1 md:grid-cols-2 gap-3",children:[e.jsxs("button",{onClick:b,className:"flex items-center justify-center gap-2 py-3 px-4 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 shadow-sm transition-all",children:[e.jsx(y,{size:16,className:"text-indigo-600"}),"ZIP Paket herunterladen (.zip)"]}),e.jsxs("button",{onClick:n,disabled:d,className:"flex items-center justify-center gap-2 py-3 px-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-md transition-all disabled:opacity-50",children:[e.jsx(z,{size:16}),d?"Übertrage an Bridge...":"Auf lokalem Rechner starten (Bridge)"]})]})]}),e.jsxs("div",{className:"bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-xs text-slate-300",children:[e.jsx("div",{className:"text-slate-500 text-[11px] mb-2 font-sans font-semibold",children:"Schnellstart im Terminal:"}),e.jsx("div",{className:"text-cyan-400",children:"# 1. In das Projektverzeichnis wechseln & starten"}),e.jsx("div",{className:"text-slate-200 mt-1",children:"chmod +x deploy.sh && ./deploy.sh"}),e.jsx("div",{className:"text-cyan-400 mt-3",children:"# Alternativ direkt mit Docker Compose:"}),e.jsx("div",{className:"text-slate-200 mt-1",children:"docker compose up -d --build"})]})]})]}),e.jsxs("div",{className:"px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/60",children:[e.jsxs("span",{className:"text-xs text-slate-500",children:[i.length," Manifeste generiert • PostgreSQL / Express / Nginx Stack"]}),e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsx("button",{onClick:r,className:"px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors",children:"Schließen"}),e.jsxs("button",{onClick:b,className:"flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-sm transition-all",children:[e.jsx(y,{size:14}),"ZIP Export"]})]})]})]})})};export{V as CloudScriptsGenerator,oe as DockerCloudDeployerModal,W as DockerComposeGenerator,j as DockerfileGenerators,Y as NginxConfigGenerator,q as SqlInitGenerator,K as ZipPackageService};
