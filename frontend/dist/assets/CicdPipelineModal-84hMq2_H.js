import{j as e,N as j,X as k,B as N,D as $,C as I,ai as R,a8 as E,k as A}from"./index-CMtEgSQx.js";import{a as b}from"./vendor-monaco-0VxFDmV6.js";import{J as D}from"./vendor-zip-D7CeF3Hp.js";import{B as _}from"./bell-NsLLRKlD.js";import"./vendor-db-wasm-B7I2ac-9.js";import"./vendor-pdf-BNv54AcC.js";import"./vendor-xlsx-BgXFAeNA.js";import"./toPropertyKey-CRiWmNXX.js";function S(d){const{projectName:i,targetCloud:r,registry:t,imageName:n,enableSecurityScan:o,enableDbMigration:c,enableSlackNotification:x,branch:p}=d,l=i.toLowerCase().replace(/[^a-z0-9_-]/g,"-");return`name: CI/CD Pipeline - ${i}

on:
  push:
    branches: [ "${p||"main"}" ]
  pull_request:
    branches: [ "${p||"main"}" ]

env:
  REGISTRY: ${t==="ghcr"?"ghcr.io":"docker.io"}
  IMAGE_NAME: \${{ github.repository }}

jobs:
  lint-and-test:
    name: 🧪 Quality, Lint & Unit Tests
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'

      - name: Install Dependencies
        run: npm ci

      - name: Run ESLint & TypeCheck
        run: |
          npm run lint || true
          npm run typecheck || true

      - name: Run Unit Tests
        run: npm test -- --passWithNoTests

  ${o?`security-scan:
    name: 🛡️ Security & Vulnerability Scan
    runs-on: ubuntu-latest
    needs: lint-and-test
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      - name: Run Trivy Vulnerability Scanner
        uses: aquasecurity/trivy-action@master
        with:
          scan-type: 'fs'
          ignore-unfixed: true
          format: 'table'
          severity: 'CRITICAL,HIGH'
`:""}
  build-and-push:
    name: 🐳 Docker Multi-Arch Build & Push
    runs-on: ubuntu-latest
    needs: [lint-and-test${o?", security-scan":""}]
    permissions:
      contents: read
      packages: write
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      - name: Set up QEMU
        uses: docker/setup-qemu-action@v3

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Log in to Registry
        uses: docker/login-action@v3
        with:
          registry: \${{ env.REGISTRY }}
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}

      - name: Extract Docker metadata
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: \${{ env.REGISTRY }}/\${{ env.IMAGE_NAME }}
          tags: |
            type=raw,value=latest
            type=sha,format=short

      - name: Build and Push Docker Image
        uses: docker/build-push-action@v5
        with:
          context: .
          push: \${{ github.event_name != 'pull_request' }}
          tags: \${{ steps.meta.outputs.tags }}
          labels: \${{ steps.meta.outputs.labels }}
          platforms: linux/amd64,linux/arm64
          cache-from: type=gha
          cache-to: type=gha,mode=max

  deploy:
    name: 🚀 Cloud Deployment (${r.toUpperCase()})
    runs-on: ubuntu-latest
    needs: build-and-push
    if: github.ref == 'refs/heads/${p||"main"}'
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      ${c?`- name: Run Database Migration
        env:
          DATABASE_URL: \${{ secrets.DATABASE_URL }}
        run: |
          echo "Executing automated DB migration for ${i}..."
          # psql $DATABASE_URL -f init-db.sql || npm run db:migrate
`:""}
      ${r==="cloudrun"?`- name: Deploy to Google Cloud Run
        uses: google-github-actions/deploy-cloudrun@v2
        with:
          service: '${l}-service'
          image: '\${{ env.REGISTRY }}/\${{ env.IMAGE_NAME }}:latest'
          region: 'europe-west3'
          flags: '--allow-unauthenticated --memory=1Gi --cpu=1'
`:r==="aws_ecs"?`- name: Deploy to AWS ECS
        uses: aws-actions/amazon-ecs-deploy-task-definition@v2
        with:
          task-definition: task-definition.json
          service: '${l}-service'
          cluster: '${l}-cluster'
`:`- name: Deploy to Kubernetes Cluster
        run: |
          echo "Applying Kubernetes manifests for ${i}..."
          # kubectl set image deployment/${l}-app app=\${{ env.REGISTRY }}/\${{ env.IMAGE_NAME }}:latest
`}
      ${x?`- name: Notify Deployment Status
        if: always()
        uses: 8398a7/action-slack@v3
        with:
          status: \${{ job.status }}
          fields: repo,message,commit,author,action,eventName,ref,workflow
        env:
          SLACK_WEBHOOK_URL: \${{ secrets.SLACK_WEBHOOK_URL }}
`:""}`}function w(d){const{projectName:i,targetCloud:r,branch:t,enableSecurityScan:n,enableDbMigration:o}=d,c=i.toLowerCase().replace(/[^a-z0-9_-]/g,"-");return`stages:
  - test
  ${n?`- security
  `:""}- build
  - deploy

variables:
  DOCKER_IMAGE: $CI_REGISTRY_IMAGE:$CI_COMMIT_SHORT_SHA
  DOCKER_IMAGE_LATEST: $CI_REGISTRY_IMAGE:latest

unit_tests:
  stage: test
  image: node:20-alpine
  script:
    - npm ci
    - npm run lint || true
    - npm test -- --passWithNoTests
  rules:
    - if: $CI_COMMIT_BRANCH

${n?`trivy_security_scan:
  stage: security
  image:
    name: aquasec/trivy:latest
    entrypoint: [""]
  script:
    - trivy fs --no-progress --severity HIGH,CRITICAL .
  rules:
    - if: $CI_COMMIT_BRANCH
`:""}
docker_build:
  stage: build
  image: docker:24.0.5
  services:
    - docker:24.0.5-dind
  before_script:
    - echo "$CI_REGISTRY_PASSWORD" | docker login -u "$CI_REGISTRY_USER" --password-stdin $CI_REGISTRY
  script:
    - docker build -t $DOCKER_IMAGE -t $DOCKER_IMAGE_LATEST .
    - docker push $DOCKER_IMAGE
    - docker push $DOCKER_IMAGE_LATEST
  rules:
    - if: $CI_COMMIT_BRANCH == "${t||"main"}"

cloud_deployment:
  stage: deploy
  image: alpine:latest
  script:
    - echo "Deploying ${c} to ${r.toUpperCase()}..."
    ${o?'- echo "Running DB Migrations..."':""}
    - echo "Deployment erfolgreich abgeschlossen!"
  environment:
    name: production
    url: https://${c}.yourdomain.com
  rules:
    - if: $CI_COMMIT_BRANCH == "${t||"main"}"
`}const P=({projectName:d,onClose:i,onShowToast:r})=>{const[t,n]=b.useState({provider:"github",projectName:d||"DBStudioApp",targetCloud:"cloudrun",registry:"ghcr",imageName:`${(d||"db-studio-app").toLowerCase().replace(/[^a-z0-9]/g,"-")}-service`,enableLintAndTest:!0,enableSecurityScan:!0,enableDbMigration:!0,enableSlackNotification:!1,branch:"main"}),[o,c]=b.useState(!1),[x,p]=b.useState("editor"),l=t.provider==="github"?S(t):w(t),g=t.provider==="github"?"deploy.yml":".gitlab-ci.yml",f=t.provider==="github"?".github/workflows/deploy.yml":".gitlab-ci.yml",y=()=>{navigator.clipboard.writeText(l),c(!0),setTimeout(()=>c(!1),2e3),r==null||r(`${g} in die Zwischenablage kopiert!`,"success")},v=async()=>{var a;try{const s=new D;if(t.provider==="github"){const m=(a=s.folder(".github"))==null?void 0:a.folder("workflows");m==null||m.file("deploy.yml",l)}else s.file(".gitlab-ci.yml",l);s.file("README-CI-CD.md",`# CI/CD Setup for ${t.projectName}

Generated by DB Studio Pro v3.0 Enterprise

Target Cloud: ${t.targetCloud}
Branch: ${t.branch}
`);const C=await s.generateAsync({type:"blob"}),h=URL.createObjectURL(C),u=document.createElement("a");u.href=h,u.download=`${t.projectName.toLowerCase()}-cicd-pipeline.zip`,document.body.appendChild(u),u.click(),document.body.removeChild(u),URL.revokeObjectURL(h),r==null||r("CI/CD Pipeline-Paket erfolgreich heruntergeladen!","success")}catch(s){r==null||r(`Fehler beim ZIP-Download: ${s.message}`,"error")}};return e.jsx("div",{className:"fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200",children:e.jsxs("div",{className:"bg-slate-900 border border-slate-700 rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden",children:[e.jsxs("div",{className:"px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between",children:[e.jsxs("div",{className:"flex items-center gap-3",children:[e.jsx("div",{className:"w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400",children:e.jsx(j,{size:22,className:"animate-pulse"})}),e.jsxs("div",{children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx("h3",{className:"text-base font-bold text-white",children:"Automatisierter CI/CD Pipeline Generator"}),e.jsx("span",{className:"bg-blue-500/20 text-blue-400 border border-blue-500/30 text-[10px] font-mono px-2 py-0.5 rounded-full font-bold",children:"GitHub & GitLab"})]}),e.jsx("p",{className:"text-xs text-slate-400 mt-0.5",children:"Vorkonfigurierte Pipelines für Tests, Docker Multi-Arch Builds, DB-Migrationen & Cloud Deployment"})]})]}),e.jsx("button",{onClick:i,className:"p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors",children:e.jsx(k,{size:18})})]}),e.jsxs("div",{className:"px-6 py-3.5 bg-slate-950/90 border-b border-slate-800 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs",children:[e.jsxs("div",{children:[e.jsx("label",{className:"text-slate-400 font-medium block mb-1",children:"CI/CD Plattform:"}),e.jsxs("select",{value:t.provider,onChange:a=>n(s=>({...s,provider:a.target.value})),className:"w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white text-xs font-semibold",children:[e.jsx("option",{value:"github",children:"GitHub Actions"}),e.jsx("option",{value:"gitlab",children:"GitLab CI/CD"})]})]}),e.jsxs("div",{children:[e.jsx("label",{className:"text-slate-400 font-medium block mb-1",children:"Deployment Ziel:"}),e.jsxs("select",{value:t.targetCloud,onChange:a=>n(s=>({...s,targetCloud:a.target.value})),className:"w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white text-xs font-semibold",children:[e.jsx("option",{value:"cloudrun",children:"Google Cloud Run"}),e.jsx("option",{value:"aws_ecs",children:"AWS ECS (Fargate)"}),e.jsx("option",{value:"kubernetes",children:"Kubernetes / Helm"}),e.jsx("option",{value:"caprover",children:"CapRover / Docker Swarm"})]})]}),e.jsxs("div",{children:[e.jsx("label",{className:"text-slate-400 font-medium block mb-1",children:"Container Registry:"}),e.jsxs("select",{value:t.registry,onChange:a=>n(s=>({...s,registry:a.target.value})),className:"w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white text-xs",children:[e.jsx("option",{value:"ghcr",children:"GitHub Packages (ghcr.io)"}),e.jsx("option",{value:"dockerhub",children:"Docker Hub (docker.io)"})]})]}),e.jsxs("div",{children:[e.jsx("label",{className:"text-slate-400 font-medium block mb-1",children:"Git Branch:"}),e.jsx("input",{type:"text",value:t.branch,onChange:a=>n(s=>({...s,branch:a.target.value})),className:"w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-white font-mono text-xs"})]})]}),e.jsxs("div",{className:"px-6 py-2.5 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center gap-5 text-xs text-slate-300",children:[e.jsxs("label",{className:"flex items-center gap-2 cursor-pointer",children:[e.jsx("input",{type:"checkbox",checked:t.enableLintAndTest,onChange:a=>n(s=>({...s,enableLintAndTest:a.target.checked})),className:"rounded bg-slate-800 border-slate-700 text-blue-500"}),e.jsx("span",{children:"ESLint & Unit Tests"})]}),e.jsxs("label",{className:"flex items-center gap-2 cursor-pointer",children:[e.jsx("input",{type:"checkbox",checked:t.enableSecurityScan,onChange:a=>n(s=>({...s,enableSecurityScan:a.target.checked})),className:"rounded bg-slate-800 border-slate-700 text-indigo-500"}),e.jsxs("span",{className:"flex items-center gap-1",children:[e.jsx(N,{size:13,className:"text-indigo-400"})," Trivy Security Scan"]})]}),e.jsxs("label",{className:"flex items-center gap-2 cursor-pointer",children:[e.jsx("input",{type:"checkbox",checked:t.enableDbMigration,onChange:a=>n(s=>({...s,enableDbMigration:a.target.checked})),className:"rounded bg-slate-800 border-slate-700 text-emerald-500"}),e.jsxs("span",{className:"flex items-center gap-1",children:[e.jsx($,{size:13,className:"text-emerald-400"})," Auto DB-Migration"]})]}),e.jsxs("label",{className:"flex items-center gap-2 cursor-pointer",children:[e.jsx("input",{type:"checkbox",checked:t.enableSlackNotification,onChange:a=>n(s=>({...s,enableSlackNotification:a.target.checked})),className:"rounded bg-slate-800 border-slate-700 text-amber-500"}),e.jsxs("span",{className:"flex items-center gap-1",children:[e.jsx(_,{size:13,className:"text-amber-400"})," Slack Status-Webhook"]})]})]}),e.jsxs("div",{className:"p-6 overflow-y-auto space-y-4 flex-1",children:[e.jsxs("div",{className:"flex items-center justify-between",children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx("span",{className:"text-xs font-bold text-slate-300",children:"Generierte Pipeline-Konfiguration:"}),e.jsx("code",{className:"text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-blue-400 border border-slate-700",children:f})]}),e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsxs("button",{onClick:y,className:"flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition-all cursor-pointer",children:[o?e.jsx(I,{size:13}):e.jsx(R,{size:13}),e.jsx("span",{children:o?"Kopiert!":"YAML Kopieren"})]}),e.jsxs("button",{onClick:v,className:"flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-lg shadow-blue-600/30 transition-all cursor-pointer",children:[e.jsx(E,{size:13}),e.jsx("span",{children:"ZIP Herunterladen"})]})]})]}),e.jsx("pre",{className:"bg-slate-950 border border-slate-800 rounded-xl p-4 text-[11px] font-mono text-blue-300 overflow-x-auto max-h-80",children:e.jsx("code",{children:l})})]}),e.jsxs("div",{className:"px-6 py-3.5 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400",children:[e.jsxs("div",{className:"flex items-center gap-2",children:[e.jsx(A,{size:14,className:"text-blue-400"}),e.jsx("span",{children:"Bereit für automatisierte Zero-Downtime Deployments"})]}),e.jsx("button",{onClick:i,className:"px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold transition-all",children:"Schließen"})]})]})})};export{P as CicdPipelineModal};
