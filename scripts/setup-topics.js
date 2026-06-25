#!/usr/bin/env node
/**
 * StreamGuard AI — Setup Script
 * Creates all required Kafka topics on Confluent Cloud via Admin API
 *
 * Usage: CONFLUENT_API_KEY=xxx CONFLUENT_API_SECRET=xxx node scripts/setup-topics.js
 */

const https = require('https');

const BOOTSTRAP = process.env.CONFLUENT_BOOTSTRAP_SERVERS || '';
const API_KEY = process.env.CONFLUENT_API_KEY || '';
const API_SECRET = process.env.CONFLUENT_API_SECRET || '';
const CLUSTER_ID = process.env.CONFLUENT_CLUSTER_ID || '';
const REST_ENDPOINT = process.env.CONFLUENT_REST_ENDPOINT || `https://pkc-xxxxx.us-east-1.aws.confluent.cloud:443`;

const TOPICS = [
  { topic_name: 'raw-events', partitions_count: 6, replication_factor: 3 },
  { topic_name: 'validated-events', partitions_count: 6, replication_factor: 3 },
  { topic_name: 'quarantine-events', partitions_count: 3, replication_factor: 3 },
  { topic_name: 'data-quality-alerts', partitions_count: 3, replication_factor: 3 },
  { topic_name: 'pii-masked-events', partitions_count: 6, replication_factor: 3 },
  { topic_name: 'audit-log', partitions_count: 3, replication_factor: 3 },
  { topic_name: 'remediation-actions', partitions_count: 3, replication_factor: 3 },
];

async function createTopic(topic) {
  return new Promise((resolve) => {
    const auth = Buffer.from(`${API_KEY}:${API_SECRET}`).toString('base64');
    const body = JSON.stringify({
      topic_name: topic.topic_name,
      partitions_count: topic.partitions_count,
      replication_factor: topic.replication_factor,
      configs: [
        { name: 'cleanup.policy', value: 'delete' },
        { name: 'retention.ms', value: '604800000' }, // 7 days
        { name: 'compression.type', value: 'gzip' },
      ],
    });

    const url = new URL(`/kafka/v3/clusters/${CLUSTER_ID}/topics`, REST_ENDPOINT);
    const req = https.request(
      {
        hostname: url.hostname,
        port: 443,
        path: url.pathname,
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          if (res.statusCode === 201 || res.statusCode === 200) {
            console.log(`✅ Created topic: ${topic.topic_name}`);
          } else if (res.statusCode === 409) {
            console.log(`⚠️  Topic already exists: ${topic.topic_name}`);
          } else {
            console.log(`❌ Failed to create ${topic.topic_name}: ${res.statusCode} ${data}`);
          }
          resolve();
        });
      }
    );
    req.on('error', (e) => {
      console.log(`❌ Error creating ${topic.topic_name}: ${e.message}`);
      resolve();
    });
    req.write(body);
    req.end();
  });
}

async function main() {
  console.log('\n🚀 Setting up StreamGuard AI Kafka Topics on Confluent Cloud\n');

  if (!API_KEY || !API_SECRET || !CLUSTER_ID) {
    console.log('⚠️  Missing environment variables. Set:');
    console.log('   CONFLUENT_API_KEY, CONFLUENT_API_SECRET, CONFLUENT_CLUSTER_ID');
    console.log('\nTopics that would be created:');
    TOPICS.forEach((t) => console.log(`   • ${t.topic_name} (${t.partitions_count} partitions)`));
    return;
  }

  for (const topic of TOPICS) {
    await createTopic(topic);
  }

  console.log('\n✅ All topics created! You can now start StreamGuard AI.\n');
}

main().catch(console.error);
