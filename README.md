# StreamGuard AI 🛡️
### Multi-Agent AI Platform for Real-Time Data Stream Observability

> **Hackathon submission targeting 1st Prize — Most Impactful AI App**
> Built on Confluent Cloud · Flink SQL · Schema Registry · GPT-4o

---

## 🏆 Prize Alignment

| Requirement | Implementation |
|---|---|
| **Confluent Connectors** | ERP (JDBC), CRM (Debezium CDC), IoT (MQTT) connectors |
| **Stream Processing** | Flink SQL quality rules — null checks, deduplication, range validation, anomaly detection |
| **Stream Governance** | Schema Registry integration — drift detection, PII tagging, lineage, audit log |
| **AI Model Inference** | GPT-4o root cause analysis + Flink AI Model Inference SQL (commented, ready to deploy) |

---

## 🧠 Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     StreamGuard AI Platform                      │
│                                                                   │
│  ┌──────────────┐   ┌─────────────────┐   ┌─────────────────┐  │
│  │  Ingestion   │   │  Data Contract  │   │  Data Quality   │  │
│  │    Agent     │──▶│     Agent       │──▶│     Agent       │  │
│  │  (Connectors)│   │ (Schema Registry│   │  (Flink SQL)    │  │
│  └──────────────┘   │  Drift Detection│   │  Null / Dup /   │  │
│                     └─────────────────┘   │  Range / Anomaly│  │
│                                           └─────────────────┘  │
│                              │                                   │
│                    ┌─────────▼──────────┐                       │
│                    │  Governance Agent  │                       │
│                    │  PII Detection &   │                       │
│                    │  Masking + Lineage │                       │
│                    └─────────┬──────────┘                       │
│                              │                                   │
│              ┌───────────────┼───────────────┐                  │
│              │               │               │                  │
│  ┌───────────▼────┐  ┌──────▼──────┐  ┌────▼──────────┐      │
│  │  Root Cause    │  │  Remediation│  │   Dashboard   │      │
│  │    Agent       │  │    Agent    │  │  (React + WS) │      │
│  │  (GPT-4o AI)   │  │ Auto-Fix /  │  │  Real-time    │      │
│  └────────────────┘  │  DLQ Route  │  │  Observability│      │
│                      └─────────────┘  └───────────────┘      │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Confluent Cloud account (sign up free at confluent.io/confluent-cloud)
- OpenAI API key

### 1. Clone & Install

```bash
git clone https://github.com/your-org/streamguard-ai
cd streamguard-ai

# Install backend
cd backend && npm install

# Install frontend
cd ../frontend && npm install
```

### 2. Configure Environment

```bash
cd backend
cp .env.example .env
# Edit .env with your Confluent Cloud and OpenAI credentials
```

Required `.env` values:
```
CONFLUENT_BOOTSTRAP_SERVERS=pkc-xxxxx.us-east-1.aws.confluent.cloud:9092
CONFLUENT_API_KEY=<from Confluent Cloud → API Keys>
CONFLUENT_API_SECRET=<secret>
SCHEMA_REGISTRY_URL=https://psrc-xxxxx.us-east-2.aws.confluent.cloud
SCHEMA_REGISTRY_API_KEY=<SR key>
SCHEMA_REGISTRY_API_SECRET=<SR secret>
OPENAI_API_KEY=sk-proj-...
```

> **No Confluent Cloud yet?** The app runs in **demo mode** automatically —
> it simulates all 4 source connectors with synthetic events so you can demo the dashboard immediately.

### 3. Start Backend

```bash
cd backend
npm run dev
# Server starts on http://localhost:4000
```

### 4. Start Frontend

```bash
cd frontend
npm run dev
# Dashboard opens at http://localhost:3000
```

---

## 🔧 Deploying Flink SQL Jobs

Once your Confluent Cloud cluster is set up:

```bash
# Using Confluent CLI
confluent login
confluent flink statement create streamguard-quality \
  --compute-pool <pool-id> \
  --database <cluster-name> \
  --sql "$(cat confluent/flink-sql/quality_rules.sql)"
```

Or paste directly into the Confluent Cloud Flink SQL editor.

---

## 📡 Deploying Kafka Connectors

```bash
# ERP Source (JDBC)
curl -X POST http://connect-host:8083/connectors \
  -H "Content-Type: application/json" \
  -d @confluent/connectors/erp-source.json

# CRM Source (Debezium CDC)
curl -X POST http://connect-host:8083/connectors \
  -H "Content-Type: application/json" \
  -d @confluent/connectors/crm-source.json

# IoT Source (MQTT)
curl -X POST http://connect-host:8083/connectors \
  -H "Content-Type: application/json" \
  -d @confluent/connectors/iot-source.json
```

---

## 🎯 What Gets Detected (Demo Scenarios)

| Scenario | Trigger | Agent | Action |
|---|---|---|---|
| Null critical field | `order_id: null` in ERP | Data Quality | Quarantine + Alert |
| Schema drift | ERP sends `v2.0.0` with renamed fields | Data Contract | BREAKING alert |
| PII leak | SSN/credit card in CRM payload | Governance | Auto-mask + Audit |
| IoT anomaly | temperature: 9999 | Data Quality | Quarantine + Root Cause |
| Duplicate event | Same event ID twice | Data Quality | DLQ route |
| Root cause | Any quarantined event | Root Cause AI | GPT-4o explanation + fix suggestion |
| Auto-remediation | High-confidence fix available | Remediation | Auto-apply + publish to clean topic |

---

## 📊 API Reference

```
GET  /api/health              — Service health check
GET  /api/metrics             — Live dashboard metrics
GET  /api/metrics/snapshot    — Full state snapshot
GET  /api/metrics/schema-drifts  — Schema drift history
GET  /api/metrics/root-cause  — Root cause analyses
GET  /api/metrics/remediations — Remediation actions
GET  /api/alerts              — Alert list (supports ?resolved=false&severity=CRITICAL)
PATCH /api/alerts/:id/resolve — Resolve an alert
GET  /api/agents              — Agent status list
WS   ws://localhost:4000      — Live event stream
```

---

## 🏗️ Project Structure

```
streamguard-ai/
├── backend/
│   └── src/
│       ├── agents/
│       │   ├── IngestionAgent.ts      # Confluent Connectors simulation
│       │   ├── DataContractAgent.ts   # Schema Registry drift detection
│       │   ├── DataQualityAgent.ts    # Flink SQL quality rules (JS)
│       │   ├── GovernanceAgent.ts     # PII detection & masking
│       │   ├── RootCauseAgent.ts      # GPT-4o AI analysis
│       │   ├── RemediationAgent.ts    # Auto-fix & routing
│       │   └── EventBus.ts            # Inter-agent communication
│       ├── api/
│       │   ├── StateStore.ts          # In-memory state
│       │   ├── metrics.ts             # /api/metrics routes
│       │   ├── alerts.ts              # /api/alerts routes
│       │   └── agents.ts             # /api/agents routes
│       ├── config/index.ts            # Environment config
│       ├── types/index.ts             # Shared TypeScript types
│       └── index.ts                   # Server + orchestrator
├── frontend/
│   └── src/
│       ├── pages/
│       │   ├── Dashboard.tsx          # KPIs + charts
│       │   ├── AlertsPage.tsx         # Alert management
│       │   ├── SchemaDriftPage.tsx    # Drift history
│       │   ├── RootCausePage.tsx      # AI analyses + remediations
│       │   ├── AgentsPage.tsx         # Agent status cards
│       │   └── LiveFeedPage.tsx       # Real-time event log
│       ├── components/
│       │   ├── Sidebar.tsx
│       │   ├── TopBar.tsx
│       │   └── SeverityBadge.tsx
│       ├── useStreamGuard.ts          # WebSocket state hook
│       └── App.tsx
└── confluent/
    ├── connectors/
    │   ├── erp-source.json            # JDBC Source Connector
    │   ├── crm-source.json            # Debezium CDC Connector
    │   └── iot-source.json            # MQTT Source Connector
    ├── flink-sql/
    │   └── quality_rules.sql          # All Flink SQL quality jobs
    └── schema-registry/
        └── raw-event-schema.json      # JSON Schema for governance
```

---

## 💡 Key Technical Differentiators

1. **Multi-agent architecture** — Each agent is independently deployable, observable, and scalable
2. **Real-time PII prevention** — Masks data *before* it reaches downstream consumers, not after
3. **GPT-4o root cause** — The only monitoring tool that *explains* failures in plain English
4. **Flink SQL for quality** — Quality rules are declarative SQL, not imperative code
5. **Schema Registry + drift detection** — Breaking changes are caught before downstream systems fail
6. **Auto-remediation** — System heals itself; routes duplicates, fixes null fields, logs everything

---

## 👨‍💻 Built With

- **Confluent Cloud** — Kafka, Schema Registry, Flink, Connectors
- **Node.js + TypeScript** — Backend orchestrator
- **React + Recharts** — Real-time dashboard
- **OpenAI GPT-4o** — AI root cause analysis
- **WebSockets** — Live event push to dashboard
