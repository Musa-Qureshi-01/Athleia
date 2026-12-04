CREATE TABLE IF NOT EXISTS telemetry_fixture.pressure_readings (
  sensor_tag String,
  recorded_at DateTime,
  pressure_bar Float64
) ENGINE=MergeTree ORDER BY (sensor_tag,recorded_at);
INSERT INTO telemetry_fixture.pressure_readings VALUES
('PT-101','2026-12-01 00:00:00',6.2),('PT-102','2026-12-01 00:01:00',5.9);
