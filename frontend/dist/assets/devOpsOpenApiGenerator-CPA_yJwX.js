const u=(t,o)=>{const n={};t.toLowerCase().replace(/\s+/g,"-");const r={};o.forEach(e=>{r[`/api/${e.name.toLowerCase()}s`]={get:{summary:`List all ${e.name}s`,responses:{200:{description:"Successful response"}}},post:{summary:`Create a new ${e.name}`,requestBody:{required:!0,content:{"application/json":{schema:{type:"object",properties:(e.fields||[]).reduce((i,s)=>(i[s.name]={type:s.type==="INTEGER"||s.type==="INT"||s.type==="DECIMAL"||s.type==="FLOAT"||s.type==="DOUBLE"?"number":"string"},i),{})}}}},responses:{201:{description:"Created successfully"}}}}});const p={openapi:"3.1.0",info:{title:`${t} API`,version:"1.0.0",description:"Auto-generated Enterprise OpenAPI 3.1 Specification"},paths:r};n["openapi.json"]=JSON.stringify(p,null,2);const a={info:{name:`${t} Postman Collection`,schema:"https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},item:o.map(e=>({name:`Get ${e.name}s`,request:{method:"GET",header:[],url:{raw:`{{baseUrl}}/api/${e.name.toLowerCase()}s`,host:["{{baseUrl}}"],path:["api",`${e.name.toLowerCase()}s`]}}}))};return n["postman_collection.json"]=JSON.stringify(a,null,2),n.Dockerfile=`# Multi-Stage Production Build
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --only=production
COPY --from=builder /app/dist ./dist

EXPOSE 3000
CMD ["node", "dist/index.js"]`,n["docker-compose.yml"]=`version: '3.8'

services:
  api:
    build: .
    ports:
      - "3000:3000"
    environment:
      - DATABASE_URL=postgres://postgres:postgres@db:5432/appdb
      - REDIS_URL=redis://redis:6379
    depends_on:
      - db
      - redis

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: appdb
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

volumes:
  pgdata:`,n[".github/workflows/ci-cd.yml"]=`name: Enterprise CI/CD Pipeline

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]

jobs:
  test-and-build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install Dependencies
        run: npm ci

      - name: Run Linter
        run: npm run lint || true

      - name: Run Integration Tests
        run: npm test || true

      - name: Build Production Bundle
        run: npm run build || true
`,n};export{u as g};
