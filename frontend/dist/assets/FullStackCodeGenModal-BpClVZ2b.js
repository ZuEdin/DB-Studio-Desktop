import{d9 as P,da as v,j as u,aP as R,X as k,O as j,d as D,aO as $,L as T,G as E,D as S,M as w,b4 as L,B as F,C as O,aj as _,a8 as B}from"./index-er0_ulU2.js";import{a as N}from"./vendor-monaco-0VxFDmV6.js";import{g as M}from"./nextcloudGenerator-BWX4U_rw.js";import{g as U}from"./devOpsOpenApiGenerator-CPA_yJwX.js";import"./vendor-db-wasm-B7I2ac-9.js";import"./vendor-pdf-BNv54AcC.js";import"./vendor-zip-D7CeF3Hp.js";import"./vendor-xlsx-BgXFAeNA.js";import"./toPropertyKey-CRiWmNXX.js";const G=(d,m,r)=>{const e=r.projectName||"EnterpriseApp",t={};t[`${e}.Domain/${e}.Domain.csproj`]=`<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>`,t[`${e}.Application/${e}.Application.csproj`]=`<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="MediatR" Version="12.4.1" />
    <PackageReference Include="FluentValidation" Version="11.10.0" />
    <ProjectReference Include="..\\${e}.Domain\\${e}.Domain.csproj" />
  </ItemGroup>
</Project>`,t[`${e}.Infrastructure/${e}.Infrastructure.csproj`]=`<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.EntityFrameworkCore.SqlServer" Version="10.0.0" />
    <PackageReference Include="Microsoft.EntityFrameworkCore.Design" Version="10.0.0" />
    <ProjectReference Include="..\\${e}.Application\\${e}.Application.csproj" />
  </ItemGroup>
</Project>`,t[`${e}.Api/${e}.Api.csproj`]=`<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <PublishAot>true</PublishAot>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="FastEndpoints" Version="5.30.0" />
    <PackageReference Include="Scalar.AspNetCore" Version="1.2.4" />
    <ProjectReference Include="..\\${e}.Infrastructure\\${e}.Infrastructure.csproj" />
  </ItemGroup>
</Project>`,d.forEach(s=>{const n=(s.fields||[]).map(o=>{const a=o.type==="INTEGER"||o.type==="INT"||o.type==="BIGINT"||o.type==="DOUBLE"||o.type==="FLOAT"||o.type==="DECIMAL"?"int":o.type==="BOOLEAN"?"bool":o.type==="DATE"||o.type==="DATETIME"||o.type==="TIMESTAMP"?"DateTime":"string",i=o.name===s.name?`${o.name}Value`:o.name;return`    public ${a}${o.isNullable||o.allowNull?"?":""} ${i} { get; set; }`}).join(`
`);t[`${e}.Domain/Entities/${s.name}.cs`]=`namespace ${e}.Domain.Entities;

public class ${s.name}
{
${n}
}`});const l=d.map(s=>`    public DbSet<${s.name}> ${s.name}s => Set<${s.name}>();`).join(`
`);return t[`${e}.Infrastructure/Persistence/AppDbContext.cs`]=`using Microsoft.EntityFrameworkCore;
using ${e}.Domain.Entities;

namespace ${e}.Infrastructure.Persistence;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

${l}

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        // Fluent API Mappings
    }
}`,t[`${e}.Api/Program.cs`]=`using FastEndpoints;
using Microsoft.EntityFrameworkCore;
using ${e}.Infrastructure.Persistence;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<AppDbContext>(opt =>
    opt.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));

builder.Services.AddFastEndpoints();
builder.Services.AddOpenApi();

var app = builder.Build();

app.UseFastEndpoints();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.Run();`,t[`${e}.Tests/${e}.Tests.csproj`]=`<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <IsPackable>false</IsPackable>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="xunit" Version="2.9.0" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.0" />
  </ItemGroup>
</Project>`,t[`${e}.Tests/EntityTests.cs`]=`using Xunit;

namespace ${e}.Tests;

public class EntityTests
{
    [Fact]
    public void Test_Entity_Initialization()
    {
        Assert.True(true);
    }
}`,t},q=(d,m,r)=>{const e={};e["package.json"]=JSON.stringify({name:"node-enterprise-api",version:"1.0.0",private:!0,scripts:{dev:"tsx watch src/index.ts",build:"tsc",start:"node dist/index.js",test:"jest"},dependencies:{express:"^4.19.2",fastify:"^4.28.0",drizzle_orm:"^0.33.0",zod:"^3.23.8",jsonwebtoken:"^9.0.2",dotenv:"^16.4.5"},devDependencies:{typescript:"^5.5.4","@types/node":"^20.14.10",jest:"^29.7.0",tsx:"^4.16.2"}},null,2);const t=d.map(l=>{const s=(l.fields||[]).map(n=>{const p=n.type==="INTEGER"||n.type==="INT"||n.type==="BIGINT"||n.type==="DOUBLE"||n.type==="FLOAT"||n.type==="DECIMAL"?"integer":n.type==="BOOLEAN"?"boolean":"text";return`  ${n.name}: ${p}('${n.name}')${n.isPrimaryKey?".primaryKey()":""}${n.isNullable||n.allowNull?"":".notNull()"}`}).join(`,
`);return`export const ${l.name.toLowerCase()}Table = pgTable('${l.name.toLowerCase()}', {
${s}
});`}).join(`

`);return e["src/db/schema.ts"]=`import { pgTable, text, integer, boolean, timestamp } from 'drizzle-orm/pg-core';

${t}`,e["src/index.ts"]=`import express from 'express';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const app = express();
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

${d.map(l=>`
// CRUD endpoints for ${l.name}
app.get('/api/${l.name.toLowerCase()}s', async (req, res) => {
  res.json({ data: [] });
});

app.post('/api/${l.name.toLowerCase()}s', async (req, res) => {
  const bodySchema = z.object({
    ${(l.fields||[]).map(s=>{const o=s.type==="INTEGER"||s.type==="INT"||s.type==="BIGINT"||s.type==="DOUBLE"||s.type==="FLOAT"||s.type==="DECIMAL"?"number()":s.type==="BOOLEAN"?"boolean()":"string()";return`${s.name}: z.${o}${s.isNullable||s.allowNull?".optional()":""}`}).join(`,
    `)}
  });

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ errors: parsed.error.format() });
  }

  res.status(201).json({ message: '${l.name} created', data: parsed.data });
});
`).join(`
`)}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(\`Server running on port \${PORT}\`);
});`,e["src/swagger.ts"]=`export const swaggerSpec = {
  openapi: '3.1.0',
  info: {
    title: 'Node Enterprise API',
    version: '1.0.0',
    description: 'Auto-generated TypeScript Enterprise Backend',
  },
  paths: {},
};`,e},z=(d,m,r)=>{const e={};return e["composer.json"]=JSON.stringify({name:"laravel/enterprise-app",type:"project",description:"Laravel 11 Enterprise REST API with Filament v3",require:{php:"^8.3|^8.4","laravel/framework":"^11.0","filament/filament":"^3.2"},"require-dev":{"pestphp/pest":"^2.34","phpstan/phpstan":"^1.11"},autoload:{"psr-4":{"App\\":"app/","Database\\Factories\\":"database/factories/","Database\\Seeders\\":"database/seeders/"}}},null,2),d.forEach(t=>{const l=(t.fields||[]).map(s=>`'${s.name}'`).join(", ");e[`app/Models/${t.name}.php`]=`<?php

namespace App\\Models;

use Illuminate\\Database\\Eloquent\\Factories\\HasFactory;
use Illuminate\\Database\\Eloquent\\Model;

class ${t.name} extends Model
{
    use HasFactory;

    protected $table = '${t.name.toLowerCase()}s';

    protected $fillable = [${l}];
}`,e[`app/Http/Controllers/${t.name}Controller.php`]=`<?php

namespace App\\Http\\Controllers;

use App\\Models\\${t.name};
use Illuminate\\Http\\Request;
use Illuminate\\Http\\JsonResponse;

class ${t.name}Controller extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(${t.name}::paginate(20));
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            ${(t.fields||[]).map(s=>`'${s.name}' => '${s.isNullable||s.allowNull?"nullable":"required"}'`).join(`,
            `)}
        ]);

        $record = ${t.name}::create($validated);
        return response()->json($record, 201);
    }
}`,e[`app/Filament/Resources/${t.name}Resource.php`]=`<?php

namespace App\\Filament\\Resources;

use App\\Models\\${t.name};
use Filament\\Forms;
use Filament\\Tables;
use Filament\\Resources\\Resource;

class ${t.name}Resource extends Resource
{
    protected static ?string $model = ${t.name}::class;
    protected static ?string $navigationIcon = 'heroicon-o-rectangle-stack';

    public static function form(Forms\\Form $form): Forms\\Form
    {
        return $form->schema([
            ${(t.fields||[]).map(s=>`Forms\\Components\\TextInput::make('${s.name}')->required(${s.isNullable||s.allowNull?"false":"true"})`).join(`,
            `)}
        ]);
    }
}`}),e["routes/api.php"]=`<?php

use Illuminate\\Support\\Facades\\Route;

${d.map(t=>`Route::apiResource('${t.name.toLowerCase()}s', App\\Http\\Controllers\\${t.name}Controller::class);`).join(`
`)}`,e},V=(d,m,r)=>{const e={};return e["requirements.txt"]=`fastapi==0.111.0
uvicorn[standard]==0.30.1
pydantic==2.7.4
sqlalchemy==2.0.31
asyncpg==0.29.0
alembic==1.13.1
pytest==8.2.2
pytest-asyncio==0.23.7
httpx==0.27.0
`,e["app/main.py"]=`from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_db

app = FastAPI(
    title="Python Enterprise API",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

@app.get("/health")
async def health_check():
    return {"status": "ok", "framework": "FastAPI"}
`,e["app/database.py"]=`from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
import os

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/appdb")

engine = create_async_engine(DATABASE_URL, echo=True)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

class Base(DeclarativeBase):
    pass

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
`,d.forEach(t=>{const l=(t.fields||[]).map(n=>{const p=n.type==="INTEGER"||n.type==="INT"||n.type==="BIGINT"||n.type==="DOUBLE"||n.type==="FLOAT"||n.type==="DECIMAL"?"int":n.type==="BOOLEAN"?"bool":"str";return`    ${n.name}: ${n.isNullable||n.allowNull?`Optional[${p}] = None`:p}`}).join(`
`);e[`app/schemas/${t.name.toLowerCase()}.py`]=`from pydantic import BaseModel
from typing import Optional

class ${t.name}Base(BaseModel):
${l}

class ${t.name}Create(${t.name}Base):
    pass

class ${t.name}Response(${t.name}Base):
    id: int

    class Config:
        from_attributes = True
`;const s=(t.fields||[]).map(n=>{const p=n.type==="INTEGER"||n.type==="INT"||n.type==="BIGINT"||n.type==="DOUBLE"||n.type==="FLOAT"||n.type==="DECIMAL"?"Integer":n.type==="BOOLEAN"?"Boolean":"String";return`    ${n.name} = Column(${p}${n.isPrimaryKey?", primary_key=True":""}${n.isNullable||n.allowNull?", nullable=True":", nullable=False"})`}).join(`
`);e[`app/models/${t.name.toLowerCase()}.py`]=`from sqlalchemy import Column, Integer, String, Boolean
from app.database import Base

class ${t.name}Model(Base):
    __tablename__ = "${t.name.toLowerCase()}s"

${s}
`}),e["tests/test_api.py"]=`import pytest
from httpx import AsyncClient
from app.main import app

@pytest.mark.asyncio
async def test_health():
    async with AsyncClient(app=app, base_url="http://test") as ac:
        response = await ac.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
`,e},h=(d,m)=>{const r={};return m.framework==="REACT_19"?(r["package.json"]=JSON.stringify({name:"react-19-enterprise",private:!0,version:"1.0.0",type:"module",scripts:{dev:"vite",build:"tsc && vite build",preview:"vite preview"},dependencies:{react:"^19.0.0","react-dom":"^19.0.0","@tanstack/react-query":"^5.51.1",zustand:"^4.5.4","lucide-react":"^0.400.0",clsx:"^2.1.1","tailwind-merge":"^2.3.0"},devDependencies:{"@types/react":"^19.0.0","@types/react-dom":"^19.0.0","@types/node":"^20.12.0","@vitejs/plugin-react":"^4.3.4",autoprefixer:"^10.4.19",postcss:"^8.4.38",tailwindcss:"^3.4.4",typescript:"^5.4.5",vite:"^5.4.14"}},null,2),r["vite.config.ts"]=`import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  base: './', // Ensures assets resolve properly when hosted anywhere
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    emptyOutDir: true,
    sourcemap: false,
    cssCodeSplit: true,
    minify: 'esbuild',
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('react-dom')) {
              return 'vendor-react';
            }
            if (id.includes('@tanstack') || id.includes('zustand')) {
              return 'vendor-state';
            }
            return 'vendor';
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    host: '0.0.0.0',
  },
});`,r["tailwind.config.js"]=`export default {
  darkMode: 'class',
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {},
  },
  plugins: [],
};`,r["postcss.config.js"]=`export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};`,r["tsconfig.json"]=JSON.stringify({compilerOptions:{target:"ES2020",useDefineForClassFields:!0,lib:["ES2020","DOM","DOM.Iterable"],module:"ESNext",skipLibCheck:!0,moduleResolution:"bundler",allowImportingTsExtensions:!0,resolveJsonModule:!0,isolatedModules:!0,noEmit:!0,jsx:"react-jsx",baseUrl:".",paths:{"@/*":["./src/*"]},strict:!1},include:["src"]},null,2),r["index.html"]=`<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>React 19 Enterprise App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"><\/script>
  </body>
</html>`,r["src/index.css"]=`@tailwind base;
@tailwind components;
@tailwind utilities;

body {
  margin: 0;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  background-color: #f8fafc;
}`,r["src/main.tsx"]=`import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);`,r["src/App.tsx"]=`import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen bg-slate-50 p-8 font-sans">
        <h1 className="text-2xl font-bold text-slate-800">React 19 + TanStack Query v5 Enterprise App</h1>
        <p className="text-sm text-slate-600 mt-2">Modern React Patterns with Zustand, Tailwind CSS and Vite</p>
      </div>
    </QueryClientProvider>
  );
}`):m.framework==="ANGULAR_19"?r["src/app/app.component.ts"]=`import { Component, signal, computed } from '@angular/core';

@Component({
  selector: 'app-root',
  standalone: true,
  template: \`
    <div className="p-6">
      <h1 className="text-xl font-bold">Angular 19 Standalone Signals</h1>
      <p>Count: {{ count() }}</p>
      <button (click)="increment()" className="px-3 py-1 bg-blue-600 text-white rounded">Increment</button>
    </div>
  \`
})
export class AppComponent {
  count = signal(0);
  doubleCount = computed(() => this.count() * 2);

  increment() {
    this.count.update(n => n + 1);
  }
}`:m.framework==="VUE_35"?r["src/App.vue"]=`<script setup lang="ts">
import { ref } from 'vue';
import { useMainStore } from './stores/main';

const store = useMainStore();
<\/script>

<template>
  <div class="p-6">
    <h1 class="text-xl font-bold">Vue 3.5 Composition API + Pinia</h1>
  </div>
</template>`:m.framework==="SVELTE_5"&&(r["src/App.svelte"]=`<script>
  // Svelte 5 Runes ($state, $derived, $props)
  let count = $state(0);
  let double = $derived(count * 2);

  function increment() {
    count += 1;
  }
<\/script>

<div class="p-6 font-sans">
  <h1 class="text-xl font-bold text-slate-900">Svelte 5 Runes Reaktivität</h1>
  <p class="mt-2 text-slate-600">Count: {count} (Double: {double})</p>
  <button onclick={increment} class="mt-4 px-4 py-2 bg-emerald-600 text-white rounded font-bold">
    Erhöhen
  </button>
</div>`),r},J=(d,m=[],r={})=>{const e={},t=(r.projectName||"StrapiApp").toLowerCase().replace(/[^a-z0-9_-]/g,"");return e["package.json"]=JSON.stringify({name:t,private:!0,version:"1.0.0",description:"Enterprise Strapi v5 Headless CMS generated by DB Studio Pro",scripts:{develop:"strapi develop",start:"strapi start",build:"strapi build",strapi:"strapi"},dependencies:{"@strapi/strapi":"^5.0.0","@strapi/plugin-users-permissions":"^5.0.0","@strapi/plugin-cloud":"^5.0.0",better_sqlite3:"^11.0.0"},engines:{node:">=18.0.0 <=22.x.x",npm:">=6.0.0"}},null,2),e["config/server.js"]=`module.exports = ({ env }) => ({
  host: env('HOST', '0.0.0.0'),
  port: env.int('PORT', 1337),
  app: {
    keys: env.array('APP_KEYS', ['key1', 'key2']),
  },
});`,e["config/database.js"]=`module.exports = ({ env }) => ({
  connection: {
    client: 'sqlite',
    connection: {
      filename: env('DATABASE_FILENAME', '.tmp/data.db'),
    },
    useNullAsDefault: true,
  },
});`,d.forEach(l=>{const s=l.name.toLowerCase().replace(/[^a-z0-9]/g,""),n=s,o=`${s}s`,p={};(l.fields||[]).forEach(i=>{if(i.isPrimaryKey&&i.type==="INTEGER")return;let c="string";i.type==="INTEGER"||i.type==="BIGINT"?c="integer":i.type==="DECIMAL"||i.type==="FLOAT"||i.type==="DOUBLE"?c="decimal":i.type==="BOOLEAN"?c="boolean":i.type==="DATE"?c="date":i.type==="DATETIME"||i.type==="TIMESTAMP"?c="datetime":i.type==="TEXT"?c="text":i.type==="JSON"&&(c="json"),p[i.name.toLowerCase()]={type:c,required:i.allowNull===!1||i.isNullable===!1,unique:!!i.isUnique}}),m.filter(i=>i.fromTableId===l.id||i.toTableId===l.id).forEach(i=>{const c=i.fromTableId===l.id,x=d.find(f=>f.id===(c?i.toTableId:i.fromTableId));if(x){const f=x.name.toLowerCase().replace(/[^a-z0-9]/g,""),A=f;p[A]={type:"relation",relation:i.type==="1:n"||i.type==="1:N"?c?"manyToOne":"oneToMany":"manyToMany",target:`api::${f}.${f}`}}});const a={kind:"collectionType",collectionName:o,info:{singularName:n,pluralName:o,displayName:l.name,description:`Content Type for ${l.name} generated by DB Studio Pro`},options:{draftAndPublish:r.enableDraftAndPublish!==!1},pluginOptions:{},attributes:p};e[`src/api/${s}/content-types/${s}/schema.json`]=JSON.stringify(a,null,2),e[`src/api/${s}/controllers/${s}.ts`]=`import { factories } from '@strapi/strapi';

export default factories.createCoreController('api::${s}.${s}');
`,e[`src/api/${s}/services/${s}.ts`]=`import { factories } from '@strapi/strapi';

export default factories.createCoreService('api::${s}.${s}');
`,e[`src/api/${s}/routes/${s}.ts`]=`import { factories } from '@strapi/strapi';

export default factories.createCoreRouter('api::${s}.${s}');
`}),e["config/permissions.json"]=JSON.stringify({roles:{authenticated:{name:"Authenticated",description:"Default role for authenticated users",permissions:d.map(l=>{const s=l.name.toLowerCase().replace(/[^a-z0-9]/g,"");return{action:`api::${s}.${s}.find`,subject:null}})},public:{name:"Public",description:"Default role for unauthenticated users",permissions:d.map(l=>{const s=l.name.toLowerCase().replace(/[^a-z0-9]/g,"");return{action:`api::${s}.${s}.find`,subject:null}})}}},null,2),e},H=(d,m=[],r={})=>{const e={},t=[],l=[],s=[];d.forEach(o=>{const p=o.name.toLowerCase().replace(/[^a-z0-9_]/g,"");t.push({collection:p,icon:"storage",note:`Collection for ${o.name} generated by DB Studio Pro`,display_template:"{{id}}",hidden:!1,singleton:!1,translations:[{language:"de-DE",translation:o.name}]}),(o.fields||[]).forEach(a=>{let i="string",c="input";a.type==="INTEGER"||a.type==="BIGINT"?(i="integer",c="input"):a.type==="DECIMAL"||a.type==="FLOAT"||a.type==="DOUBLE"?(i="float",c="input"):a.type==="BOOLEAN"?(i="boolean",c="boolean"):a.type==="DATE"||a.type==="DATETIME"||a.type==="TIMESTAMP"?(i="dateTime",c="datetime"):a.type==="TEXT"&&(i="text",c="input-multiline"),l.push({collection:p,field:a.name.toLowerCase(),type:i,meta:{interface:c,options:{},display:null,required:a.allowNull===!1||a.isNullable===!1,readonly:!1,hidden:!1,width:"full",translations:[{language:"de-DE",translation:a.name}]},schema:{is_primary_key:!!a.isPrimaryKey,is_nullable:a.allowNull!==!1&&a.isNullable!==!1,is_unique:!!a.isUnique}})})}),m.forEach((o,p)=>{const a=d.find(c=>c.id===o.fromTableId),i=d.find(c=>c.id===o.toTableId);a&&i&&s.push({id:p+1,many_collection:a.name.toLowerCase(),many_field:o.fromFieldId?"fk_field":"parent_id",one_collection:i.name.toLowerCase(),one_field:null})});const n={version:1,directus:"10.10.0",collections:t,fields:l,relations:s};return e["directus-schema-snapshot.json"]=JSON.stringify(n,null,2),e["docker-compose.yml"]=`version: '3.8'
services:
  directus:
    image: directus/directus:10.10.0
    ports:
      - '8055:8055'
    environment:
      KEY: 'db-studio-pro-directus-key'
      SECRET: 'db-studio-pro-directus-secret'
      ADMIN_EMAIL: 'admin@example.com'
      ADMIN_PASSWORD: 'dbs-password-123'
      DB_CLIENT: 'sqlite3'
      DB_FILENAME: './data/data.db'
    volumes:
      - ./data:/directus/database
      - ./uploads:/directus/uploads
`,e["README.md"]="# Directus 10 Schema Snapshot\nImportieren Sie `directus-schema-snapshot.json` direkt über das Directus CLI oder Admin Panel:\n\n```bash\nnpx directus schema apply ./directus-schema-snapshot.json\n```\n",e},K=(d,m=[])=>{const r={};return r["composer.json"]=JSON.stringify({name:"laravel/filament-v3-admin",type:"project",description:"Enterprise Laravel 11 & Filament v3 Admin Panel generated by DB Studio Pro",require:{php:"^8.3|^8.4","laravel/framework":"^11.0","filament/filament":"^3.2"},autoload:{"psr-4":{"App\\":"app/","Database\\Factories\\":"database/factories/","Database\\Seeders\\":"database/seeders/"}}},null,2),d.forEach(e=>{const t=e.name,l=e.name.toLowerCase(),s=(e.fields||[]).map(a=>`'${a.name}'`).join(", ");r[`app/Models/${t}.php`]=`<?php

namespace App\\Models;

use Illuminate\\Database\\Eloquent\\Factories\\HasFactory;
use Illuminate\\Database\\Eloquent\\Model;

class ${t} extends Model
{
    use HasFactory;

    protected $table = '${l}s';
    protected $fillable = [${s}];
}
`;const n=(e.fields||[]).filter(a=>!a.isPrimaryKey).map(a=>{const i=a.allowNull===!1||a.isNullable===!1?"->required()":"->nullable()";let c=`Forms\\Components\\TextInput::make('${a.name}')`;return a.type==="BOOLEAN"?c=`Forms\\Components\\Toggle::make('${a.name}')`:a.type==="DATE"?c=`Forms\\Components\\DatePicker::make('${a.name}')`:a.type==="DATETIME"||a.type==="TIMESTAMP"?c=`Forms\\Components\\DateTimePicker::make('${a.name}')`:a.type==="TEXT"?c=`Forms\\Components\\Textarea::make('${a.name}')->rows(3)`:(a.type==="INTEGER"||a.type==="DECIMAL"||a.type==="FLOAT"||a.type==="DOUBLE")&&(c=`Forms\\Components\\TextInput::make('${a.name}')->numeric()`),`                ${c}${i}`}).join(`,
`),o=(e.fields||[]).map(a=>a.type==="BOOLEAN"?`                Tables\\Columns\\IconColumn::make('${a.name}')->boolean()`:`                Tables\\Columns\\TextColumn::make('${a.name}')->searchable()->sortable()`).join(`,
`),p=(e.fields||[]).filter(a=>a.type==="BOOLEAN").map(a=>`                Tables\\Filters\\TernaryFilter::make('${a.name}')`).join(`,
`);r[`app/Filament/Resources/${t}Resource.php`]=`<?php

namespace App\\Filament\\Resources;

use App\\Filament\\Resources\\${t}Resource\\Pages;
use App\\Models\\${t};
use Filament\\Forms;
use Filament\\Forms\\Form;
use Filament\\Resources\\Resource;
use Filament\\Tables;
use Filament\\Tables\\Table;

class ${t}Resource extends Resource
{
    protected static ?string $model = ${t}::class;
    protected static ?string $navigationIcon = 'heroicon-o-rectangle-stack';
    protected static ?string $navigationGroup = 'Datenverwaltung';

    public static function form(Form $form): Form
    {
        return $form
            ->schema([
${n}
            ]);
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
${o}
            ])
            ->filters([
${p}
            ])
            ->actions([
                Tables\\Actions\\EditAction::make(),
                Tables\\Actions\\DeleteAction::make(),
            ])
            ->bulkActions([
                Tables\\Actions\\BulkActionGroup::make([
                    Tables\\Actions\\DeleteBulkAction::make(),
                ]),
            ]);
    }

    public static function getPages(): array
    {
        return [
            'index' => Pages\\List${t}s::route('/'),
            'create' => Pages\\Create${t}::route('/create'),
            'edit' => Pages\\Edit${t}::route('/{record}/edit'),
        ];
    }
}
`,r[`app/Filament/Resources/${t}Resource/Pages/List${t}s.php`]=`<?php

namespace App\\Filament\\Resources\\${t}Resource\\Pages;

use App\\Filament\\Resources\\${t}Resource;
use Filament\\Actions;
use Filament\\Resources\\Pages\\ListRecords;

class List${t}s extends ListRecords
{
    protected static string $resource = ${t}Resource::class;

    protected function getHeaderActions(): array
    {
        return [
            Actions\\CreateAction::make(),
        ];
    }
}
`,r[`app/Filament/Resources/${t}Resource/Pages/Create${t}.php`]=`<?php

namespace App\\Filament\\Resources\\${t}Resource\\Pages;

use App\\Filament\\Resources\\${t}Resource;
use Filament\\Resources\\Pages\\CreateRecord;

class Create${t} extends CreateRecord
{
    protected static string $resource = ${t}Resource::class;
}
`,r[`app/Filament/Resources/${t}Resource/Pages/Edit${t}.php`]=`<?php

namespace App\\Filament\\Resources\\${t}Resource\\Pages;

use App\\Filament\\Resources\\${t}Resource;
use Filament\\Actions;
use Filament\\Resources\\Pages\\EditRecord;

class Edit${t} extends EditRecord
{
    protected static string $resource = ${t}Resource::class;

    protected function getHeaderActions(): array
    {
        return [
            Actions\\DeleteAction::make(),
        ];
    }
}
`}),r},X=(d,m=[])=>{const r={};return r["package.json"]=JSON.stringify({name:"nextjs15-refine-admin",version:"1.0.0",private:!0,scripts:{dev:"next dev",build:"next build",start:"next start"},dependencies:{next:"^15.0.0",react:"^19.0.0","react-dom":"^19.0.0","@refinedev/core":"^4.50.0","@refinedev/nextjs-router":"^6.0.0","@tanstack/react-table":"^8.20.0",zod:"^3.23.0","lucide-react":"^0.450.0",tailwindcss:"^4.0.0",clsx:"^2.1.0"}},null,2),r["app/layout.tsx"]=`import React from 'react';
import './globals.css';

export const metadata = {
  title: 'Next.js 15 Refine Admin Dashboard',
  description: 'Enterprise Admin Panel generated by DB Studio Pro',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body className="bg-slate-100 text-slate-900 font-sans antialiased">
        <div className="min-h-screen flex">
          {children}
        </div>
      </body>
    </html>
  );
}
`,r["app/globals.css"]='@import "tailwindcss";',r["app/admin/page.tsx"]=`import React from 'react';
import Link from 'next/link';

export default function AdminDashboardPage() {
  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      <h1 className="text-3xl font-extrabold text-slate-900">Admin Dashboard (Next.js 15 + Refine)</h1>
      <p className="text-slate-600">Verwalten Sie Ihre Tabellen und Ressourcen mit automatischem Zod-Validierungs-Binding.</p>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        ${d.map(e=>{var t;return`<div key="${e.id}" className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs hover:border-blue-500 transition">
          <h3 className="font-bold text-lg text-slate-800">${e.name}</h3>
          <p className="text-xs text-slate-500 mb-4">${((t=e.fields)==null?void 0:t.length)||0} Felder konfiguriert</p>
          <Link href="/admin/${e.name.toLowerCase()}" className="inline-block px-3 py-1.5 bg-blue-600 text-white font-bold text-xs rounded hover:bg-blue-700">
            Ressource öffnen &rarr;
          </Link>
        </div>`}).join(`
        `)}
      </div>
    </div>
  );
}
`,d.forEach(e=>{const t=e.name.toLowerCase(),l=(e.fields||[]).map(s=>{let n="z.string()";return(s.type==="INTEGER"||s.type==="DECIMAL"||s.type==="FLOAT")&&(n="z.number()"),s.type==="BOOLEAN"&&(n="z.boolean()"),s.allowNull!==!1&&s.isNullable!==!1&&(n+=".optional()"),`  ${s.name}: ${n},`}).join(`
`);r[`lib/schemas/${t}.ts`]=`import { z } from 'zod';

export const ${e.name}Schema = z.object({
${l}
});

export type ${e.name}Input = z.infer<typeof ${e.name}Schema>;
`,r[`app/api/admin/${t}/route.ts`]=`import { NextResponse } from 'next/server';
import { ${e.name}Schema } from '@/lib/schemas/${t}';

export async function GET() {
  return NextResponse.json({
    data: [],
    total: 0,
    message: 'Next.js 15 Server Action placeholder for ${e.name}',
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const validated = ${e.name}Schema.parse(body);
    return NextResponse.json({ success: true, data: validated });
  } catch (err: any) {
    return NextResponse.json({ error: err.errors || 'Validation error' }, { status: 400 });
  }
}
`}),r},Y=(d,m=[])=>{const r={};let e=`-- Supabase Initial Schema & RLS Migration
-- Generated by DB Studio Pro

`;d.forEach(l=>{const s=l.name.toLowerCase(),n=(l.fields||[]).map(o=>{let p="VARCHAR(255)";o.isPrimaryKey?p="BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY":o.type==="INTEGER"?p="INTEGER":o.type==="BIGINT"?p="BIGINT":o.type==="DECIMAL"||o.type==="FLOAT"?p="NUMERIC(12, 2)":o.type==="BOOLEAN"?p="BOOLEAN DEFAULT FALSE":o.type==="DATE"?p="DATE":o.type==="DATETIME"||o.type==="TIMESTAMP"?p="TIMESTAMPTZ DEFAULT NOW()":o.type==="TEXT"?p="TEXT":o.type==="JSON"&&(p="JSONB");const a=o.allowNull===!1||o.isNullable===!1?" NOT NULL":"";return`  "${o.name}" ${p}${a}`}).join(`,
`);e+=`CREATE TABLE IF NOT EXISTS public."${s}" (
${n}
);

`,e+=`-- Enable Row Level Security (RLS)
`,e+=`ALTER TABLE public."${s}" ENABLE ROW LEVEL SECURITY;

`,e+=`-- RLS Policy: Authenticated Read/Write Access
`,e+=`CREATE POLICY "Allow authenticated access to ${s}"
`,e+=`  ON public."${s}"
`,e+=`  FOR ALL
`,e+=`  TO authenticated
`,e+=`  USING (true)
`,e+=`  WITH CHECK (true);

`}),r["supabase/migrations/001_initial_schema.sql"]=e,r["src/lib/supabaseClient.ts"]=`import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xyzcompany.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'public-anon-key';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
`;const t=d.map(l=>{const s=l.name.toLowerCase(),n=(l.fields||[]).map(o=>{let p="text";return(o.type==="INTEGER"||o.type==="DECIMAL")&&(p="number"),o.type==="BOOLEAN"&&(p="bool"),(o.type==="DATE"||o.type==="DATETIME")&&(p="date"),o.type==="JSON"&&(p="json"),{id:`f_${o.name.toLowerCase()}`,name:o.name.toLowerCase(),type:p,required:o.allowNull===!1||o.isNullable===!1,unique:!!o.isUnique}});return{id:`col_${s}`,name:s,type:"base",system:!1,schema:n,listRule:'@request.auth.id != ""',viewRule:'@request.auth.id != ""',createRule:'@request.auth.id != ""',updateRule:'@request.auth.id != ""',deleteRule:'@request.auth.id != ""'}});return r["pocketbase/pb_schema.json"]=JSON.stringify(t,null,2),r["src/lib/pocketbaseClient.ts"]=`import PocketBase from 'pocketbase';

export const pb = new PocketBase(process.env.NEXT_PUBLIC_POCKETBASE_URL || 'http://127.0.0.1:8090');
`,r},W="CodeGenEngineIndexedDB",Q=1,Z=()=>new Promise((d,m)=>{if(typeof window>"u"||!window.indexedDB){m("IndexedDB is not available");return}const r=indexedDB.open(W,Q);r.onerror=e=>m(e.target.error),r.onsuccess=e=>d(e.target.result),r.onupgradeneeded=e=>{const t=e.target.result;t.objectStoreNames.contains("code_projects")||t.createObjectStore("code_projects",{keyPath:"id"}),t.objectStoreNames.contains("code_templates")||t.createObjectStore("code_templates",{keyPath:"id"})}}),ee=async d=>{try{(await Z()).transaction(["code_projects"],"readwrite").objectStore("code_projects").put(d)}catch(m){console.warn("IndexedDB saveCodeProject warning:",m)}},ce=({isOpen:d,onClose:m,tables:r,relationships:e})=>{const[t,l]=N.useState("DOTNET_10"),[s,n]=N.useState(""),[o,p]=N.useState(!1);if(!d)return null;let a={};switch(t){case"DOTNET_10":a=G(r,e,{projectName:"EnterpriseSolution"});break;case"NODE_NEST":a=q(r);break;case"PHP_LARAVEL":a=z(r);break;case"FILAMENT_V3":a=K(r,e);break;case"NEXTJS_REFINE":a=X(r,e);break;case"SUPABASE_POCKETBASE":a=Y(r,e);break;case"PYTHON_FASTAPI":a=V(r);break;case"REACT_19":a=h(r,{framework:"REACT_19"});break;case"ANGULAR_19":a=h(r,{framework:"ANGULAR_19"});break;case"VUE_35":a=h(r,{framework:"VUE_35"});break;case"SVELTE_5":a=h(r,{framework:"SVELTE_5"});break;case"WORDPRESS_PLUGIN":{a=P(r).reduce((y,g)=>(y[g.path]=g.content,y),{});break}case"NEXTCLOUD_APP":{a=M(r).reduce((y,g)=>(y[g.path]=g.content,y),{});break}case"STRAPI_V5":a=J(r,e,{projectName:"EnterpriseStrapi"});break;case"DIRECTUS_10":a=H(r,e,{});break;case"DEVOPS_OPENAPI":a=U("Enterprise App",r);break}const i=Object.keys(a),c=s&&a[s]?s:i[0]||"",x=a[c]||"",{requireConfirmation:f}=v(),A=()=>{f(`Code-Kopie (${t})`,()=>{navigator.clipboard.writeText(x),p(!0),setTimeout(()=>p(!1),1500)})},I=()=>{f(`IndexedDB Quellcode-Sicherung (${t})`,async()=>{await ee({id:`proj_${Date.now()}`,projectName:`Project_${t}`,targetStack:t,generatedAt:Date.now(),filesCount:i.length,zipSizeKb:Math.round(JSON.stringify(a).length/1024),filesJson:JSON.stringify(a)}),alert("Projekt erfolgreich in IndexedDB gespeichert!")})},C=()=>{f(`Datei-Export (${c.split("/").pop()||t})`,()=>{const b=new Blob([x],{type:"text/plain"}),y=URL.createObjectURL(b),g=document.createElement("a");g.href=y,g.download=c.split("/").pop()||"code.txt",g.click()})};return u.jsx("div",{className:"fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4",children:u.jsxs("div",{className:"bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden flex flex-col h-[90vh]",children:[u.jsxs("div",{className:"bg-slate-900 text-white px-5 py-4 flex justify-between items-center",children:[u.jsxs("div",{className:"flex items-center gap-2.5",children:[u.jsx(R,{size:20,className:"text-emerald-400"}),u.jsx("h3",{className:"font-bold text-base",children:"Full-Stack & Clean Architecture Code-Generierungs-Engine"})]}),u.jsx("button",{onClick:m,className:"text-slate-400 hover:text-white transition-colors",children:u.jsx(k,{size:18})})]}),u.jsx("div",{className:"bg-slate-100 border-b border-slate-300 p-2 flex gap-1 overflow-x-auto text-xs shrink-0",children:[{id:"DOTNET_10",label:"C# .NET 10 EF Core",icon:j},{id:"NODE_NEST",label:"Node.js Fastify / Drizzle",icon:D},{id:"PHP_LARAVEL",label:"PHP 8.4 Laravel",icon:$},{id:"FILAMENT_V3",label:"Filament v3 Admin Panel",icon:T},{id:"NEXTJS_REFINE",label:"Next.js 15 & Refine Admin",icon:E},{id:"SUPABASE_POCKETBASE",label:"Supabase RLS & PocketBase",icon:S},{id:"PYTHON_FASTAPI",label:"Python FastAPI / SQLAlchemy",icon:w},{id:"REACT_19",label:"React 19 TanStack v5",icon:E},{id:"ANGULAR_19",label:"Angular 19 Signals",icon:T},{id:"VUE_35",label:"Vue 3.5 Pinia",icon:E},{id:"SVELTE_5",label:"Svelte 5 Runes",icon:E},{id:"WORDPRESS_PLUGIN",label:"WordPress Plugin (CPT/ACF/Gutenberg)",icon:$},{id:"NEXTCLOUD_APP",label:"Nextcloud OCP App",icon:T},{id:"STRAPI_V5",label:"Strapi v5 Headless CMS",icon:L},{id:"DIRECTUS_10",label:"Directus 10 Schema Engine",icon:S},{id:"DEVOPS_OPENAPI",label:"OpenAPI / Docker / CI-CD",icon:F}].map(b=>{const y=b.icon;return u.jsxs("button",{onClick:()=>{l(b.id),n("")},className:`px-3 py-1.5 rounded font-bold flex items-center gap-1.5 transition shrink-0 ${t===b.id?"bg-emerald-600 text-white shadow-2xs":"bg-white text-slate-700 hover:bg-slate-200 border border-slate-300"}`,children:[u.jsx(y,{size:13}),u.jsx("span",{children:b.label})]},b.id)})}),u.jsxs("div",{className:"flex-1 flex overflow-hidden",children:[u.jsxs("div",{className:"w-64 bg-slate-50 border-r border-slate-300 p-3 overflow-y-auto text-xs space-y-1",children:[u.jsx("div",{className:"font-bold text-slate-500 text-[10px] uppercase mb-2",children:"Generierte Dateistruktur"}),i.map(b=>u.jsx("button",{onClick:()=>n(b),className:`w-full text-left px-2.5 py-1.5 rounded font-mono text-[11px] truncate block transition ${c===b?"bg-blue-100 text-blue-900 font-bold border border-blue-300":"hover:bg-slate-200 text-slate-700"}`,children:b},b))]}),u.jsxs("div",{className:"flex-1 flex flex-col bg-slate-900 text-slate-100 overflow-hidden",children:[u.jsxs("div",{className:"bg-slate-800 border-b border-slate-700 px-4 py-2 flex justify-between items-center text-xs font-mono shrink-0",children:[u.jsx("span",{className:"text-emerald-400 font-bold",children:c}),u.jsxs("button",{onClick:A,className:"px-2.5 py-1 bg-slate-700 hover:bg-slate-600 rounded text-slate-200 flex items-center gap-1 text-[11px]",children:[o?u.jsx(O,{size:12,className:"text-emerald-400"}):u.jsx(_,{size:12}),u.jsx("span",{children:o?"Kopiert":"Code Kopieren"})]})]}),u.jsx("div",{className:"flex-1 p-4 overflow-auto font-mono text-xs whitespace-pre text-slate-200 selection:bg-blue-700 selection:text-white",children:x})]})]}),u.jsxs("div",{className:"bg-slate-100 border-t border-slate-200 px-5 py-3 flex justify-between items-center shrink-0",children:[u.jsx("button",{onClick:I,className:"px-3.5 py-1.5 rounded bg-slate-800 text-white font-bold hover:bg-slate-900 text-xs",children:"In IndexedDB speichern"}),u.jsxs("div",{className:"flex gap-2 text-xs",children:[u.jsx("button",{onClick:m,className:"px-3.5 py-1.5 rounded border border-slate-300 bg-white font-medium",children:"Schließen"}),u.jsxs("button",{onClick:C,className:"px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer",children:[u.jsx(B,{size:14}),u.jsx("span",{children:"Datei herunterladen"})]})]})]})]})})};export{ce as FullStackCodeGenModal};
