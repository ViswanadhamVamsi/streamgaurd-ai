-- StreamGuard AI: Flink SQL Data Quality Jobs
-- Deploy on Confluent Cloud Flink Compute Pool
-- These jobs run continuously on the raw-events topic

-- ═══════════════════════════════════════════════════════════════════════════
-- JOB 1: Create source table from raw-events topic
-- ═══════════════════════════════════════════════════════════════════════════
CREATE TABLE raw_events (
  `id`             STRING,
  `source`         STRING,
  `topic`          STRING,
  `timestamp`      STRING,
  `schema_version` STRING,
  `payload`        STRING,  -- JSON string
  `event_time`     TIMESTAMP(3) METADATA FROM 'timestamp',
  WATERMARK FOR `event_time` AS `event_time` - INTERVAL '5' SECOND
) WITH (
  'connector'                     = 'confluent',
  'kafka.topic'                   = 'raw-events',
  'scan.startup.mode'             = 'latest-offset',
  'value.format'                  = 'json',
  'value.json.ignore-parse-errors' = 'true'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- JOB 2: Create sink table for validated events
-- ═══════════════════════════════════════════════════════════════════════════
CREATE TABLE validated_events (
  `id`             STRING,
  `source`         STRING,
  `schema_version` STRING,
  `payload`        STRING,
  `validated_at`   TIMESTAMP(3),
  PRIMARY KEY (`id`) NOT ENFORCED
) WITH (
  'connector'     = 'confluent',
  'kafka.topic'   = 'validated-events',
  'value.format'  = 'json'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- JOB 3: Create sink table for quarantine events
-- ═══════════════════════════════════════════════════════════════════════════
CREATE TABLE quarantine_events (
  `id`               STRING,
  `source`           STRING,
  `payload`          STRING,
  `violation_reason` STRING,
  `quarantined_at`   TIMESTAMP(3),
  PRIMARY KEY (`id`) NOT ENFORCED
) WITH (
  'connector'     = 'confluent',
  'kafka.topic'   = 'quarantine-events',
  'value.format'  = 'json'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- JOB 4: Create sink table for quality alerts
-- ═══════════════════════════════════════════════════════════════════════════
CREATE TABLE quality_alerts (
  `alert_id`    STRING,
  `severity`    STRING,
  `source`      STRING,
  `event_id`    STRING,
  `message`     STRING,
  `created_at`  TIMESTAMP(3),
  PRIMARY KEY (`alert_id`) NOT ENFORCED
) WITH (
  'connector'     = 'confluent',
  'kafka.topic'   = 'data-quality-alerts',
  'value.format'  = 'json'
);

-- ═══════════════════════════════════════════════════════════════════════════
-- RULE 1: NULL CHECK — Route events with null critical fields to quarantine
-- ═══════════════════════════════════════════════════════════════════════════
INSERT INTO quarantine_events
SELECT
  `id`,
  `source`,
  `payload`,
  CASE
    WHEN `source` = 'ERP'
         AND (JSON_VALUE(`payload`, '$.order_id') IS NULL
              OR JSON_VALUE(`payload`, '$.customer_id') IS NULL)
    THEN 'NULL_CRITICAL_FIELD: order_id or customer_id is null in ERP event'
    WHEN `source` = 'CRM'
         AND JSON_VALUE(`payload`, '$.customer_id') IS NULL
    THEN 'NULL_CRITICAL_FIELD: customer_id is null in CRM event'
    WHEN `source` = 'IoT'
         AND JSON_VALUE(`payload`, '$.device_id') IS NULL
    THEN 'NULL_CRITICAL_FIELD: device_id is null in IoT event'
    ELSE 'UNKNOWN_NULL_VIOLATION'
  END AS violation_reason,
  CURRENT_TIMESTAMP AS quarantined_at
FROM raw_events
WHERE
  (
    `source` = 'ERP' AND (
      JSON_VALUE(`payload`, '$.order_id') IS NULL
      OR JSON_VALUE(`payload`, '$.customer_id') IS NULL
      OR CAST(JSON_VALUE(`payload`, '$.amount') AS DOUBLE) < 0
    )
  )
  OR (`source` = 'CRM' AND JSON_VALUE(`payload`, '$.customer_id') IS NULL)
  OR (`source` = 'IoT' AND JSON_VALUE(`payload`, '$.device_id') IS NULL);

-- ═══════════════════════════════════════════════════════════════════════════
-- RULE 2: RANGE CHECK — IoT sensor out-of-range values
-- ═══════════════════════════════════════════════════════════════════════════
INSERT INTO quarantine_events
SELECT
  `id`,
  `source`,
  `payload`,
  CONCAT(
    'RANGE_VIOLATION: temperature=',
    COALESCE(JSON_VALUE(`payload`, '$.temperature'), 'null'),
    ' humidity=',
    COALESCE(JSON_VALUE(`payload`, '$.humidity'), 'null')
  ) AS violation_reason,
  CURRENT_TIMESTAMP AS quarantined_at
FROM raw_events
WHERE `source` = 'IoT'
  AND (
    CAST(JSON_VALUE(`payload`, '$.temperature') AS DOUBLE) > 150
    OR CAST(JSON_VALUE(`payload`, '$.temperature') AS DOUBLE) < -50
    OR CAST(JSON_VALUE(`payload`, '$.humidity') AS DOUBLE) > 100
    OR CAST(JSON_VALUE(`payload`, '$.humidity') AS DOUBLE) < 0
    OR CAST(JSON_VALUE(`payload`, '$.battery_level') AS DOUBLE) > 100
  );

-- ═══════════════════════════════════════════════════════════════════════════
-- RULE 3: DUPLICATE DETECTION — 10-minute tumbling window deduplication
-- ═══════════════════════════════════════════════════════════════════════════
INSERT INTO quality_alerts
SELECT
  CONCAT('dup-', `id`) AS alert_id,
  'MEDIUM' AS severity,
  `source`,
  `id` AS event_id,
  CONCAT('Duplicate event detected: id=', `id`, ' count=', CAST(cnt AS STRING)) AS message,
  window_end AS created_at
FROM (
  SELECT
    `id`,
    `source`,
    COUNT(*) AS cnt,
    TUMBLE_END(`event_time`, INTERVAL '10' MINUTE) AS window_end
  FROM raw_events
  GROUP BY `id`, `source`, TUMBLE(`event_time`, INTERVAL '10' MINUTE)
)
WHERE cnt > 1;

-- ═══════════════════════════════════════════════════════════════════════════
-- RULE 4: SCHEMA VERSION ANOMALY — Flag events with unexpected schema versions
-- ═══════════════════════════════════════════════════════════════════════════
INSERT INTO quality_alerts
SELECT
  CONCAT('schema-', `id`) AS alert_id,
  'HIGH' AS severity,
  `source`,
  `id` AS event_id,
  CONCAT(
    'Unexpected schema_version=', `schema_version`,
    ' from source=', `source`
  ) AS message,
  CURRENT_TIMESTAMP AS created_at
FROM raw_events
WHERE `schema_version` NOT IN ('1.0.0')
  AND `source` IN ('ERP', 'CRM', 'IoT', 'Database');

-- ═══════════════════════════════════════════════════════════════════════════
-- RULE 5: THROUGHPUT ANOMALY — Alert if event rate drops by > 50% in 1 min
-- ═══════════════════════════════════════════════════════════════════════════
INSERT INTO quality_alerts
SELECT
  CONCAT('tput-', CAST(window_start AS STRING)) AS alert_id,
  'CRITICAL' AS severity,
  'SYSTEM' AS source,
  'SYSTEM' AS event_id,
  CONCAT(
    'Throughput drop detected: ',
    CAST(event_count AS STRING),
    ' events in last minute (expected > 10)'
  ) AS message,
  window_end AS created_at
FROM (
  SELECT
    COUNT(*) AS event_count,
    TUMBLE_START(`event_time`, INTERVAL '1' MINUTE) AS window_start,
    TUMBLE_END(`event_time`, INTERVAL '1' MINUTE) AS window_end
  FROM raw_events
  GROUP BY TUMBLE(`event_time`, INTERVAL '1' MINUTE)
)
WHERE event_count < 5;

-- ═══════════════════════════════════════════════════════════════════════════
-- RULE 6: PASS CLEAN RECORDS TO VALIDATED TOPIC
-- (Events that pass all quality gates above)
-- ═══════════════════════════════════════════════════════════════════════════
INSERT INTO validated_events
SELECT
  r.`id`,
  r.`source`,
  r.`schema_version`,
  r.`payload`,
  CURRENT_TIMESTAMP AS validated_at
FROM raw_events r
WHERE r.`schema_version` = '1.0.0'
  AND NOT EXISTS (
    SELECT 1 FROM quarantine_events q WHERE q.`id` = r.`id`
  )
  AND (
    r.`source` != 'ERP'
    OR (
      JSON_VALUE(r.`payload`, '$.order_id') IS NOT NULL
      AND JSON_VALUE(r.`payload`, '$.customer_id') IS NOT NULL
      AND CAST(JSON_VALUE(r.`payload`, '$.amount') AS DOUBLE) >= 0
    )
  )
  AND (
    r.`source` != 'IoT'
    OR (
      CAST(JSON_VALUE(r.`payload`, '$.temperature') AS DOUBLE) BETWEEN -50 AND 150
      AND CAST(JSON_VALUE(r.`payload`, '$.humidity') AS DOUBLE) BETWEEN 0 AND 100
    )
  );

-- ═══════════════════════════════════════════════════════════════════════════
-- AI MODEL INFERENCE (Flink ML) — Anomaly scoring with Flink AI Model
-- Requires: CREATE MODEL streamguard_anomaly_model
-- ═══════════════════════════════════════════════════════════════════════════
-- CREATE MODEL streamguard_anomaly_model
-- INPUT (
--   temperature DOUBLE,
--   humidity DOUBLE,
--   battery_level DOUBLE
-- )
-- OUTPUT (
--   anomaly_score DOUBLE,
--   is_anomaly BOOLEAN
-- )
-- WITH (
--   'task'           = 'classification',
--   'provider'       = 'openai',
--   'openai.endpoint' = 'https://api.openai.com/v1',
--   'openai.api_key' = '{{OPENAI_API_KEY}}',
--   'system.prompt'  = 'You are an IoT anomaly detector. Return JSON: {"anomaly_score": 0.0-1.0, "is_anomaly": true|false}'
-- );
--
-- INSERT INTO quality_alerts
-- SELECT
--   CONCAT('ml-', id) as alert_id,
--   CASE WHEN anomaly_score > 0.8 THEN 'CRITICAL'
--        WHEN anomaly_score > 0.6 THEN 'HIGH'
--        ELSE 'MEDIUM' END as severity,
--   source,
--   id as event_id,
--   CONCAT('ML Anomaly Score: ', CAST(anomaly_score AS STRING)) as message,
--   CURRENT_TIMESTAMP as created_at
-- FROM (
--   SELECT r.id, r.source,
--     ml.anomaly_score
--   FROM raw_events r
--   CROSS JOIN LATERAL TABLE(
--     ML_PREDICT('streamguard_anomaly_model',
--       CAST(JSON_VALUE(r.payload, '$.temperature') AS DOUBLE),
--       CAST(JSON_VALUE(r.payload, '$.humidity') AS DOUBLE),
--       CAST(JSON_VALUE(r.payload, '$.battery_level') AS DOUBLE)
--     )
--   ) AS ml
--   WHERE r.source = 'IoT'
-- )
-- WHERE is_anomaly = TRUE;
