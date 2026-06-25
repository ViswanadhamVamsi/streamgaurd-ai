#!/usr/bin/env node
/**
 * StreamGuard AI — Demo Script
 * Simulates the 5 key scenarios judges will want to see.
 * Run AFTER starting the backend: npm run dev
 *
 * Usage: node scripts/demo.js
 */

const http = require('http');

const BASE = 'http://localhost:4000';

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(BASE + path);
    const opts = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    const req = http.request(opts, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch {
          resolve(data);
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function log(icon, msg) {
  console.log(`\n${icon}  ${msg}`);
}

async function main() {
  console.log('\n');
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║         StreamGuard AI — Live Demo Script              ║');
  console.log('║   Multi-Agent Data Stream Observability Platform       ║');
  console.log('╚═══════════════════════════════════════════════════════╝');

  // ── Health check ────────────────────────────────────────────────────────
  log('🔍', 'Checking service health...');
  try {
    const health = await request('GET', '/api/health');
    console.log(`   ✅ Backend running | uptime: ${Math.round(health.uptime)}s`);
  } catch {
    console.log('   ❌ Backend not running — start with: cd backend && npm run dev');
    process.exit(1);
  }

  await sleep(1000);

  // ── Metrics snapshot ─────────────────────────────────────────────────────
  log('📊', 'Fetching current metrics...');
  const metrics = await request('GET', '/api/metrics');
  console.log(`   Total processed : ${metrics.totalProcessed}`);
  console.log(`   Valid records   : ${metrics.validRecords}`);
  console.log(`   Quarantined     : ${metrics.quarantinedRecords}`);
  console.log(`   PII masked      : ${metrics.piiMasked}`);
  console.log(`   Schema drifts   : ${metrics.schemaDriftsDetected}`);
  console.log(`   Quality score   : ${metrics.qualityScore}%`);
  console.log(`   Active alerts   : ${metrics.activeAlerts}`);
  console.log(`   Throughput      : ${metrics.throughputPerMinute} events/min`);

  await sleep(1000);

  // ── Active alerts ─────────────────────────────────────────────────────────
  log('⚠️ ', 'Fetching active alerts...');
  const alerts = await request('GET', '/api/alerts?resolved=false&limit=5');
  if (Array.isArray(alerts) && alerts.length > 0) {
    alerts.forEach((a) => {
      console.log(`   [${a.severity.padEnd(8)}] ${a.type} | ${a.source} | ${a.message.slice(0, 80)}`);
    });
  } else {
    console.log('   ✅ No active alerts — system running clean');
  }

  await sleep(1000);

  // ── Schema drifts ─────────────────────────────────────────────────────────
  log('⎘ ', 'Fetching schema drift history...');
  const drifts = await request('GET', '/api/metrics/schema-drifts');
  if (Array.isArray(drifts) && drifts.length > 0) {
    drifts.slice(0, 3).forEach((d) => {
      const badge = d.isBreaking ? '⚡ BREAKING' : '➕ additive';
      console.log(`   ${badge} | ${d.subject} | v${d.previousVersion}→v${d.currentVersion}`);
    });
  } else {
    console.log('   No schema drifts yet (wait 30s for the first one)');
  }

  await sleep(1000);

  // ── Root cause analyses ───────────────────────────────────────────────────
  log('🤖', 'Fetching AI root cause analyses...');
  const rcas = await request('GET', '/api/metrics/root-cause');
  if (Array.isArray(rcas) && rcas.length > 0) {
    rcas.slice(0, 3).forEach((r) => {
      console.log(`   [${Math.round(r.confidence * 100)}% conf] ${r.failureReason}`);
      console.log(`   💡 Fix: ${r.suggestedFix}`);
      console.log('');
    });
  } else {
    console.log('   No root cause analyses yet (wait for quarantined events)');
  }

  await sleep(1000);

  // ── Agent statuses ────────────────────────────────────────────────────────
  log('◈ ', 'Fetching agent statuses...');
  const agents = await request('GET', '/api/agents');
  if (Array.isArray(agents) && agents.length > 0) {
    agents.forEach((a) => {
      const statusIcon = a.status === 'RUNNING' ? '🟢' : a.status === 'ERROR' ? '🔴' : '🟡';
      console.log(`   ${statusIcon} ${a.name.padEnd(25)} | processed: ${a.processedCount} | errors: ${a.errorCount}`);
    });
  } else {
    console.log('   Agents initializing...');
  }

  await sleep(1000);

  // ── Remediation actions ───────────────────────────────────────────────────
  log('🔧', 'Fetching auto-remediation actions...');
  const remediations = await request('GET', '/api/metrics/remediations');
  if (Array.isArray(remediations) && remediations.length > 0) {
    remediations.slice(0, 3).forEach((r) => {
      console.log(`   [${r.type}] ${r.status} | ${r.description.slice(0, 70)}`);
    });
  } else {
    console.log('   No remediation actions yet');
  }

  console.log('\n');
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║  ✅ Demo complete!                                      ║');
  console.log('║  Open http://localhost:3000 for the live dashboard     ║');
  console.log('║                                                         ║');
  console.log('║  Watch for:                                             ║');
  console.log('║  • Schema drift every ~30s (ERP v2.0.0 events)        ║');
  console.log('║  • PII masking every ~15s (CRM SSN/credit card)       ║');
  console.log('║  • Anomalous IoT readings every ~15s                   ║');
  console.log('║  • GPT-4o root cause analysis for every failure        ║');
  console.log('╚═══════════════════════════════════════════════════════╝');
  console.log('');
}

main().catch(console.error);
